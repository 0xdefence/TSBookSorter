import re

import pytest
from typer.testing import CliRunner

from kb.cli import app, ingest_source
from kb.parsing.base import ParseError
from tests.fixtures.make_epub import write_epub

pytestmark = pytest.mark.db

runner = CliRunner()

_DOCUMENT_ID = re.compile(r"\(([0-9a-fA-F-]{36})\)")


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


def test_ingest_cli_with_known_work_title_links_the_document(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")
    with db_conn.cursor() as cur:
        cur.execute("select id, title from works order by title limit 1")
        work_id, work_title = cur.fetchone()

    result = runner.invoke(app, ["ingest", str(path), "--work-title", work_title])

    assert result.exit_code == 0, result.output
    match = _DOCUMENT_ID.search(result.output)
    assert match is not None, result.output

    with db_conn.cursor() as cur:
        cur.execute("select work_id from documents where id = %s", (match.group(1),))
        assert cur.fetchone()[0] == work_id


def test_ingest_cli_with_unknown_work_title_errors_and_writes_nothing(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from documents")
        before = cur.fetchone()[0]

    result = runner.invoke(
        app, ["ingest", str(path), "--work-title", "Not A Cataloged Title, For Real"]
    )

    assert result.exit_code != 0
    assert isinstance(result.exception, LookupError)
    assert "No works row titled" in str(result.exception)

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from documents")
        after = cur.fetchone()[0]
    assert after == before


def test_ingest_cli_without_work_title_leaves_work_id_null(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    result = runner.invoke(app, ["ingest", str(path)])

    assert result.exit_code == 0, result.output
    assert "Warning" in result.output
    match = _DOCUMENT_ID.search(result.output)
    assert match is not None, result.output

    with db_conn.cursor() as cur:
        cur.execute("select work_id from documents where id = %s", (match.group(1),))
        assert cur.fetchone()[0] is None
