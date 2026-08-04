"""The only module that writes content rows."""

from uuid import UUID

import psycopg

from kb.parsing.base import ParsedDocument
from kb.segment import ChunkDraft
from kb.traits import ChunkTraits


def upsert_document(
    conn: psycopg.Connection, doc: ParsedDocument, work_id: UUID | None = None
) -> tuple[UUID, bool]:
    """Insert the document, or return the existing row for this content hash."""
    with conn.cursor() as cur:
        cur.execute(
            "select id from documents where content_hash = %s", (doc.content_hash,)
        )
        row = cur.fetchone()
        if row is not None:
            return row[0], False

        cur.execute(
            "insert into documents (work_id, kind, source_uri, content_hash, parser_version) "
            "values (%s, %s, %s, %s, %s) returning id",
            (work_id, doc.kind, doc.source_uri, doc.content_hash, "1"),
        )
        return cur.fetchone()[0], True


def replace_sections(
    conn: psycopg.Connection, document_id: UUID, doc: ParsedDocument
) -> dict[int, UUID]:
    """Delete and rewrite this document's sections. Returns ordinal -> row id."""
    with conn.cursor() as cur:
        cur.execute("delete from sections where document_id = %s", (document_id,))

        ids: dict[int, UUID] = {}
        # Parents first, so parent_id can be resolved from an earlier ordinal.
        for section in sorted(doc.sections, key=lambda s: (s.depth, s.ordinal)):
            parent_id = (
                ids.get(section.parent_ordinal)
                if section.parent_ordinal is not None
                else None
            )
            cur.execute(
                "insert into sections (document_id, parent_id, ordinal, depth, title, origin) "
                "values (%s, %s, %s, %s, %s, %s) returning id",
                (
                    document_id,
                    parent_id,
                    section.ordinal,
                    section.depth,
                    section.title,
                    section.origin,
                ),
            )
            ids[section.ordinal] = cur.fetchone()[0]

    return ids


def upsert_chunks(
    conn: psycopg.Connection,
    document_id: UUID,
    drafts: list[ChunkDraft],
    section_ids: dict[int, UUID],
    traits: dict[int, ChunkTraits],
) -> int:
    """Write chunks, replacing any existing rows for this document."""
    with conn.cursor() as cur:
        cur.execute("delete from chunks where document_id = %s", (document_id,))

        for draft in drafts:
            trait = traits.get(draft.ordinal)
            cur.execute(
                "insert into chunks ("
                "  document_id, section_id, ordinal, text, content_hash, token_count,"
                "  char_start, char_end, page_start, page_end, strategy,"
                "  reading_level, math_density, code_density, has_diagrams, language"
                ") values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (
                    document_id,
                    section_ids.get(draft.section_ordinal)
                    if draft.section_ordinal is not None
                    else None,
                    draft.ordinal,
                    draft.text,
                    draft.content_hash,
                    draft.token_count,
                    draft.char_start,
                    draft.char_end,
                    draft.page_start,
                    draft.page_end,
                    draft.strategy,
                    trait.reading_level if trait else None,
                    trait.math_density if trait else None,
                    trait.code_density if trait else None,
                    trait.has_diagrams if trait else None,
                    trait.language if trait else None,
                ),
            )

    return len(drafts)
