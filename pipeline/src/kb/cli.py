"""Command-line entrypoint. Stages run in order and record their outcome."""

from pathlib import Path
from uuid import UUID

import psycopg
import typer
from pydantic import BaseModel

from kb.db import connect, work_id_by_title
from kb.ledger import finish_run, is_complete, start_run
from kb.parsing.dispatch import parse
from kb.persist import replace_sections, upsert_chunks, upsert_document
from kb.segment import segment
from kb.traits import compute_traits

app = typer.Typer(help="Content ingestion pipeline for the learning knowledge graph.")


class IngestResult(BaseModel):
    document_id: UUID
    chunks_written: int
    skipped: bool


def ingest_source(
    conn: psycopg.Connection,
    path: Path,
    force: bool = False,
    work_id: UUID | None = None,
) -> IngestResult:
    """Parse, segment, compute traits and persist. Skips work already recorded.

    `work_id`, when given, links the document to a catalogued work so it
    appears in the app -- see `documents.work_id` and the frontend's inner
    joins on it in `src/db/queries/`. Resolving a `--work-title` to this id is
    the caller's job (see the `ingest` command below); this function takes the
    id explicitly rather than a title, so it never needs its own lookup.
    """
    doc = parse(path)
    document_id, _ = upsert_document(conn, doc, work_id=work_id)
    input_hash = doc.content_hash

    already_done = all(
        is_complete(conn, document_id, stage, input_hash)
        for stage in ("parse", "segment", "traits")
    )
    if already_done and not force:
        return IngestResult(document_id=document_id, chunks_written=0, skipped=True)

    parse_run = start_run(conn, document_id, "parse", input_hash)
    try:
        section_ids = replace_sections(conn, document_id, doc)
    except Exception as exc:
        finish_run(conn, parse_run, "failed", error={"message": str(exc)})
        conn.commit()
        raise
    finish_run(conn, parse_run, "complete")

    segment_run = start_run(conn, document_id, "segment", input_hash)
    drafts = segment(doc)
    finish_run(conn, segment_run, "complete")

    traits_run = start_run(conn, document_id, "traits", input_hash)
    traits = {draft.ordinal: compute_traits(draft.text) for draft in drafts}
    finish_run(conn, traits_run, "complete")

    # replace_sections (above) mints brand-new section UUIDs on every call, and
    # chunks.section_id is ON DELETE SET NULL. upsert_chunks below MUST therefore
    # run in the same transaction as replace_sections -- no commit in between --
    # or existing chunks would be left permanently orphaned with a NULL
    # section_id. There is no commit anywhere above this line on the success
    # path, so both writes land in a single transaction committed together.
    written = upsert_chunks(conn, document_id, drafts, section_ids, traits)
    conn.commit()

    return IngestResult(document_id=document_id, chunks_written=written, skipped=False)


@app.callback()
def main() -> None:
    """Keep Typer in multi-command mode.

    With a single registered command Typer collapses the app, so `kb <path>`
    replaces `kb ingest <path>` — silently changing the documented interface.
    This no-op callback pins the subcommand form, which matters because more
    commands are coming (schema is applied by `supabase db reset`, not `kb`).
    """


@app.command()
def ingest(
    path: Path = typer.Argument(..., exists=True, readable=True),
    force: bool = typer.Option(False, "--force", help="Re-run stages already complete."),
    work_title: str | None = typer.Option(
        None,
        "--work-title",
        help="Title of the catalogued work (works.title) to link this document "
        "to. Looked up with `kb seed`'s catalogue -- run that first. Optional: "
        "a document with no work is a legitimate loose source, but it will not "
        "appear in the app until linked.",
    ),
) -> None:
    """Ingest a source file into chunks."""
    with connect() as conn:
        work_id: UUID | None = None
        if work_title is not None:
            # Raises LookupError with an actionable message if the title isn't
            # in `works` -- deliberately uncaught here, so ingest fails loudly
            # instead of silently writing an orphan document. Same convention
            # as `seed-graph` below, which lets the identical lookup propagate.
            work_id = work_id_by_title(conn, work_title)
        else:
            typer.echo(
                "Warning: no --work-title given. This document will not appear "
                "in the app until its work_id is linked to a work -- see "
                "`kb ingest --help`."
            )
        result = ingest_source(conn, path, force=force, work_id=work_id)

    if result.skipped:
        typer.echo(f"{path.name}: already ingested ({result.document_id})")
    else:
        typer.echo(
            f"{path.name}: {result.chunks_written} chunks written ({result.document_id})"
        )


@app.command()
def seed(
    bookshelf: Path = typer.Option(
        Path(__file__).resolve().parents[2] / "fixtures" / "bookShelf.ts",
        help="Path to the bookShelf catalogue fixture.",
    ),
) -> None:
    """Seed the works catalogue from the TypeScript fixture."""
    from kb.seed import load_bookshelf, seed_works

    with connect() as conn:
        inserted = seed_works(conn, load_bookshelf(bookshelf))
        conn.commit()
    typer.echo(f"seeded {inserted} works")


@app.command("seed-graph")
def seed_graph() -> None:
    """Seed a demo knowledge graph for frontend development.

    Requires `kb seed` to have run first — it looks up works by title.
    """
    from kb.seed_graph import seed_demo_graph

    with connect() as conn:
        result = seed_demo_graph(conn)
        conn.commit()
    typer.echo(
        f"seeded {result.stages} waypoints across {result.works} trails "
        f"({result.concepts} concepts, {result.flashcards} cards)"
    )


if __name__ == "__main__":
    app()
