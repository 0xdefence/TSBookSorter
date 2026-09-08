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


def test_row_level_security_is_enabled_on_every_table(db_conn):
    """RLS is the standard, and this test is what enforces it.

    A new table added without `enable row level security` fails here, so the
    convention cannot quietly lapse. Matters most for the learner_* tables in
    Plan 2, which hold accessibility accommodations.
    """
    with db_conn.cursor() as cur:
        cur.execute(
            "select c.relname from pg_class c "
            "join pg_namespace n on n.oid = c.relnamespace "
            "where n.nspname = 'public' and c.relkind = 'r' "
            "and not c.relrowsecurity "
            "order by c.relname"
        )
        unprotected = [row[0] for row in cur.fetchall()]

    assert unprotected == [], (
        f"tables without RLS: {', '.join(unprotected)}. "
        "Add `alter table <name> enable row level security;` to the migration "
        "that creates them."
    )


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


GRAPH_TABLES = {
    "topics",
    "concepts",
    "concept_aliases",
    "raw_concepts",
    "concept_edges",
    "broken_edges",
    "concept_teachings",
    "flashcards",
    "flashcard_concepts",
    "stages",
    "stage_concepts",
    "stage_prereqs",
    "raw_concept_embeddings",
    "concept_embeddings",
    "chunk_embeddings",
    "concept_merge_reviews",
    "learner_profiles",
    "learner_accommodations",
    "learner_aptitudes",
    "concept_mastery",
}

NEW_ENUMS = {
    "edge_source",
    "teaching_role",
    "card_kind",
    "review_status",
    "accommodation_kind",
    "profile_source",
    "aptitude_dimension",
}


def test_graph_and_learner_tables_exist(db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "select table_name from information_schema.tables "
            "where table_schema = current_schema()"
        )
        tables = {row[0] for row in cur.fetchall()}

    assert GRAPH_TABLES <= tables, f"missing: {sorted(GRAPH_TABLES - tables)}"


def test_graph_enums_exist(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("select typname from pg_type where typtype = 'e'")
        enums = {row[0] for row in cur.fetchall()}

    assert NEW_ENUMS <= enums, f"missing: {sorted(NEW_ENUMS - enums)}"


def test_concept_edges_reject_self_loops(db_conn):
    """The DAG guarantee starts in the schema, not in Python.

    A self-loop is a cycle of length one. Blocking it here means stage 6's
    cycle-breaking never has to consider the degenerate case, and a buggy
    extractor cannot corrupt the graph through this door.
    """
    with db_conn.cursor() as cur:
        cur.execute(
            "insert into concepts (canonical_name, definition, resolution_version) "
            "values ('x', 'd', 'test') returning id"
        )
        concept_id = cur.fetchone()[0]

        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute(
                "insert into concept_edges "
                "(prerequisite_id, dependent_id, confidence, source) "
                "values (%s, %s, 1.0, 'manual')",
                (concept_id, concept_id),
            )


def test_concept_mastery_level_is_bounded(db_conn):
    """`level` is a 0..1 probability-like score. 1.7 is a bug, not a great result."""
    with db_conn.cursor() as cur:
        cur.execute(
            "insert into concepts (canonical_name, definition, resolution_version) "
            "values ('y', 'd', 'test') returning id"
        )
        concept_id = cur.fetchone()[0]

        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute(
                "insert into concept_mastery (user_id, concept_id, level) "
                "values (gen_random_uuid(), %s, 1.7)",
                (concept_id,),
            )
