"""Database connection and a minimal forward-only migration runner."""

from pathlib import Path

import psycopg

from kb.config import get_settings

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "migrations"

_TRACKING_TABLE = """
create table if not exists schema_migrations (
    name       text primary key,
    applied_at timestamptz not null default now()
)
"""


def connect() -> psycopg.Connection:
    """Open a connection using the configured database URL."""
    return psycopg.connect(get_settings().database_url)


def apply_migrations(conn: psycopg.Connection) -> list[str]:
    """Apply any migration files not yet recorded. Returns names newly applied."""
    applied: list[str] = []

    with conn.cursor() as cur:
        cur.execute(_TRACKING_TABLE)
        cur.execute("select name from schema_migrations")
        already = {row[0] for row in cur.fetchall()}

    for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        if path.name in already:
            continue
        sql = path.read_text(encoding="utf-8")
        with conn.cursor() as cur:
            cur.execute(sql)
            cur.execute(
                "insert into schema_migrations (name) values (%s)", (path.name,)
            )
        applied.append(path.name)

    conn.commit()
    return applied
