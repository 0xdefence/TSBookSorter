import os

import psycopg
import pytest
from pydantic import ValidationError

from kb.config import get_settings

# The tables every database test depends on. Schema is owned by Supabase
# (supabase/migrations/), applied with `supabase db reset` or `supabase db push`
# — the pipeline no longer carries its own migration runner, so that one set of
# definitions is what runs locally and what deploys to a hosted project.
_REQUIRED_TABLES = (
    "works",
    "documents",
    "sections",
    "chunks",
    "pipeline_runs",
    "concepts",
    "stages",
    "stage_prereqs",
    "flashcards",
    "concept_mastery",
)

_MISSING_SCHEMA_HINT = (
    "KB_DATABASE_URL points at a database without the pipeline schema "
    "(missing: {missing}).\n"
    "Apply it with:  supabase db reset\n"
    "and make sure KB_DATABASE_URL matches `supabase status` (default port 54322)."
)


@pytest.fixture(scope="session")
def database_url() -> str:
    """Resolve the database URL the same way the application does.

    Reading `os.environ` directly is not enough: `.env` is loaded by
    pydantic-settings, not exported into the process environment. A conftest
    that only checks `os.environ` skips every database test on a machine whose
    `.env` is perfectly correct — and a run reporting "54 passed, 22 skipped"
    looks like success.
    """
    if url := os.environ.get("KB_DATABASE_URL"):
        return url

    try:
        return get_settings().database_url
    except ValidationError:
        pytest.skip(
            "No database configured. Set KB_DATABASE_URL, or create pipeline/.env "
            "(see .env.example). Local Supabase: `supabase start`."
        )


@pytest.fixture(scope="session")
def migrated_database(database_url: str) -> str:
    """Assert the Supabase-owned schema is present. Never creates it.

    Failing loudly here beats skipping: a missing schema is a setup mistake, and
    a silent skip would look identical to a passing run.
    """
    with psycopg.connect(database_url) as conn, conn.cursor() as cur:
        cur.execute(
            "select table_name from information_schema.tables "
            "where table_schema = current_schema()"
        )
        present = {row[0] for row in cur.fetchall()}

    missing = [table for table in _REQUIRED_TABLES if table not in present]
    if missing:
        pytest.fail(_MISSING_SCHEMA_HINT.format(missing=", ".join(missing)))

    return database_url


@pytest.fixture
def db_conn(migrated_database: str):
    """A connection wrapped in a transaction that is rolled back after the test."""
    with psycopg.connect(migrated_database) as conn:
        conn.autocommit = False
        yield conn
        conn.rollback()


@pytest.fixture
def committed_work(migrated_database: str):
    """A `works` row that other database connections can actually see.

    `db_conn` wraps each test in a transaction that is rolled back, which is the
    right default -- but the ingest CLI opens its OWN connection, so anything
    written inside that uncommitted transaction is invisible to it. A test that
    needs the CLI to find a work therefore needs the row committed.

    It commits its own row rather than reading whatever `kb seed` happens to
    have left behind. Depending on ambient database state is why the
    `--work-title` test passed on every developer machine (which has 39 seeded
    works) and failed the first time CI ever reached it, against a freshly
    migrated and entirely empty database.

    Teardown deletes the work; `documents.work_id` is `on delete cascade`, so
    the document, sections and chunks the CLI wrote go with it.
    """
    title = "Erin Test Work -- CLI Linking"

    with psycopg.connect(migrated_database, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "insert into works (kind, title, authors, subjects) "
                "values ('book', %s, %s, %s) returning id",
                (title, ["Test Author"], ["testing"]),
            )
            work_id = cur.fetchone()[0]

    try:
        yield work_id, title
    finally:
        with psycopg.connect(migrated_database, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute("delete from works where id = %s", (work_id,))
