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
