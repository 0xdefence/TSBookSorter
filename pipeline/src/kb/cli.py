"""Command-line entrypoint. Stages run in order and record their outcome."""

from pathlib import Path
from uuid import UUID

import psycopg
import typer
from pydantic import BaseModel

from kb.db import connect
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
    conn: psycopg.Connection, path: Path, force: bool = False
) -> IngestResult:
    """Parse, segment, compute traits and persist. Skips work already recorded."""
    doc = parse(path)
    document_id, _ = upsert_document(conn, doc)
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
) -> None:
    """Ingest a source file into chunks."""
    with connect() as conn:
        result = ingest_source(conn, path, force=force)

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
