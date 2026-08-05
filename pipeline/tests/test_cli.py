import pytest

from kb.cli import ingest_source
from kb.parsing.base import ParseError
from tests.fixtures.make_epub import write_epub

pytestmark = pytest.mark.db


def test_ingests_an_epub_end_to_end(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    result = ingest_source(db_conn, path)

    assert result.skipped is False
    assert result.chunks_written > 0

    with db_conn.cursor() as cur:
        cur.execute(
            "select count(*) from chunks where document_id = %s", (result.document_id,)
        )
        assert cur.fetchone()[0] == result.chunks_written


def test_reingesting_the_same_source_is_skipped(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    first = ingest_source(db_conn, path)
    second = ingest_source(db_conn, path)

    assert first.skipped is False
    assert second.skipped is True
    assert first.document_id == second.document_id


def test_force_reingests(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")
    ingest_source(db_conn, path)

    forced = ingest_source(db_conn, path, force=True)

    assert forced.skipped is False
    assert forced.chunks_written > 0


def test_ledger_records_a_completed_run(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    result = ingest_source(db_conn, path)

    with db_conn.cursor() as cur:
        cur.execute(
            "select stage, status from pipeline_runs where document_id = %s",
            (result.document_id,),
        )
        rows = dict(cur.fetchall())

    assert rows["parse"] == "complete"
    assert rows["segment"] == "complete"
    assert rows["traits"] == "complete"


def test_unsupported_source_raises(db_conn, tmp_path):
    unsupported = tmp_path / "notes.rtf"
    unsupported.write_text("x")

    with pytest.raises(ParseError):
        ingest_source(db_conn, unsupported)
