"""Database connection.

Schema is owned by Supabase — the SQL lives in `supabase/migrations/` at the
repository root and is applied with `supabase db reset` locally or
`supabase db push` to a hosted project. The pipeline deliberately carries no
migration runner of its own: one set of definitions runs in development, in
tests, and in deployment, with no second artefact to drift out of sync.
"""

from uuid import UUID

import psycopg

from kb.config import get_settings


def connect() -> psycopg.Connection:
    """Open a connection using the configured database URL."""
    return psycopg.connect(get_settings().database_url)


def work_id_by_title(conn: psycopg.Connection, title: str) -> UUID:
    """Look up a `works.id` by exact title.

    Shared by `kb ingest --work-title` and `kb seed-graph`, both of which need
    to resolve a catalogue title to the row it names before writing anything
    that references it.
    """
    with conn.cursor() as cur:
        cur.execute("select id from works where title = %s", (title,))
        row = cur.fetchone()
    if row is None:
        raise LookupError(
            f"No works row titled {title!r}. Run `kb seed` first to load the "
            "catalogue from pipeline/fixtures/bookShelf.ts."
        )
    return row[0]
