import os

# textstat -> nltk pulls in nltk's CWE-427 import guard (nltk/inisec.py), which
# blocks any import whose resolved path lives under the current working
# directory. Because uv places .venv inside the project directory, every
# package in site-packages resolves as "under cwd" and gets blocked — this is
# unrelated to sys.path safety (PYTHONSAFEPATH/-P do not help; verified). Must
# be set before anything imports `textstat` (and therefore `kb.traits`).
os.environ.setdefault("NLTK_DISABLE_IMPORT_SECURITY", "1")

import psycopg
import pytest

from kb.db import apply_migrations


@pytest.fixture(scope="session")
def database_url() -> str:
    url = os.environ.get("KB_DATABASE_URL")
    if not url:
        pytest.skip("KB_DATABASE_URL not set; skipping database tests")
    return url


@pytest.fixture(scope="session")
def migrated_database(database_url: str) -> str:
    with psycopg.connect(database_url) as conn:
        apply_migrations(conn)
        conn.commit()
    return database_url


@pytest.fixture
def db_conn(migrated_database: str):
    """A connection wrapped in a transaction that is rolled back after the test."""
    with psycopg.connect(migrated_database) as conn:
        conn.autocommit = False
        yield conn
        conn.rollback()
