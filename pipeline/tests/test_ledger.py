import pytest

from kb.ledger import finish_run, is_complete, start_run

pytestmark = pytest.mark.db


@pytest.fixture
def document_id(db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "insert into documents (kind, source_uri, content_hash, parser_version) "
            "values ('markdown', 'l.md', 'ledger-doc', '1') returning id"
        )
        return cur.fetchone()[0]


def test_unrun_stage_is_not_complete(db_conn, document_id):
    assert is_complete(db_conn, document_id, "parse", "hash-1") is False


def test_finished_run_is_complete(db_conn, document_id):
    run_id = start_run(db_conn, document_id, "parse", "hash-1")
    finish_run(db_conn, run_id, "complete")

    assert is_complete(db_conn, document_id, "parse", "hash-1") is True


def test_failed_run_is_not_complete(db_conn, document_id):
    run_id = start_run(db_conn, document_id, "parse", "hash-2")
    finish_run(db_conn, run_id, "failed", error={"message": "boom"})

    assert is_complete(db_conn, document_id, "parse", "hash-2") is False


def test_different_input_hash_is_a_separate_run(db_conn, document_id):
    run_id = start_run(db_conn, document_id, "segment", "hash-a")
    finish_run(db_conn, run_id, "complete")

    assert is_complete(db_conn, document_id, "segment", "hash-b") is False


def test_restarting_a_stage_reuses_the_row(db_conn, document_id):
    first = start_run(db_conn, document_id, "parse", "hash-3")
    finish_run(db_conn, first, "failed", error={"message": "transient"})

    second = start_run(db_conn, document_id, "parse", "hash-3")
    finish_run(db_conn, second, "complete")

    assert first == second
    assert is_complete(db_conn, document_id, "parse", "hash-3") is True
