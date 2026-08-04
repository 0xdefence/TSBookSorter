import os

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
