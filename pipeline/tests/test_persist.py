import pytest

from kb.parsing.base import ParsedDocument, ParsedSection
from kb.persist import replace_sections, upsert_chunks, upsert_document
from kb.segment import segment
from kb.traits import compute_traits

pytestmark = pytest.mark.db


@pytest.fixture
def doc():
    text = "Cache lines are sixty-four bytes.\n\nThreads share memory.\n\n"
    return ParsedDocument(
        kind="markdown",
        source_uri="persist.md",
        content_hash="p" * 64,
        title="Persist Test",
        text=text,
        sections=[
            ParsedSection(
                title="Cache", depth=0, ordinal=0,
                char_start=0, char_end=35, origin="canonical",
            ),
            ParsedSection(
                title="Threads", depth=0, ordinal=1,
                char_start=35, char_end=len(text), origin="canonical",
            ),
        ],
    )


def test_document_is_created_once(db_conn, doc):
    first_id, created_first = upsert_document(db_conn, doc)
    second_id, created_second = upsert_document(db_conn, doc)

    assert created_first is True
    assert created_second is False
    assert first_id == second_id


def test_sections_are_written_and_mapped(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)

    section_ids = replace_sections(db_conn, document_id, doc)

    assert set(section_ids) == {0, 1}
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from sections where document_id = %s", (document_id,))
        assert cur.fetchone()[0] == 2


def test_replacing_sections_is_idempotent(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)

    replace_sections(db_conn, document_id, doc)
    replace_sections(db_conn, document_id, doc)

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from sections where document_id = %s", (document_id,))
        assert cur.fetchone()[0] == 2


def test_chunks_are_written_with_traits(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)
    section_ids = replace_sections(db_conn, document_id, doc)
    drafts = segment(doc)
    traits = {d.ordinal: compute_traits(d.text) for d in drafts}

    written = upsert_chunks(db_conn, document_id, drafts, section_ids, traits)

    assert written == len(drafts)
    with db_conn.cursor() as cur:
        cur.execute(
            "select text, content_hash, language, section_id from chunks "
            "where document_id = %s order by ordinal",
            (document_id,),
        )
        rows = cur.fetchall()

    assert len(rows) == len(drafts)
    assert all(row[1] is not None for row in rows)
    assert all(row[3] is not None for row in rows)


def test_rerunning_chunks_does_not_duplicate(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)
    section_ids = replace_sections(db_conn, document_id, doc)
    drafts = segment(doc)
    traits = {d.ordinal: compute_traits(d.text) for d in drafts}

    upsert_chunks(db_conn, document_id, drafts, section_ids, traits)
    upsert_chunks(db_conn, document_id, drafts, section_ids, traits)

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from chunks where document_id = %s", (document_id,))
        assert cur.fetchone()[0] == len(drafts)


def test_resectioning_alone_orphans_existing_chunks(db_conn, doc):
    """replace_sections mints new section UUIDs on every call, even for identical
    input. If it runs without upsert_chunks following in the same transaction,
    every existing chunk's section_id is set NULL by the FK's ON DELETE SET NULL
    action — permanently, until a later full chunk rerun repairs it. Task 11 must
    therefore always run replace_sections and upsert_chunks together in one
    transaction whenever chunks already exist for the document.
    """
    document_id, _ = upsert_document(db_conn, doc)
    section_ids = replace_sections(db_conn, document_id, doc)
    drafts = segment(doc)
    traits = {d.ordinal: compute_traits(d.text) for d in drafts}
    upsert_chunks(db_conn, document_id, drafts, section_ids, traits)

    # Resection alone, with no matching upsert_chunks call.
    replace_sections(db_conn, document_id, doc)

    with db_conn.cursor() as cur:
        cur.execute(
            "select section_id from chunks where document_id = %s order by ordinal",
            (document_id,),
        )
        rows = cur.fetchall()

    assert len(rows) == len(drafts)
    assert all(row[0] is None for row in rows)
