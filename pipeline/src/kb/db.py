"""Database connection.

Schema is owned by Supabase — the SQL lives in `supabase/migrations/` at the
repository root and is applied with `supabase db reset` locally or
`supabase db push` to a hosted project. The pipeline deliberately carries no
migration runner of its own: one set of definitions runs in development, in
tests, and in deployment, with no second artefact to drift out of sync.
"""

import psycopg

from kb.config import get_settings


def connect() -> psycopg.Connection:
    """Open a connection using the configured database URL."""
    return psycopg.connect(get_settings().database_url)
