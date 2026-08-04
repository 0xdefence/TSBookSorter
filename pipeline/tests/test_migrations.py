import psycopg
import pytest

pytestmark = pytest.mark.db


def test_migrations_create_expected_tables(db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "select table_name from information_schema.tables "
            "where table_schema = current_schema()"
        )
        tables = {row[0] for row in cur.fetchall()}

    assert {"works", "documents", "sections", "chunks", "pipeline_runs"} <= tables


def test_chunk_uniqueness_on_document_and_hash(db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "insert into documents (kind, source_uri, content_hash, parser_version) "
            "values ('markdown', 'x.md', 'doc-hash', '1') returning id"
        )
        doc_id = cur.fetchone()[0]

        insert = (
            "insert into chunks (document_id, ordinal, text, content_hash, "
            "token_count, char_start, char_end, strategy) "
            "values (%s, %s, 'body', 'chunk-hash', 2, 0, 4, 'fixed_window')"
        )
        cur.execute(insert, (doc_id, 0))

        # Assert the specific integrity error. A bare `Exception` would also pass
        # on UndefinedColumn, so a misspelled column would leave this test green
        # while verifying nothing.
        with pytest.raises(psycopg.errors.UniqueViolation):
            cur.execute(insert, (doc_id, 1))  # same content_hash, same document


def test_ledger_is_unique_per_document_stage_and_input(db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "insert into documents (kind, source_uri, content_hash, parser_version) "
            "values ('markdown', 'y.md', 'doc-hash-2', '1') returning id"
        )
        doc_id = cur.fetchone()[0]

        insert = (
            "insert into pipeline_runs (document_id, stage, input_hash, status) "
            "values (%s, 'parse', 'abc', 'complete')"
        )
        cur.execute(insert, (doc_id,))

        with pytest.raises(psycopg.errors.UniqueViolation):
            cur.execute(insert, (doc_id,))
