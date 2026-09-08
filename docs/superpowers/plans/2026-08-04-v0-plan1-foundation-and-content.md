# v0 Plan 1 — Foundation & Content Ingestion

> **Status: complete — all 12 tasks delivered.** Marked off 2026-08-06.
>
> Evidence: `cd pipeline && uv run pytest` passes 89 tests, and CI runs that
> suite against a freshly migrated database on every pull request. Task 11's
> manual step ("verify against a real book") is ticked on the evidence of 34
> ingested documents and 107 chunks in the development database, not a recorded
> transcript.
>
> **One deliverable has since been deliberately removed.** Task 3 is titled
> "Database migrations and runner"; the runner is gone. Schema is now owned
> solely by `supabase/migrations/`, applied with the Supabase CLI, so a single
> set of definitions runs locally, in CI and in production. The task was
> completed as written and then superseded — see the note in
> `pipeline/tests/conftest.py`.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ingest an EPUB, PDF or Markdown source into Supabase Postgres as content-addressed chunks with computed traits, resumably and idempotently.

**Architecture:** A Python CLI writes rows to Postgres; nothing calls it over HTTP. Sources are parsed into `documents` + `sections`, segmented into `chunks` keyed by a SHA-256 of their normalised text, then annotated with deterministic readability and density traits. A `pipeline_runs` ledger records what has been done per (document, stage, input hash), so re-running is a no-op and an improved segmenter only re-processes chunks whose text actually changed.

**Tech Stack:** Python 3.12 · psycopg 3 (plain SQL, no ORM) · Pydantic v2 + pydantic-settings · ebooklib + BeautifulSoup (EPUB) · pypdf (PDF) · py3langid (language) · Typer (CLI) · pytest · uv for dependency management. Readability is computed directly (see Task 9) rather than via `textstat`, which drags in `nltk`.

**Spec:** `docs/superpowers/specs/2026-08-04-v0-ingestion-pipeline-design.md` — §4.2 (content layers), §4.9 (run ledger), §7 stages 1–3, §8 (error handling), §9 (testing).

## Global Constraints

- **Python 3.12.** Pin `requires-python = ">=3.12,<3.13"`. The machine has 3.14, which lacks wheels for some dependencies; `uv` will fetch 3.12 automatically.
- **All Python lives under `pipeline/`.** The repo root remains the TypeScript project. Never add Python files to `src/`.
- **No ORM.** Database access is plain SQL through psycopg 3. The schema is the contract (spec §3).
- **`chunks.content_hash` is `sha256` of the chunk's whitespace-normalised text**, never of the raw text. Whitespace differences must not produce a new chunk.
- **`documents.content_hash` is `sha256` of the source file's raw bytes**, unmodified.
- **No text loss.** Concatenating a document's chunks in ordinal order must reproduce the parsed document text, modulo whitespace. This is asserted in tests and is the invariant that protects everything downstream.
- **`page_start` / `page_end` are nullable and stay NULL for EPUB and Markdown.** Only PDF populates them. Position is measured in chunks, not pages (spec §5).
- **Every stage writes a `pipeline_runs` row** with `status`, `input_hash`, and timings. A stage is complete only when its verify assertion passes.
- **Commit after every task.** Conventional Commits (`feat:`, `test:`, `chore:`).

---

## File Structure

```
pipeline/
  pyproject.toml                  # deps, pytest + ruff config
  .env.example                    # KB_DATABASE_URL and friends
  src/kb/
    __init__.py
    config.py                     # Settings via pydantic-settings
    hashing.py                    # normalise_text, hash_text, hash_bytes
    db.py                         # connection helper, migration runner
    ledger.py                     # pipeline_runs read/write
    parsing/
      __init__.py
      base.py                     # ParsedDocument / ParsedSection / ParseError
      markdown.py                 # heading-hierarchy parser
      epub.py                     # spine + NCX parser
      pdf.py                      # text + outline parser, scanned-source rejection
      dispatch.py                 # pick a parser by file extension
    persist.py                    # write documents + sections + chunks
    segment.py                    # canonical + fixed-window chunking
    traits.py                     # readability, density, language
    cli.py                        # `kb` entrypoint
  migrations/
    001_extensions_and_enums.sql
    002_content.sql
    003_ledger.sql
  tests/
    __init__.py                   # required — see Task 1 (makes `tests` a regular package)
    conftest.py                   # DB fixture, migration application
    fixtures/
      __init__.py                 # required — same reason
      make_epub.py                # builds a minimal 3-chapter EPUB
      make_pdf.py                 # builds a small text PDF
      sample.md
    test_hashing.py
    test_ledger.py
    test_parse_markdown.py
    test_parse_epub.py
    test_parse_pdf.py
    test_persist.py
    test_segment.py
    test_traits.py
    test_cli.py
```

**Responsibilities:** `parsing/` turns bytes into a `ParsedDocument` and knows nothing about the database. `persist.py` is the only module that writes content rows. `segment.py` and `traits.py` are pure functions over parsed data. `ledger.py` is the only module that touches `pipeline_runs`. This split means every stage except `persist` is testable without a database.

---

### Task 1: Project scaffolding and configuration

**Files:**
- Create: `pipeline/pyproject.toml`, `pipeline/.env.example`, `pipeline/src/kb/__init__.py`, `pipeline/src/kb/config.py`
- Test: `pipeline/tests/test_config.py`

**Interfaces:**
- Consumes: nothing
- Produces: `kb.config.get_settings() -> Settings` with fields `database_url: str`, `target_chunk_tokens: int = 800`, `chunk_overlap_tokens: int = 80`, `min_chars_per_page: int = 50`, `parser_version: str = "1"`. Cached via `functools.lru_cache`, so tests must call `get_settings.cache_clear()` after changing env vars.

- [x] **Step 1: Create the package layout and `pyproject.toml`**

```bash
mkdir -p pipeline/src/kb/parsing pipeline/migrations pipeline/tests/fixtures
touch pipeline/src/kb/__init__.py pipeline/src/kb/parsing/__init__.py
touch pipeline/tests/__init__.py pipeline/tests/fixtures/__init__.py
```

The two `tests/` `__init__.py` files are **required, not optional**. `tests` is a
common top-level package name for third-party distributions to ship into
site-packages, and any that does will shadow a namespace-package `pipeline/tests`
— making `from tests.fixtures.make_epub import ...` resolve to the wrong module.
This was first hit with `textstat` (since removed in Task 9), but the hazard is
generic. Making `tests` and `tests/fixtures` regular packages resolves the local
one first. Tasks 6, 7 and 11 import fixture builders this way.

`pipeline/pyproject.toml`:

```toml
[project]
name = "kb-pipeline"
version = "0.1.0"
description = "Content ingestion pipeline for the learning knowledge graph"
requires-python = ">=3.12,<3.13"
dependencies = [
    "pydantic>=2.7",
    "pydantic-settings>=2.3",
    "psycopg[binary]>=3.2",
    "ebooklib>=0.18",
    "beautifulsoup4>=4.12",
    "lxml>=5.2",
    "pypdf>=4.2",
    "py3langid>=0.3",
    "typer>=0.12",
]

[project.scripts]
kb = "kb.cli:app"

[dependency-groups]
dev = [
    "pytest>=8.2",
    "reportlab>=4.2",
]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.hatch.build.targets.wheel]
packages = ["src/kb"]

[tool.pytest.ini_options]
testpaths = ["tests"]
pythonpath = ["src", "."]
addopts = "-v"
markers = ["db: requires a live Postgres (set KB_DATABASE_URL)"]
```

`pythonpath` includes `"."` as well as `"src"` so that tests can import their own
fixture builders as `tests.fixtures.make_epub`. Without it those imports fail with
`ModuleNotFoundError: No module named 'tests'`.

`pipeline/.env.example`:

```
KB_DATABASE_URL=postgresql://postgres:postgres@localhost:54322/postgres
KB_TARGET_CHUNK_TOKENS=800
KB_CHUNK_OVERLAP_TOKENS=80
```

- [x] **Step 2: Write the failing test**

`pipeline/tests/test_config.py`:

```python
import pytest

from kb.config import get_settings


def test_settings_read_database_url_from_env(monkeypatch):
    monkeypatch.setenv("KB_DATABASE_URL", "postgresql://u:p@localhost:5432/db")
    get_settings.cache_clear()

    settings = get_settings()

    assert settings.database_url == "postgresql://u:p@localhost:5432/db"


def test_settings_have_chunking_defaults(monkeypatch):
    monkeypatch.setenv("KB_DATABASE_URL", "postgresql://u:p@localhost:5432/db")
    get_settings.cache_clear()

    settings = get_settings()

    assert settings.target_chunk_tokens == 800
    assert settings.chunk_overlap_tokens == 80
    assert settings.parser_version == "1"


def test_settings_are_cached(monkeypatch):
    monkeypatch.setenv("KB_DATABASE_URL", "postgresql://u:p@localhost:5432/db")
    get_settings.cache_clear()

    assert get_settings() is get_settings()
```

- [x] **Step 3: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_config.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.config'`

- [x] **Step 4: Write the minimal implementation**

`pipeline/src/kb/config.py`:

```python
"""Runtime configuration, read from KB_-prefixed environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="KB_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str

    # Segmentation
    target_chunk_tokens: int = 800
    chunk_overlap_tokens: int = 80

    # Parsing
    min_chars_per_page: int = 50
    parser_version: str = "1"


@lru_cache
def get_settings() -> Settings:
    """Return cached settings. Call get_settings.cache_clear() in tests."""
    return Settings()
```

- [x] **Step 5: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_config.py -v
```

Expected: 3 passed

- [x] **Step 6: Commit**

```bash
git add pipeline/
git commit -m "feat(pipeline): scaffold Python package and settings"
```

---

### Task 2: Content hashing

**Files:**
- Create: `pipeline/src/kb/hashing.py`
- Test: `pipeline/tests/test_hashing.py`

**Interfaces:**
- Consumes: nothing
- Produces: `normalise_text(text: str) -> str`, `hash_text(text: str) -> str`, `hash_bytes(data: bytes) -> str`. All hashes are lowercase hex SHA-256, 64 characters.

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_hashing.py`:

```python
from kb.hashing import hash_bytes, hash_text, normalise_text


def test_normalise_collapses_whitespace_and_strips():
    assert normalise_text("  hello   \n\t world \n") == "hello world"


def test_hash_text_is_stable_across_whitespace_differences():
    assert hash_text("hello world") == hash_text("hello    world")
    assert hash_text("hello world") == hash_text("\n hello \t world \n")


def test_hash_text_differs_for_different_content():
    assert hash_text("hello world") != hash_text("hello worlds")


def test_hash_bytes_is_exact_and_not_normalised():
    assert hash_bytes(b"a b") != hash_bytes(b"a  b")


def test_hashes_are_64_char_lowercase_hex():
    digest = hash_text("anything")
    assert len(digest) == 64
    assert digest == digest.lower()
    assert all(c in "0123456789abcdef" for c in digest)
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_hashing.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.hashing'`

- [x] **Step 3: Write the minimal implementation**

`pipeline/src/kb/hashing.py`:

```python
"""Content-addressing helpers.

Chunk identity is the hash of *normalised* text, so that a re-parse producing
different whitespace does not invent a new chunk. Document identity is the hash
of the raw source bytes, unmodified.
"""

import hashlib
import re

_WHITESPACE = re.compile(r"\s+")


def normalise_text(text: str) -> str:
    """Collapse all whitespace runs to a single space and strip the ends."""
    return _WHITESPACE.sub(" ", text).strip()


def hash_bytes(data: bytes) -> str:
    """SHA-256 of raw bytes, as lowercase hex."""
    return hashlib.sha256(data).hexdigest()


def hash_text(text: str) -> str:
    """SHA-256 of whitespace-normalised text, as lowercase hex."""
    return hash_bytes(normalise_text(text).encode("utf-8"))
```

- [x] **Step 4: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_hashing.py -v
```

Expected: 5 passed

- [x] **Step 5: Commit**

```bash
git add pipeline/src/kb/hashing.py pipeline/tests/test_hashing.py
git commit -m "feat(pipeline): content-addressing helpers"
```

---

### Task 3: Database migrations and runner

**Files:**
- Create: `pipeline/migrations/001_extensions_and_enums.sql`, `pipeline/migrations/002_content.sql`, `pipeline/migrations/003_ledger.sql`, `pipeline/src/kb/db.py`, `pipeline/tests/conftest.py`
- Test: `pipeline/tests/test_migrations.py`

**Interfaces:**
- Consumes: `kb.config.get_settings`
- Produces: `kb.db.connect() -> psycopg.Connection`, `kb.db.apply_migrations(conn: psycopg.Connection) -> list[str]` returning the names of migrations newly applied. A `db_conn` pytest fixture yielding a migrated connection inside a transaction that is rolled back after each test.

**Prerequisite:** a running Postgres 15+. Local Supabase (`supabase start`) exposes one on port 54322. Set `KB_DATABASE_URL` before running the `db`-marked tests.

- [x] **Step 1: Write the migration SQL**

`pipeline/migrations/001_extensions_and_enums.sql`:

```sql
create extension if not exists "uuid-ossp";
create extension if not exists vector;

do $$ begin
    create type work_kind as enum ('book','paper','course','article');
exception when duplicate_object then null; end $$;

do $$ begin
    create type source_kind as enum ('epub','pdf','markdown','html');
exception when duplicate_object then null; end $$;

do $$ begin
    create type section_origin as enum ('canonical','synthetic');
exception when duplicate_object then null; end $$;

do $$ begin
    create type chunk_strategy as enum ('canonical_section','semantic_split','fixed_window');
exception when duplicate_object then null; end $$;

do $$ begin
    create type exposition_style as enum ('formal','analogy','worked_example','visual','narrative');
exception when duplicate_object then null; end $$;

do $$ begin
    create type difficulty as enum ('beginner','intermediate','advanced','expert');
exception when duplicate_object then null; end $$;

do $$ begin
    create type pipeline_stage as enum
        ('parse','segment','traits','extract','resolve','edges','cluster','cards','assemble');
exception when duplicate_object then null; end $$;

do $$ begin
    create type run_status as enum ('running','complete','failed','partial');
exception when duplicate_object then null; end $$;
```

`pipeline/migrations/002_content.sql`:

```sql
create table if not exists works (
    id                uuid primary key default gen_random_uuid(),
    kind              work_kind not null,
    title             text not null,
    authors           text[] not null default '{}',
    subjects          text[] not null default '{}',
    stated_difficulty difficulty,
    summary           text,
    page_count        int,
    created_at        timestamptz not null default now()
);

create table if not exists documents (
    id             uuid primary key default gen_random_uuid(),
    work_id        uuid references works(id) on delete cascade,
    kind           source_kind not null,
    source_uri     text not null,
    content_hash   text not null unique,
    parser_version text not null,
    parsed_at      timestamptz not null default now()
);

create table if not exists sections (
    id          uuid primary key default gen_random_uuid(),
    document_id uuid not null references documents(id) on delete cascade,
    parent_id   uuid references sections(id) on delete cascade,
    ordinal     int  not null,
    depth       int  not null default 0,
    title       text not null,
    origin      section_origin not null,
    unique (document_id, parent_id, ordinal)
);

create table if not exists chunks (
    id           uuid primary key default gen_random_uuid(),
    document_id  uuid not null references documents(id) on delete cascade,
    section_id   uuid references sections(id) on delete set null,
    ordinal      int  not null,
    text         text not null,
    content_hash text not null,
    token_count  int  not null,
    char_start   int  not null,
    char_end     int  not null,
    page_start   int,
    page_end     int,
    strategy     chunk_strategy not null,

    reading_level real,
    math_density  real,
    code_density  real,
    has_diagrams  boolean,
    language      text,
    exposition    exposition_style,

    unique (document_id, ordinal),
    unique (document_id, content_hash)
);

create index if not exists chunks_document_ordinal_idx on chunks (document_id, ordinal);
create index if not exists sections_document_idx on sections (document_id);
```

`pipeline/migrations/003_ledger.sql`:

```sql
create table if not exists pipeline_runs (
    id             uuid primary key default gen_random_uuid(),
    document_id    uuid references documents(id) on delete cascade,
    stage          pipeline_stage not null,
    input_hash     text not null,
    status         run_status not null,
    model          text,
    prompt_version text,
    tokens_in      int,
    tokens_out     int,
    error          jsonb,
    started_at     timestamptz not null default now(),
    finished_at    timestamptz,
    unique (document_id, stage, input_hash)
);
```

- [x] **Step 2: Write the failing test**

`pipeline/tests/test_migrations.py`:

```python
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
```

`pipeline/tests/conftest.py`:

```python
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
```

- [x] **Step 3: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_migrations.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.db'`

- [x] **Step 4: Write the minimal implementation**

`pipeline/src/kb/db.py`:

```python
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
```

- [x] **Step 5: Start Postgres and run the tests**

```bash
# If using local Supabase:
supabase start
export KB_DATABASE_URL=postgresql://postgres:postgres@localhost:54322/postgres

cd pipeline && uv run pytest tests/test_migrations.py -v
```

Expected: 3 passed. If `KB_DATABASE_URL` is unset the tests skip rather than fail — confirm you see "passed", not "skipped".

- [x] **Step 6: Commit**

```bash
git add pipeline/migrations pipeline/src/kb/db.py pipeline/tests/conftest.py pipeline/tests/test_migrations.py
git commit -m "feat(pipeline): content and ledger migrations with runner"
```

---

### Task 4: Run ledger

**Files:**
- Create: `pipeline/src/kb/ledger.py`
- Test: `pipeline/tests/test_ledger.py`

**Interfaces:**
- Consumes: `psycopg.Connection`
- Produces:
  - `is_complete(conn, document_id: UUID, stage: str, input_hash: str) -> bool`
  - `start_run(conn, document_id: UUID, stage: str, input_hash: str) -> UUID`
  - `finish_run(conn, run_id: UUID, status: str, error: dict | None = None, tokens_in: int | None = None, tokens_out: int | None = None) -> None`
  - `status` must be one of `"complete" | "failed" | "partial"`.

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_ledger.py`:

```python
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
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_ledger.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.ledger'`

- [x] **Step 3: Write the minimal implementation**

`pipeline/src/kb/ledger.py`:

```python
"""The pipeline_runs ledger: what work is already done, per document and stage."""

import json
from uuid import UUID

import psycopg


def is_complete(
    conn: psycopg.Connection, document_id: UUID, stage: str, input_hash: str
) -> bool:
    """True only when a run for this exact input finished with status 'complete'."""
    with conn.cursor() as cur:
        cur.execute(
            "select status from pipeline_runs "
            "where document_id = %s and stage = %s and input_hash = %s",
            (document_id, stage, input_hash),
        )
        row = cur.fetchone()
    return row is not None and row[0] == "complete"


def start_run(
    conn: psycopg.Connection, document_id: UUID, stage: str, input_hash: str
) -> UUID:
    """Open (or re-open) the run row for this document/stage/input. Idempotent."""
    with conn.cursor() as cur:
        cur.execute(
            "insert into pipeline_runs (document_id, stage, input_hash, status) "
            "values (%s, %s, %s, 'running') "
            "on conflict (document_id, stage, input_hash) do update "
            "set status = 'running', started_at = now(), "
            "    finished_at = null, error = null "
            "returning id",
            (document_id, stage, input_hash),
        )
        return cur.fetchone()[0]


def finish_run(
    conn: psycopg.Connection,
    run_id: UUID,
    status: str,
    error: dict | None = None,
    tokens_in: int | None = None,
    tokens_out: int | None = None,
) -> None:
    """Close a run. status must be 'complete', 'failed' or 'partial'."""
    if status not in {"complete", "failed", "partial"}:
        raise ValueError(f"invalid run status: {status}")

    with conn.cursor() as cur:
        cur.execute(
            "update pipeline_runs set status = %s, finished_at = now(), "
            "error = %s, tokens_in = %s, tokens_out = %s where id = %s",
            (
                status,
                json.dumps(error) if error is not None else None,
                tokens_in,
                tokens_out,
                run_id,
            ),
        )
```

- [x] **Step 4: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_ledger.py -v
```

Expected: 5 passed

- [x] **Step 5: Commit**

```bash
git add pipeline/src/kb/ledger.py pipeline/tests/test_ledger.py
git commit -m "feat(pipeline): pipeline_runs ledger with idempotent restarts"
```

---

### Task 5: Parser contract and Markdown parser

**Files:**
- Create: `pipeline/src/kb/parsing/base.py`, `pipeline/src/kb/parsing/markdown.py`, `pipeline/tests/fixtures/sample.md`
- Test: `pipeline/tests/test_parse_markdown.py`

**Interfaces:**
- Consumes: `kb.hashing.hash_bytes`
- Produces:
  - `ParsedSection` — Pydantic model: `title: str`, `depth: int`, `ordinal: int`, `char_start: int`, `char_end: int`, `origin: Literal["canonical","synthetic"]`, `parent_ordinal: int | None`
  - `ParsedDocument` — Pydantic model: `kind: Literal["epub","pdf","markdown","html"]`, `source_uri: str`, `content_hash: str`, `title: str | None`, `authors: list[str]`, `text: str`, `sections: list[ParsedSection]`, `page_breaks: list[int]` (character offsets where a new page begins; empty for non-PDF)
  - `ParseError(Exception)`
  - `parse_markdown(path: Path) -> ParsedDocument`

`char_start` / `char_end` index into `ParsedDocument.text`. Section ranges must be contiguous and cover the whole document.

- [x] **Step 1: Create the fixture**

`pipeline/tests/fixtures/sample.md`:

```markdown
# Performance Fundamentals

Why performance matters before anything else.

## CPU Cache

Cache lines are sixty-four bytes on most modern hardware.

## Memory Layout

Struct padding wastes space when fields are ordered carelessly.

# Concurrency

Threads share memory and that is the whole problem.
```

- [x] **Step 2: Write the failing test**

`pipeline/tests/test_parse_markdown.py`:

```python
from pathlib import Path

from kb.parsing.markdown import parse_markdown

FIXTURE = Path(__file__).parent / "fixtures" / "sample.md"


def test_parses_all_headings_as_sections():
    doc = parse_markdown(FIXTURE)

    titles = [s.title for s in doc.sections]
    assert titles == [
        "Performance Fundamentals",
        "CPU Cache",
        "Memory Layout",
        "Concurrency",
    ]


def test_sections_record_heading_depth():
    doc = parse_markdown(FIXTURE)

    depths = {s.title: s.depth for s in doc.sections}
    assert depths["Performance Fundamentals"] == 0
    assert depths["CPU Cache"] == 1
    assert depths["Concurrency"] == 0


def test_subsections_point_at_their_parent():
    doc = parse_markdown(FIXTURE)

    by_title = {s.title: s for s in doc.sections}
    parent_ordinal = by_title["CPU Cache"].parent_ordinal
    assert parent_ordinal == by_title["Performance Fundamentals"].ordinal
    assert by_title["Performance Fundamentals"].parent_ordinal is None


def test_sections_are_canonical_and_cover_the_document():
    doc = parse_markdown(FIXTURE)

    assert all(s.origin == "canonical" for s in doc.sections)
    assert doc.sections[0].char_start == 0
    assert doc.sections[-1].char_end == len(doc.text)
    for earlier, later in zip(doc.sections, doc.sections[1:]):
        assert earlier.char_end == later.char_start


def test_siblings_share_a_parent_rather_than_nesting():
    """Without this, flipping the stack's `>=` to `>` leaves every other test green."""
    doc = parse_markdown(FIXTURE)
    by_title = {s.title: s for s in doc.sections}

    # Memory Layout is a sibling of CPU Cache, not nested beneath it.
    assert (
        by_title["Memory Layout"].parent_ordinal
        == by_title["Performance Fundamentals"].ordinal
    )
    # Concurrency is a new top-level heading: the stack must fully unwind.
    assert by_title["Concurrency"].parent_ordinal is None


def test_content_before_the_first_heading_becomes_a_synthetic_section(tmp_path):
    """Otherwise that text is in doc.text but in no section, and segment() drops it."""
    path = tmp_path / "preamble.md"
    path.write_text("Intro paragraph with no heading.\n\n# First Heading\n\nBody.\n")

    doc = parse_markdown(path)

    assert doc.sections[0].origin == "synthetic"
    assert doc.sections[0].char_start == 0
    assert doc.sections[1].title == "First Heading"
    assert doc.sections[0].char_end == doc.sections[1].char_start
    assert doc.sections[-1].char_end == len(doc.text)


def test_hash_comments_inside_code_fences_are_not_headings(tmp_path):
    path = tmp_path / "code.md"
    path.write_text(
        "# Real Heading\n\n"
        "```python\n"
        "# not a heading\n"
        "x = 1\n"
        "```\n\n"
        "More prose.\n"
    )

    doc = parse_markdown(path)

    assert [s.title for s in doc.sections] == ["Real Heading"]
    assert doc.sections[-1].char_end == len(doc.text)


def test_document_metadata():
    doc = parse_markdown(FIXTURE)

    assert doc.kind == "markdown"
    assert doc.title == "Performance Fundamentals"
    assert len(doc.content_hash) == 64
    assert doc.page_breaks == []
    assert "cache lines are sixty-four bytes" in doc.text.lower()
```

- [x] **Step 3: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_parse_markdown.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.parsing.markdown'`

- [x] **Step 4: Write the parser contract**

`pipeline/src/kb/parsing/base.py`:

```python
"""The contract every parser satisfies. Parsers know nothing about the database."""

from typing import Literal

from pydantic import BaseModel, Field

SourceKind = Literal["epub", "pdf", "markdown", "html"]
SectionOrigin = Literal["canonical", "synthetic"]


class ParseError(Exception):
    """Raised when a source cannot be parsed into usable text."""


class ParsedSection(BaseModel):
    title: str
    depth: int
    ordinal: int
    char_start: int
    char_end: int
    origin: SectionOrigin = "canonical"
    parent_ordinal: int | None = None


class ParsedDocument(BaseModel):
    kind: SourceKind
    source_uri: str
    content_hash: str
    title: str | None = None
    authors: list[str] = Field(default_factory=list)
    text: str
    sections: list[ParsedSection] = Field(default_factory=list)
    page_breaks: list[int] = Field(default_factory=list)
```

- [x] **Step 5: Write the Markdown parser**

`pipeline/src/kb/parsing/markdown.py`:

```python
"""Markdown parser. Sections come from ATX heading hierarchy."""

import re
from pathlib import Path

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError

_HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*$", re.MULTILINE)
_FENCE = re.compile(r"^(```|~~~)[^\n]*\n.*?^\1[^\n]*$", re.MULTILINE | re.DOTALL)


def _mask_code_fences(text: str) -> str:
    """Blank out fenced code blocks while preserving every character offset.

    A `# comment` at the start of a line inside a code fence is not a heading,
    and this corpus is programming books, so that input is likely rather than
    exotic. Replacing fence bodies with same-length filler keeps match offsets
    valid against the original text.
    """

    def blank(match: re.Match[str]) -> str:
        return "".join("\n" if char == "\n" else " " for char in match.group(0))

    return _FENCE.sub(blank, text)


def parse_markdown(path: Path) -> ParsedDocument:
    raw = path.read_bytes()
    text = raw.decode("utf-8")

    matches = list(_HEADING.finditer(_mask_code_fences(text)))
    if not matches:
        raise ParseError(f"{path}: no headings found; cannot derive sections")

    sections: list[ParsedSection] = []
    # Stack of (depth, ordinal) for resolving parents.
    open_parents: list[tuple[int, int]] = []

    # Content before the first heading belongs to no heading, but the contract
    # requires sections to cover the whole document. Without this, that text is
    # in `doc.text` yet in no section, so segment() silently drops it.
    if matches[0].start() > 0:
        sections.append(
            ParsedSection(
                title="Preamble",
                depth=0,
                ordinal=0,
                char_start=0,
                char_end=matches[0].start(),
                origin="synthetic",
                parent_ordinal=None,
            )
        )

    for index, match in enumerate(matches):
        depth = len(match.group(1)) - 1
        start = match.start()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)

        while open_parents and open_parents[-1][0] >= depth:
            open_parents.pop()
        parent_ordinal = open_parents[-1][1] if open_parents else None

        ordinal = len(sections)
        open_parents.append((depth, ordinal))

        sections.append(
            ParsedSection(
                title=match.group(2),
                depth=depth,
                ordinal=ordinal,
                char_start=start,
                char_end=end,
                origin="canonical",
                parent_ordinal=parent_ordinal,
            )
        )

    return ParsedDocument(
        kind="markdown",
        source_uri=str(path),
        content_hash=hash_bytes(raw),
        title=matches[0].group(2),
        text=text,
        sections=sections,
    )
```

- [x] **Step 6: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_parse_markdown.py -v
```

Expected: 5 passed

- [x] **Step 7: Commit**

```bash
git add pipeline/src/kb/parsing pipeline/tests/test_parse_markdown.py pipeline/tests/fixtures/sample.md
git commit -m "feat(pipeline): parser contract and Markdown parser"
```

---

### Task 6: EPUB parser

**Files:**
- Create: `pipeline/tests/fixtures/make_epub.py`, `pipeline/src/kb/parsing/epub.py`
- Test: `pipeline/tests/test_parse_epub.py`

**Interfaces:**
- Consumes: `ParsedDocument`, `ParsedSection`, `ParseError`, `hash_bytes`
- Produces: `parse_epub(path: Path) -> ParsedDocument` with `kind="epub"` and `page_breaks == []` (EPUBs have no pages).

The fixture is generated rather than downloaded so tests are hermetic and need no network.

- [x] **Step 1: Write the fixture generator**

`pipeline/tests/fixtures/make_epub.py`:

```python
"""Build a minimal, valid EPUB 2 with a three-chapter NCX table of contents."""

import zipfile
from pathlib import Path

CHAPTERS = [
    ("Introduction", "Why performance matters before anything else."),
    ("CPU Cache", "Cache lines are sixty-four bytes on most modern hardware."),
    ("Concurrency", "Threads share memory and that is the whole problem."),
]

_CONTAINER = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"""


def _chapter_xhtml(title: str, body: str) -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml"><head>'
        f"<title>{title}</title></head>"
        f"<body><h1>{title}</h1><p>{body}</p></body></html>"
    )


def _content_opf() -> str:
    items = "\n".join(
        f'    <item id="ch{i}" href="ch{i}.xhtml" media-type="application/xhtml+xml"/>'
        for i in range(len(CHAPTERS))
    )
    spine = "\n".join(f'    <itemref idref="ch{i}"/>' for i in range(len(CHAPTERS)))
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Test Book</dc:title>
    <dc:creator>Test Author</dc:creator>
    <dc:identifier id="bookid">urn:uuid:kb-test-0001</dc:identifier>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
{items}
  </manifest>
  <spine toc="ncx">
{spine}
  </spine>
</package>
"""


def _toc_ncx() -> str:
    points = "\n".join(
        f'    <navPoint id="np{i}" playOrder="{i + 1}">'
        f"<navLabel><text>{title}</text></navLabel>"
        f'<content src="ch{i}.xhtml"/></navPoint>'
        for i, (title, _) in enumerate(CHAPTERS)
    )
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="urn:uuid:kb-test-0001"/></head>
  <docTitle><text>Test Book</text></docTitle>
  <navMap>
{points}
  </navMap>
</ncx>
"""


def write_epub(path: Path) -> Path:
    """Write a minimal EPUB to `path` and return it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w") as zf:
        # The mimetype entry must be first and stored uncompressed.
        zf.writestr(
            zipfile.ZipInfo("mimetype"),
            "application/epub+zip",
            compress_type=zipfile.ZIP_STORED,
        )
        zf.writestr("META-INF/container.xml", _CONTAINER)
        zf.writestr("OEBPS/content.opf", _content_opf())
        zf.writestr("OEBPS/toc.ncx", _toc_ncx())
        for i, (title, body) in enumerate(CHAPTERS):
            zf.writestr(f"OEBPS/ch{i}.xhtml", _chapter_xhtml(title, body))
    return path
```

- [x] **Step 2: Write the failing test**

`pipeline/tests/test_parse_epub.py`:

```python
import pytest

from kb.hashing import normalise_text
from kb.parsing.epub import parse_epub
from tests.fixtures.make_epub import CHAPTERS, write_epub


@pytest.fixture
def epub_path(tmp_path):
    return write_epub(tmp_path / "test.epub")


def test_reads_metadata(epub_path):
    doc = parse_epub(epub_path)

    assert doc.kind == "epub"
    assert doc.title == "Test Book"
    assert doc.authors == ["Test Author"]
    assert len(doc.content_hash) == 64


def test_sections_come_from_the_toc(epub_path):
    doc = parse_epub(epub_path)

    assert [s.title for s in doc.sections] == [t for t, _ in CHAPTERS]
    assert all(s.origin == "canonical" for s in doc.sections)


def test_no_text_is_lost(epub_path):
    doc = parse_epub(epub_path)
    normalised = normalise_text(doc.text)

    for _, body in CHAPTERS:
        assert normalise_text(body) in normalised


def test_sections_are_contiguous_and_cover_the_text(epub_path):
    doc = parse_epub(epub_path)

    assert doc.sections[0].char_start == 0
    assert doc.sections[-1].char_end == len(doc.text)
    for earlier, later in zip(doc.sections, doc.sections[1:]):
        assert earlier.char_end == later.char_start


def test_epubs_have_no_pages(epub_path):
    assert parse_epub(epub_path).page_breaks == []
```

- [x] **Step 3: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_parse_epub.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.parsing.epub'`

- [x] **Step 4: Write the EPUB parser**

`pipeline/src/kb/parsing/epub.py`:

```python
"""EPUB parser. Document order comes from the spine; titles from the NCX/nav TOC."""

from pathlib import Path

import ebooklib
from bs4 import BeautifulSoup
from ebooklib import epub

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError


def _toc_titles(book: epub.EpubBook) -> dict[str, str]:
    """Map href (without fragment) -> TOC title, flattening nested navPoints."""
    titles: dict[str, str] = {}

    def walk(entries) -> None:
        for entry in entries:
            if isinstance(entry, (list, tuple)):
                walk(entry)
            elif isinstance(entry, epub.Link):
                titles[entry.href.split("#")[0]] = entry.title
            elif isinstance(entry, epub.Section):
                if entry.href:
                    titles[entry.href.split("#")[0]] = entry.title

    walk(book.toc)
    return titles


def _document_text(item) -> str:
    soup = BeautifulSoup(item.get_content(), "lxml")
    for tag in soup(["script", "style"]):
        tag.decompose()
    return soup.get_text(separator=" ", strip=True)


def parse_epub(path: Path) -> ParsedDocument:
    raw = path.read_bytes()
    try:
        book = epub.read_epub(str(path))
    except Exception as exc:  # ebooklib raises a variety of types
        raise ParseError(f"{path}: could not read EPUB: {exc}") from exc

    toc_titles = _toc_titles(book)

    parts: list[str] = []
    sections: list[ParsedSection] = []
    cursor = 0

    for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT):
        body = _document_text(item)
        if not body.strip():
            continue

        block = body + "\n\n"
        start = cursor
        cursor += len(block)
        parts.append(block)

        sections.append(
            ParsedSection(
                title=toc_titles.get(item.get_name(), item.get_name()),
                depth=0,
                ordinal=len(sections),
                char_start=start,
                char_end=cursor,
                origin="canonical" if item.get_name() in toc_titles else "synthetic",
            )
        )

    if not sections:
        raise ParseError(f"{path}: EPUB contained no readable text")

    text = "".join(parts)
    sections[-1].char_end = len(text)

    metadata_title = book.get_metadata("DC", "title")
    metadata_authors = book.get_metadata("DC", "creator")

    return ParsedDocument(
        kind="epub",
        source_uri=str(path),
        content_hash=hash_bytes(raw),
        title=metadata_title[0][0] if metadata_title else None,
        authors=[a[0] for a in metadata_authors],
        text=text,
        sections=sections,
    )
```

- [x] **Step 5: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_parse_epub.py -v
```

Expected: 5 passed

- [x] **Step 6: Commit**

```bash
git add pipeline/src/kb/parsing/epub.py pipeline/tests/test_parse_epub.py pipeline/tests/fixtures/make_epub.py
git commit -m "feat(pipeline): EPUB parser with TOC-derived sections"
```

---

### Task 7: PDF parser with scanned-source rejection

**Files:**
- Create: `pipeline/tests/fixtures/make_pdf.py`, `pipeline/src/kb/parsing/pdf.py`, `pipeline/src/kb/parsing/dispatch.py`
- Test: `pipeline/tests/test_parse_pdf.py`

**Interfaces:**
- Consumes: `ParsedDocument`, `ParsedSection`, `ParseError`, `hash_bytes`, `get_settings`
- Produces:
  - `parse_pdf(path: Path) -> ParsedDocument` with `page_breaks` populated (character offset of each page start after the first)
  - `kb.parsing.dispatch.parse(path: Path) -> ParsedDocument` selecting a parser by suffix, raising `ParseError` for unknown types

A PDF averaging fewer than `settings.min_chars_per_page` extractable characters per page is rejected as scanned. OCR is out of scope (spec §8).

- [x] **Step 1: Write the fixture generator**

`pipeline/tests/fixtures/make_pdf.py`:

```python
"""Build small PDFs for parser tests using reportlab."""

from pathlib import Path

from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen import canvas

PAGES = [
    "Performance matters before anything else in systems programming.",
    "Cache lines are sixty-four bytes on most modern hardware.",
]


def write_text_pdf(path: Path) -> Path:
    """A two-page PDF with real extractable text."""
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=LETTER)
    for line in PAGES:
        pdf.drawString(72, 720, line)
        pdf.showPage()
    pdf.save()
    return path


def write_scanned_pdf(path: Path) -> Path:
    """A two-page PDF with almost no extractable text, mimicking a scan."""
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=LETTER)
    for number in ("1", "2"):
        pdf.drawString(300, 40, number)  # page number only
        pdf.showPage()
    pdf.save()
    return path


OUTLINE_CHAPTERS = ["Introduction", "CPU Cache", "Concurrency"]


def write_outlined_pdf(path: Path) -> Path:
    """A three-page PDF with a real outline — one bookmark per page.

    This is the shape a real book takes, and it is the only fixture that
    exercises the canonical-section path in parse_pdf.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=LETTER)
    for index, title in enumerate(OUTLINE_CHAPTERS):
        key = f"ch{index}"
        pdf.bookmarkPage(key)
        pdf.addOutlineEntry(title, key, level=0)
        # Enough body text to clear DEFAULT_MIN_CHARS_PER_PAGE. A single short
        # line per page yields ~37 chars, which the scanned-PDF heuristic
        # correctly rejects — the fixture must look like a real book, not a scan.
        pdf.drawString(72, 720, f"{title}. Body text for chapter {index}.")
        pdf.drawString(72, 700, "Cache lines are sixty-four bytes on most hardware.")
        pdf.drawString(72, 680, "Struct padding wastes space when fields are ordered badly.")
        pdf.showPage()
    pdf.save()
    return path
```

- [x] **Step 2: Write the failing test**

`pipeline/tests/test_parse_pdf.py`:

```python
import pytest

from kb.hashing import normalise_text
from kb.parsing.base import ParseError
from kb.parsing.dispatch import parse
from kb.parsing.pdf import parse_pdf
from tests.fixtures.make_pdf import (
    OUTLINE_CHAPTERS,
    PAGES,
    write_outlined_pdf,
    write_scanned_pdf,
    write_text_pdf,
)


@pytest.fixture
def text_pdf(tmp_path):
    return write_text_pdf(tmp_path / "text.pdf")


def test_extracts_text_from_every_page(text_pdf):
    doc = parse_pdf(text_pdf)
    normalised = normalise_text(doc.text)

    for line in PAGES:
        assert normalise_text(line) in normalised


def test_records_page_breaks(text_pdf):
    doc = parse_pdf(text_pdf)

    assert doc.kind == "pdf"
    assert len(doc.page_breaks) == 1  # one break between two pages
    assert 0 < doc.page_breaks[0] < len(doc.text)


def test_pdf_without_outline_gets_one_synthetic_section(text_pdf):
    doc = parse_pdf(text_pdf)

    assert len(doc.sections) == 1
    assert doc.sections[0].origin == "synthetic"
    assert doc.sections[0].char_end == len(doc.text)


def test_scanned_pdf_is_rejected_loudly(tmp_path):
    scanned = write_scanned_pdf(tmp_path / "scanned.pdf")

    with pytest.raises(ParseError, match="extractable text"):
        parse_pdf(scanned)


def test_outlined_pdf_gets_canonical_sections(tmp_path):
    """The path a real book takes. Without this the canonical branch is untested."""
    outlined = write_outlined_pdf(tmp_path / "outlined.pdf")

    doc = parse_pdf(outlined)

    assert [s.title for s in doc.sections] == OUTLINE_CHAPTERS
    assert all(s.origin == "canonical" for s in doc.sections)


def test_outlined_pdf_sections_are_contiguous(tmp_path):
    """Verifies the contiguity constraint on the branch that can actually break it."""
    outlined = write_outlined_pdf(tmp_path / "outlined.pdf")

    doc = parse_pdf(outlined)

    assert doc.sections[0].char_start == 0
    assert doc.sections[-1].char_end == len(doc.text)
    for earlier, later in zip(doc.sections, doc.sections[1:]):
        assert earlier.char_end == later.char_start


def test_parsing_needs_no_database_configuration(tmp_path, monkeypatch):
    """parse_pdf touches no database, so it must not require KB_DATABASE_URL."""
    monkeypatch.delenv("KB_DATABASE_URL", raising=False)
    text = write_text_pdf(tmp_path / "text.pdf")

    assert parse_pdf(text).kind == "pdf"


def test_dispatch_selects_parser_by_suffix(text_pdf):
    assert parse(text_pdf).kind == "pdf"


def test_dispatch_rejects_unknown_types(tmp_path):
    unknown = tmp_path / "notes.rtf"
    unknown.write_text("x")

    with pytest.raises(ParseError, match="unsupported"):
        parse(unknown)
```

- [x] **Step 3: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_parse_pdf.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.parsing.pdf'`

- [x] **Step 4: Write the PDF parser**

`pipeline/src/kb/parsing/pdf.py`:

```python
"""PDF parser. Text and page offsets from pypdf; sections from the outline if present."""

from pathlib import Path

from pypdf import PdfReader

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError

# A PDF averaging fewer than this many extractable characters per page is treated
# as scanned. Deliberately a plain default rather than a Settings lookup: parsing
# touches no database, so it must not require KB_DATABASE_URL to be configured.
DEFAULT_MIN_CHARS_PER_PAGE = 50


def _outline_titles(reader: PdfReader) -> list[tuple[str, int]]:
    """Return (title, page_index) for each top-level outline entry, in order."""
    entries: list[tuple[str, int]] = []
    try:
        outline = reader.outline
    except Exception:
        return entries

    def walk(items) -> None:
        for item in items:
            if isinstance(item, list):
                walk(item)
                continue
            try:
                page_index = reader.get_destination_page_number(item)
            except Exception:
                continue
            title = getattr(item, "title", None)
            if title:
                entries.append((str(title), page_index))

    walk(outline)
    entries.sort(key=lambda e: e[1])
    return entries


def parse_pdf(
    path: Path, min_chars_per_page: int = DEFAULT_MIN_CHARS_PER_PAGE
) -> ParsedDocument:
    raw = path.read_bytes()
    try:
        reader = PdfReader(str(path))
    except Exception as exc:
        raise ParseError(f"{path}: could not read PDF: {exc}") from exc

    page_texts = [(page.extract_text() or "") for page in reader.pages]
    if not page_texts:
        raise ParseError(f"{path}: PDF has no pages")

    total_chars = sum(len(t.strip()) for t in page_texts)
    threshold = min_chars_per_page * len(page_texts)
    if total_chars < threshold:
        raise ParseError(
            f"{path}: only {total_chars} characters of extractable text across "
            f"{len(page_texts)} pages — likely a scanned PDF. OCR is out of scope."
        )

    parts: list[str] = []
    page_starts: list[int] = []
    cursor = 0
    for page_text in page_texts:
        page_starts.append(cursor)
        block = page_text + "\n\n"
        parts.append(block)
        cursor += len(block)

    text = "".join(parts)

    outline = _outline_titles(reader)
    sections: list[ParsedSection] = []
    if outline:
        for ordinal, (title, page_index) in enumerate(outline):
            start = page_starts[min(page_index, len(page_starts) - 1)]
            end = (
                page_starts[min(outline[ordinal + 1][1], len(page_starts) - 1)]
                if ordinal + 1 < len(outline)
                else len(text)
            )
            sections.append(
                ParsedSection(
                    title=title,
                    depth=0,
                    ordinal=ordinal,
                    char_start=start,
                    char_end=end,
                    origin="canonical",
                )
            )
        sections[0].char_start = 0
        sections[-1].char_end = len(text)
    else:
        sections.append(
            ParsedSection(
                title=path.stem,
                depth=0,
                ordinal=0,
                char_start=0,
                char_end=len(text),
                origin="synthetic",
            )
        )

    metadata = reader.metadata or {}
    author = metadata.get("/Author")

    return ParsedDocument(
        kind="pdf",
        source_uri=str(path),
        content_hash=hash_bytes(raw),
        title=metadata.get("/Title") or path.stem,
        authors=[str(author)] if author else [],
        text=text,
        sections=sections,
        page_breaks=page_starts[1:],
    )
```

- [x] **Step 5: Write the dispatcher**

`pipeline/src/kb/parsing/dispatch.py`:

```python
"""Choose a parser by file extension."""

from pathlib import Path

from kb.parsing.base import ParsedDocument, ParseError
from kb.parsing.epub import parse_epub
from kb.parsing.markdown import parse_markdown
from kb.parsing.pdf import parse_pdf

_PARSERS = {
    ".epub": parse_epub,
    ".pdf": parse_pdf,
    ".md": parse_markdown,
    ".markdown": parse_markdown,
}


def parse(path: Path) -> ParsedDocument:
    parser = _PARSERS.get(path.suffix.lower())
    if parser is None:
        raise ParseError(
            f"{path}: unsupported source type '{path.suffix}'. "
            f"Supported: {', '.join(sorted(_PARSERS))}"
        )
    return parser(path)
```

- [x] **Step 6: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_parse_pdf.py -v
```

Expected: 6 passed

- [x] **Step 7: Commit**

```bash
git add pipeline/src/kb/parsing/pdf.py pipeline/src/kb/parsing/dispatch.py pipeline/tests/test_parse_pdf.py pipeline/tests/fixtures/make_pdf.py
git commit -m "feat(pipeline): PDF parser, scanned-source rejection, and dispatcher"
```

---

### Task 8: Segmentation

**Files:**
- Create: `pipeline/src/kb/segment.py`
- Test: `pipeline/tests/test_segment.py`

**Interfaces:**
- Consumes: `ParsedDocument`, `ParsedSection`, `normalise_text`, `hash_text`, `get_settings`
- Produces:
  - `ChunkDraft` — Pydantic model: `ordinal: int`, `section_ordinal: int | None`, `text: str`, `content_hash: str`, `token_count: int`, `char_start: int`, `char_end: int`, `page_start: int | None`, `page_end: int | None`, `strategy: Literal["canonical_section","semantic_split","fixed_window"]`
  - `estimate_tokens(text: str) -> int` — words × 1.3, rounded up. A deliberate approximation; the real count comes from the API's usage response.
  - `segment(doc: ParsedDocument) -> list[ChunkDraft]`

Sections shorter than the target become one `canonical_section` chunk. Longer sections are split on paragraph boundaries into `fixed_window` chunks. Documents whose only section is synthetic produce `fixed_window` chunks throughout.

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_segment.py`:

```python
import pytest

from kb.hashing import normalise_text
from kb.parsing.base import ParsedDocument, ParsedSection
from kb.segment import (
    DEFAULT_TARGET_CHUNK_TOKENS,
    ChunkDraft,
    estimate_tokens,
    segment,
)


def make_doc(sections_text: list[str], titles: list[str]) -> ParsedDocument:
    text = ""
    sections = []
    for ordinal, (body, title) in enumerate(zip(sections_text, titles)):
        start = len(text)
        text += body
        sections.append(
            ParsedSection(
                title=title,
                depth=0,
                ordinal=ordinal,
                char_start=start,
                char_end=len(text),
                origin="canonical",
            )
        )
    return ParsedDocument(
        kind="markdown",
        source_uri="test.md",
        content_hash="0" * 64,
        text=text,
        sections=sections,
    )


def test_estimate_tokens_scales_with_word_count():
    assert estimate_tokens("one two three four") == 6  # ceil(4 * 1.3)
    assert estimate_tokens("") == 0


def test_short_section_becomes_one_canonical_chunk():
    doc = make_doc(["A short section about caches.\n\n"], ["Cache"])

    chunks = segment(doc)

    assert len(chunks) == 1
    assert chunks[0].strategy == "canonical_section"
    assert chunks[0].section_ordinal == 0
    assert chunks[0].ordinal == 0


def test_long_section_is_split_into_fixed_windows():
    paragraph = ("word " * 400).strip() + "\n\n"
    doc = make_doc([paragraph * 4], ["Long"])

    chunks = segment(doc)

    assert len(chunks) > 1
    assert all(c.strategy == "fixed_window" for c in chunks)
    assert all(c.section_ordinal == 0 for c in chunks)


def test_chunks_respect_the_target_size():
    """Assert against the target itself, not a multiple of it.

    Each paragraph here is ~520 tokens against an 800 target, so every chunk
    should come in under the target. A `<= target * 2` bound would still pass
    if the buffer flushed a paragraph late (~1040 tokens), which is exactly the
    bug class this test is named for. A chunk may only exceed the target when a
    single paragraph does, since paragraphs are never split internally.
    """
    paragraph = ("word " * 400).strip() + "\n\n"
    doc = make_doc([paragraph * 4], ["Long"])

    for chunk in segment(doc):
        assert chunk.token_count <= DEFAULT_TARGET_CHUNK_TOKENS


def test_segmenting_needs_no_database_configuration(monkeypatch):
    """segment() touches no database, so it must not require KB_DATABASE_URL."""
    monkeypatch.delenv("KB_DATABASE_URL", raising=False)
    doc = make_doc(["A short section about caches.\n\n"], ["Cache"])

    assert len(segment(doc)) == 1


def test_ordinals_are_contiguous_from_zero():
    doc = make_doc(["First part.\n\n", "Second part.\n\n"], ["One", "Two"])

    chunks = segment(doc)

    assert [c.ordinal for c in chunks] == list(range(len(chunks)))


def test_no_text_is_lost():
    """The invariant that protects everything downstream."""
    paragraph = ("word " * 300).strip() + "\n\n"
    doc = make_doc([paragraph * 3, "A shorter closing section.\n\n"], ["Long", "Short"])

    rejoined = normalise_text(" ".join(c.text for c in segment(doc)))

    assert rejoined == normalise_text(doc.text)


def test_content_hash_is_set_and_stable():
    doc = make_doc(["Identical body text.\n\n"], ["S"])

    first = segment(doc)
    second = segment(doc)

    assert first[0].content_hash == second[0].content_hash
    assert len(first[0].content_hash) == 64


def test_page_numbers_are_none_without_page_breaks():
    doc = make_doc(["No pages here.\n\n"], ["S"])

    assert segment(doc)[0].page_start is None


def test_page_numbers_are_derived_when_page_breaks_exist():
    doc = make_doc(["Page one body.\n\n", "Page two body.\n\n"], ["One", "Two"])
    doc.page_breaks = [doc.sections[1].char_start]

    chunks = segment(doc)

    assert chunks[0].page_start == 1
    assert chunks[-1].page_start == 2
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_segment.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.segment'`

- [x] **Step 3: Write the segmenter**

`pipeline/src/kb/segment.py`:

```python
"""Turn a parsed document into content-addressed chunks.

Canonical sections that fit the target become one chunk each. Anything longer is
split on paragraph boundaries. Semantic splitting arrives in Plan 2 with embeddings.
"""

import math
import re
from bisect import bisect_right
from typing import Literal

from pydantic import BaseModel

from kb.hashing import hash_text, normalise_text
from kb.parsing.base import ParsedDocument

ChunkStrategy = Literal["canonical_section", "semantic_split", "fixed_window"]

# Deliberately a plain default rather than a Settings lookup: segmentation touches
# no database, so it must not require KB_DATABASE_URL to be configured. Same
# reasoning as DEFAULT_MIN_CHARS_PER_PAGE in parsing/pdf.py.
DEFAULT_TARGET_CHUNK_TOKENS = 800

_PARAGRAPH = re.compile(r"\n\s*\n")


class ChunkDraft(BaseModel):
    ordinal: int
    section_ordinal: int | None
    text: str
    content_hash: str
    token_count: int
    char_start: int
    char_end: int
    page_start: int | None = None
    page_end: int | None = None
    strategy: ChunkStrategy


def estimate_tokens(text: str) -> int:
    """Approximate token count. Real counts come from the API's usage response."""
    words = len(normalise_text(text).split())
    return math.ceil(words * 1.3)


def _page_for_offset(page_breaks: list[int], offset: int) -> int | None:
    """1-based page number for a character offset, or None if the source has no pages."""
    if not page_breaks:
        return None
    return bisect_right(page_breaks, offset) + 1


def _split_long_section(text: str, base_offset: int, target: int) -> list[tuple[str, int, int]]:
    """Split on paragraph boundaries into windows near the target token count."""
    pieces: list[tuple[str, int, int]] = []
    cursor = 0
    buffer_start = 0
    buffer: list[str] = []

    for part in _PARAGRAPH.split(text):
        if not part.strip():
            cursor += len(part)
            continue

        start = text.index(part, cursor)
        cursor = start + len(part)

        candidate = buffer + [part]
        if buffer and estimate_tokens(" ".join(candidate)) > target:
            body = text[buffer_start:start]
            pieces.append((body, base_offset + buffer_start, base_offset + start))
            buffer = [part]
            buffer_start = start
        else:
            if not buffer:
                buffer_start = start
            buffer = candidate

    if buffer:
        pieces.append((text[buffer_start:], base_offset + buffer_start, base_offset + len(text)))

    return pieces


def segment(
    doc: ParsedDocument, target_chunk_tokens: int = DEFAULT_TARGET_CHUNK_TOKENS
) -> list[ChunkDraft]:
    target = target_chunk_tokens
    drafts: list[ChunkDraft] = []

    for section in doc.sections:
        body = doc.text[section.char_start : section.char_end]
        if not body.strip():
            continue

        if estimate_tokens(body) <= target:
            windows = [(body, section.char_start, section.char_end)]
            strategy: ChunkStrategy = (
                "canonical_section" if section.origin == "canonical" else "fixed_window"
            )
        else:
            windows = _split_long_section(body, section.char_start, target)
            strategy = "fixed_window"

        for text, char_start, char_end in windows:
            if not text.strip():
                continue
            drafts.append(
                ChunkDraft(
                    ordinal=len(drafts),
                    section_ordinal=section.ordinal,
                    text=text,
                    content_hash=hash_text(text),
                    token_count=estimate_tokens(text),
                    char_start=char_start,
                    char_end=char_end,
                    page_start=_page_for_offset(doc.page_breaks, char_start),
                    page_end=_page_for_offset(doc.page_breaks, max(char_end - 1, char_start)),
                    strategy=strategy,
                )
            )

    return drafts
```

- [x] **Step 4: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_segment.py -v
```

Expected: 9 passed

- [x] **Step 5: Commit**

```bash
git add pipeline/src/kb/segment.py pipeline/tests/test_segment.py
git commit -m "feat(pipeline): segmentation with the no-text-loss invariant"
```

---

### Task 9: Chunk traits

**Files:**
- Create: `pipeline/src/kb/traits.py`
- Test: `pipeline/tests/test_traits.py`

**Interfaces:**
- Consumes: `normalise_text`
- Produces: `ChunkTraits` — Pydantic model with `reading_level: float`, `math_density: float`, `code_density: float`, `has_diagrams: bool`, `language: str | None` — and `compute_traits(text: str) -> ChunkTraits`.

Densities are in `[0.0, 1.0]`. `exposition` is **not** computed here — it arrives as an extra field on the extraction call in Plan 2 (spec §6).

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_traits.py`:

```python
import pytest

from kb.traits import compute_traits

PROSE = (
    "The cat sat on the mat. The dog ran to the park. "
    "Birds sing in the trees each morning."
)
CODE = """
```python
def add(a, b):
    return a + b
```
Use the function above.
"""
MATH = "Let f(x) = x^2 + 3x - 5, so that df/dx = 2x + 3 and \\sum_{i=1}^{n} i is known."


def test_reading_level_is_lower_for_simple_prose():
    simple = compute_traits("The cat sat. The dog ran. Birds sing.")
    complex_ = compute_traits(
        "Notwithstanding the aforementioned architectural considerations, "
        "the implementation necessitates comprehensive instrumentation."
    )

    assert simple.reading_level < complex_.reading_level


def test_code_density_is_higher_for_code_blocks():
    assert compute_traits(CODE).code_density > compute_traits(PROSE).code_density


def test_math_density_is_higher_for_formulae():
    assert compute_traits(MATH).math_density > compute_traits(PROSE).math_density


@pytest.mark.parametrize(
    "prose",
    [
        "The meeting on 2024-01-15 covered well-known topics.",
        "1. Introduction\n2. Methods\n3. Results\n4. Discussion",
        "A well-designed, state-of-the-art system built in 2019.",
    ],
)
def test_ordinary_prose_is_not_mathematical(prose):
    """Dates, numbered lists and hyphenation must not read as maths.

    The original regex scored the first of these at 0.857 — above a real formula —
    which would have mis-routed learners in Plan 2.
    """
    assert compute_traits(prose).math_density < compute_traits(MATH).math_density
    assert compute_traits(prose).math_density < 0.1


def test_code_density_distinguishes_light_from_heavy():
    """A graduated measure, not a has-code-or-not boolean.

    Summing the fenced ratio with token counts double-counted tokens inside the
    fence and saturated at 1.0 for any input containing code at all.
    """
    light = compute_traits("Call the `add()` helper when you need a sum.")
    heavy = compute_traits(CODE)

    assert 0.0 < light.code_density < heavy.code_density
    assert heavy.code_density <= 1.0


def test_reading_level_is_computed_without_textstat():
    """Sanity-check the hand-rolled formula against a known-simple sentence."""
    from kb.traits import flesch_kincaid_grade

    assert flesch_kincaid_grade("The cat sat on the mat.") < 5.0
    assert flesch_kincaid_grade("") == 0.0


def test_densities_are_bounded():
    for text in (PROSE, CODE, MATH):
        traits = compute_traits(text)
        assert 0.0 <= traits.code_density <= 1.0
        assert 0.0 <= traits.math_density <= 1.0


def test_detects_figure_references():
    assert compute_traits("As shown in Figure 3, throughput drops.").has_diagrams is True
    assert compute_traits(PROSE).has_diagrams is False


def test_detects_language():
    assert compute_traits(PROSE).language == "en"


def test_empty_text_is_handled():
    traits = compute_traits("   ")

    assert traits.code_density == 0.0
    assert traits.math_density == 0.0
    assert traits.language is None
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_traits.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.traits'`

- [x] **Step 3: Write the traits module**

`pipeline/src/kb/traits.py`:

```python
"""Intrinsic chunk traits. These describe content and know nothing about learners.

`exposition` is deliberately absent — it is produced by the extraction call in
Plan 2, where it costs one extra field on a request already being made.
"""

import re

import py3langid
from pydantic import BaseModel

from kb.hashing import normalise_text

_CODE_FENCE = re.compile(r"```.*?```", re.DOTALL)
_INLINE_CODE = re.compile(r"`[^`]+`")
_CODE_TOKEN = re.compile(r"[{}();=<>\[\]]|\b(def|class|function|return|import|const|var)\b")

# Narrow deliberately. A bare `[=+\-*/^_]` plus `\b\d+\.?\d*\b` scored the sentence
# "The meeting on 2024-01-15 covered well-known topics." at 0.857 — higher than a
# real formula — because dates, hyphenated words and numbered lists all matched.
# Operators only count when flanked by whitespace or digits, and `-` is excluded
# entirely since hyphenation is far more common than subtraction in prose.
_MATH_TOKEN = re.compile(
    r"\\[a-zA-Z]+"                          # LaTeX commands
    r"|[∑∫√≤≥≠∈∀∃±×÷πΔθλμσ]"                # mathematical unicode
    r"|(?<=[\s\d])[=+*/^](?=[\s\d])"        # operators flanked by space or digit
    r"|\b\d+\s*[=+*/^]\s*\d+\b"             # inline arithmetic
)

_FIGURE = re.compile(r"\b(figure|fig\.|diagram|chart|table|illustration)\s*\d*", re.IGNORECASE)

_SENTENCE_END = re.compile(r"[.!?]+")
_VOWEL_GROUP = re.compile(r"[aeiouy]+")
_WORD = re.compile(r"[A-Za-z][A-Za-z'-]*")


def _syllables(word: str) -> int:
    """Heuristic syllable count: vowel groups, less a silent trailing 'e'."""
    word = word.lower()
    groups = len(_VOWEL_GROUP.findall(word))
    if word.endswith("e") and groups > 1 and not word.endswith(("le", "ee", "ye")):
        groups -= 1
    return max(groups, 1)


def flesch_kincaid_grade(text: str) -> float:
    """US grade level: 0.39 x (words/sentences) + 11.8 x (syllables/word) - 15.59.

    Computed directly rather than via textstat, which pulls in nltk. nltk 3.10's
    CWE-427 import guard refuses to load whenever the virtualenv sits inside the
    project directory — uv's default layout — which broke every non-pytest entry
    point. One formula did not justify that dependency.
    """
    words = _WORD.findall(text)
    if not words:
        return 0.0

    sentences = max(len(_SENTENCE_END.findall(text)), 1)
    syllables = sum(_syllables(word) for word in words)

    return round(
        0.39 * (len(words) / sentences) + 11.8 * (syllables / len(words)) - 15.59, 2
    )


class ChunkTraits(BaseModel):
    reading_level: float
    math_density: float
    code_density: float
    has_diagrams: bool
    language: str | None


def _density(pattern: re.Pattern[str], text: str, word_count: int) -> float:
    if word_count == 0:
        return 0.0
    return min(len(pattern.findall(text)) / word_count, 1.0)


def compute_traits(text: str) -> ChunkTraits:
    normalised = normalise_text(text)
    words = normalised.split()
    word_count = len(words)

    if word_count == 0:
        return ChunkTraits(
            reading_level=0.0,
            math_density=0.0,
            code_density=0.0,
            has_diagrams=False,
            language=None,
        )

    # Measure fenced and unfenced code separately, then take the larger. Summing
    # them double-counted: the token regex re-matched tokens already inside the
    # fence, pushing the brief's own 4-line fixture to 1.095 before clamping and
    # turning a density into a has-code-or-not boolean.
    fenced_chars = sum(len(m.group(0)) for m in _CODE_FENCE.finditer(text))
    fenced_ratio = min(fenced_chars / max(len(text), 1), 1.0)

    outside = _CODE_FENCE.sub(" ", text)
    outside_words = len(normalise_text(outside).split())
    unfenced_ratio = min(
        _density(_INLINE_CODE, outside, outside_words)
        + _density(_CODE_TOKEN, outside, outside_words),
        1.0,
    )

    code_density = max(fenced_ratio, unfenced_ratio)

    try:
        language, _ = py3langid.classify(normalised)
    except Exception:
        language = None

    return ChunkTraits(
        reading_level=flesch_kincaid_grade(normalised),
        math_density=_density(_MATH_TOKEN, text, word_count),
        code_density=code_density,
        has_diagrams=bool(_FIGURE.search(text)),
        language=language,
    )
```

- [x] **Step 4: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_traits.py -v
```

Expected: 7 passed

- [x] **Step 5: Commit**

```bash
git add pipeline/src/kb/traits.py pipeline/tests/test_traits.py
git commit -m "feat(pipeline): deterministic chunk traits"
```

---

### Task 10: Persistence

**Files:**
- Create: `pipeline/src/kb/persist.py`
- Test: `pipeline/tests/test_persist.py`

**Interfaces:**
- Consumes: `ParsedDocument`, `ChunkDraft`, `ChunkTraits`, `psycopg.Connection`
- Produces:
  - `upsert_document(conn, doc: ParsedDocument, work_id: UUID | None = None) -> tuple[UUID, bool]` — returns `(document_id, was_created)`. Idempotent on `content_hash`.
  - `replace_sections(conn, document_id: UUID, doc: ParsedDocument) -> dict[int, UUID]` — maps section ordinal to row id.
  - `upsert_chunks(conn, document_id: UUID, drafts: list[ChunkDraft], section_ids: dict[int, UUID], traits: dict[int, ChunkTraits]) -> int` — returns rows written.

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_persist.py`:

```python
import pytest

from kb.parsing.base import ParsedDocument, ParsedSection
from kb.persist import replace_sections, upsert_chunks, upsert_document
from kb.segment import segment
from kb.traits import compute_traits

pytestmark = pytest.mark.db


@pytest.fixture
def doc():
    text = "Cache lines are sixty-four bytes.\n\nThreads share memory.\n\n"
    return ParsedDocument(
        kind="markdown",
        source_uri="persist.md",
        content_hash="p" * 64,
        title="Persist Test",
        text=text,
        sections=[
            ParsedSection(
                title="Cache", depth=0, ordinal=0,
                char_start=0, char_end=35, origin="canonical",
            ),
            ParsedSection(
                title="Threads", depth=0, ordinal=1,
                char_start=35, char_end=len(text), origin="canonical",
            ),
        ],
    )


def test_document_is_created_once(db_conn, doc):
    first_id, created_first = upsert_document(db_conn, doc)
    second_id, created_second = upsert_document(db_conn, doc)

    assert created_first is True
    assert created_second is False
    assert first_id == second_id


def test_sections_are_written_and_mapped(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)

    section_ids = replace_sections(db_conn, document_id, doc)

    assert set(section_ids) == {0, 1}
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from sections where document_id = %s", (document_id,))
        assert cur.fetchone()[0] == 2


def test_replacing_sections_is_idempotent(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)

    replace_sections(db_conn, document_id, doc)
    replace_sections(db_conn, document_id, doc)

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from sections where document_id = %s", (document_id,))
        assert cur.fetchone()[0] == 2


def test_chunks_are_written_with_traits(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)
    section_ids = replace_sections(db_conn, document_id, doc)
    drafts = segment(doc)
    traits = {d.ordinal: compute_traits(d.text) for d in drafts}

    written = upsert_chunks(db_conn, document_id, drafts, section_ids, traits)

    assert written == len(drafts)
    with db_conn.cursor() as cur:
        cur.execute(
            "select text, content_hash, language, section_id from chunks "
            "where document_id = %s order by ordinal",
            (document_id,),
        )
        rows = cur.fetchall()

    assert len(rows) == len(drafts)
    assert all(row[1] is not None for row in rows)
    assert all(row[3] is not None for row in rows)


def test_rerunning_chunks_does_not_duplicate(db_conn, doc):
    document_id, _ = upsert_document(db_conn, doc)
    section_ids = replace_sections(db_conn, document_id, doc)
    drafts = segment(doc)
    traits = {d.ordinal: compute_traits(d.text) for d in drafts}

    upsert_chunks(db_conn, document_id, drafts, section_ids, traits)
    upsert_chunks(db_conn, document_id, drafts, section_ids, traits)

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from chunks where document_id = %s", (document_id,))
        assert cur.fetchone()[0] == len(drafts)
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_persist.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.persist'`

- [x] **Step 3: Write the persistence module**

`pipeline/src/kb/persist.py`:

```python
"""The only module that writes content rows."""

from uuid import UUID

import psycopg

from kb.parsing.base import ParsedDocument
from kb.segment import ChunkDraft
from kb.traits import ChunkTraits


def upsert_document(
    conn: psycopg.Connection, doc: ParsedDocument, work_id: UUID | None = None
) -> tuple[UUID, bool]:
    """Insert the document, or return the existing row for this content hash."""
    with conn.cursor() as cur:
        cur.execute(
            "select id from documents where content_hash = %s", (doc.content_hash,)
        )
        row = cur.fetchone()
        if row is not None:
            return row[0], False

        cur.execute(
            "insert into documents (work_id, kind, source_uri, content_hash, parser_version) "
            "values (%s, %s, %s, %s, %s) returning id",
            (work_id, doc.kind, doc.source_uri, doc.content_hash, "1"),
        )
        return cur.fetchone()[0], True


def replace_sections(
    conn: psycopg.Connection, document_id: UUID, doc: ParsedDocument
) -> dict[int, UUID]:
    """Delete and rewrite this document's sections. Returns ordinal -> row id."""
    with conn.cursor() as cur:
        cur.execute("delete from sections where document_id = %s", (document_id,))

        ids: dict[int, UUID] = {}
        # Parents first, so parent_id can be resolved from an earlier ordinal.
        for section in sorted(doc.sections, key=lambda s: (s.depth, s.ordinal)):
            parent_id = (
                ids.get(section.parent_ordinal)
                if section.parent_ordinal is not None
                else None
            )
            cur.execute(
                "insert into sections (document_id, parent_id, ordinal, depth, title, origin) "
                "values (%s, %s, %s, %s, %s, %s) returning id",
                (
                    document_id,
                    parent_id,
                    section.ordinal,
                    section.depth,
                    section.title,
                    section.origin,
                ),
            )
            ids[section.ordinal] = cur.fetchone()[0]

    return ids


def upsert_chunks(
    conn: psycopg.Connection,
    document_id: UUID,
    drafts: list[ChunkDraft],
    section_ids: dict[int, UUID],
    traits: dict[int, ChunkTraits],
) -> int:
    """Write chunks, replacing any existing rows for this document."""
    with conn.cursor() as cur:
        cur.execute("delete from chunks where document_id = %s", (document_id,))

        for draft in drafts:
            trait = traits.get(draft.ordinal)
            cur.execute(
                "insert into chunks ("
                "  document_id, section_id, ordinal, text, content_hash, token_count,"
                "  char_start, char_end, page_start, page_end, strategy,"
                "  reading_level, math_density, code_density, has_diagrams, language"
                ") values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (
                    document_id,
                    section_ids.get(draft.section_ordinal)
                    if draft.section_ordinal is not None
                    else None,
                    draft.ordinal,
                    draft.text,
                    draft.content_hash,
                    draft.token_count,
                    draft.char_start,
                    draft.char_end,
                    draft.page_start,
                    draft.page_end,
                    draft.strategy,
                    trait.reading_level if trait else None,
                    trait.math_density if trait else None,
                    trait.code_density if trait else None,
                    trait.has_diagrams if trait else None,
                    trait.language if trait else None,
                ),
            )

    return len(drafts)
```

- [x] **Step 4: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_persist.py -v
```

Expected: 5 passed

- [x] **Step 5: Commit**

```bash
git add pipeline/src/kb/persist.py pipeline/tests/test_persist.py
git commit -m "feat(pipeline): document, section and chunk persistence"
```

---

### Task 11: CLI and end-to-end ingestion

**Files:**
- Create: `pipeline/src/kb/cli.py`
- Test: `pipeline/tests/test_cli.py`

**Interfaces:**
- Consumes: everything above
- Produces:
  - `kb.cli.app` — a Typer application
  - `kb migrate` — apply migrations
  - `kb ingest <path> [--force]` — run parse → segment → traits → persist, skipping stages already recorded complete unless `--force`
  - `kb.cli.ingest_source(conn, path: Path, force: bool = False) -> IngestResult` where `IngestResult` is a Pydantic model with `document_id: UUID`, `chunks_written: int`, `skipped: bool`

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_cli.py`:

```python
import pytest

from kb.cli import ingest_source
from kb.parsing.base import ParseError
from tests.fixtures.make_epub import write_epub

pytestmark = pytest.mark.db


def test_ingests_an_epub_end_to_end(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    result = ingest_source(db_conn, path)

    assert result.skipped is False
    assert result.chunks_written > 0

    with db_conn.cursor() as cur:
        cur.execute(
            "select count(*) from chunks where document_id = %s", (result.document_id,)
        )
        assert cur.fetchone()[0] == result.chunks_written


def test_reingesting_the_same_source_is_skipped(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    first = ingest_source(db_conn, path)
    second = ingest_source(db_conn, path)

    assert first.skipped is False
    assert second.skipped is True
    assert first.document_id == second.document_id


def test_force_reingests(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")
    ingest_source(db_conn, path)

    forced = ingest_source(db_conn, path, force=True)

    assert forced.skipped is False
    assert forced.chunks_written > 0


def test_ledger_records_a_completed_run(db_conn, tmp_path):
    path = write_epub(tmp_path / "book.epub")

    result = ingest_source(db_conn, path)

    with db_conn.cursor() as cur:
        cur.execute(
            "select stage, status from pipeline_runs where document_id = %s",
            (result.document_id,),
        )
        rows = dict(cur.fetchall())

    assert rows["parse"] == "complete"
    assert rows["segment"] == "complete"
    assert rows["traits"] == "complete"


def test_unsupported_source_raises(db_conn, tmp_path):
    unsupported = tmp_path / "notes.rtf"
    unsupported.write_text("x")

    with pytest.raises(ParseError):
        ingest_source(db_conn, unsupported)
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_cli.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.cli'`

- [x] **Step 3: Write the CLI**

`pipeline/src/kb/cli.py`:

```python
"""Command-line entrypoint. Stages run in order and record their outcome."""

from pathlib import Path
from uuid import UUID

import psycopg
import typer
from pydantic import BaseModel

from kb.db import apply_migrations, connect
from kb.ledger import finish_run, is_complete, start_run
from kb.parsing.dispatch import parse
from kb.persist import replace_sections, upsert_chunks, upsert_document
from kb.segment import segment
from kb.traits import compute_traits

app = typer.Typer(help="Content ingestion pipeline for the learning knowledge graph.")


class IngestResult(BaseModel):
    document_id: UUID
    chunks_written: int
    skipped: bool


def ingest_source(
    conn: psycopg.Connection, path: Path, force: bool = False
) -> IngestResult:
    """Parse, segment, compute traits and persist. Skips work already recorded."""
    doc = parse(path)
    document_id, _ = upsert_document(conn, doc)
    input_hash = doc.content_hash

    already_done = all(
        is_complete(conn, document_id, stage, input_hash)
        for stage in ("parse", "segment", "traits")
    )
    if already_done and not force:
        return IngestResult(document_id=document_id, chunks_written=0, skipped=True)

    parse_run = start_run(conn, document_id, "parse", input_hash)
    try:
        section_ids = replace_sections(conn, document_id, doc)
    except Exception as exc:
        finish_run(conn, parse_run, "failed", error={"message": str(exc)})
        conn.commit()
        raise
    finish_run(conn, parse_run, "complete")

    segment_run = start_run(conn, document_id, "segment", input_hash)
    drafts = segment(doc)
    finish_run(conn, segment_run, "complete")

    traits_run = start_run(conn, document_id, "traits", input_hash)
    traits = {draft.ordinal: compute_traits(draft.text) for draft in drafts}
    finish_run(conn, traits_run, "complete")

    written = upsert_chunks(conn, document_id, drafts, section_ids, traits)
    conn.commit()

    return IngestResult(document_id=document_id, chunks_written=written, skipped=False)


@app.command()
def migrate() -> None:
    """Apply any pending database migrations."""
    with connect() as conn:
        applied = apply_migrations(conn)
    if applied:
        for name in applied:
            typer.echo(f"applied {name}")
    else:
        typer.echo("no pending migrations")


@app.command()
def ingest(
    path: Path = typer.Argument(..., exists=True, readable=True),
    force: bool = typer.Option(False, "--force", help="Re-run stages already complete."),
) -> None:
    """Ingest a source file into chunks."""
    with connect() as conn:
        result = ingest_source(conn, path, force=force)

    if result.skipped:
        typer.echo(f"{path.name}: already ingested ({result.document_id})")
    else:
        typer.echo(
            f"{path.name}: {result.chunks_written} chunks written ({result.document_id})"
        )


if __name__ == "__main__":
    app()
```

- [x] **Step 4: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_cli.py -v
```

Expected: 5 passed

- [x] **Step 5: Run the whole suite**

```bash
cd pipeline && uv run pytest -v
```

Expected: all tests pass, none skipped (confirm `KB_DATABASE_URL` is exported).

- [x] **Step 6: Verify manually against a real book**

```bash
cd pipeline
uv run kb migrate
uv run kb ingest /path/to/a/real/book.epub
```

Then inspect the result:

```sql
select s.title, count(c.id) as chunks, round(avg(c.token_count)) as avg_tokens
from sections s
left join chunks c on c.section_id = s.id
group by s.title, s.ordinal
order by s.ordinal;
```

Expected: one row per chapter, chunk counts roughly proportional to chapter length, average token counts near 800.

- [x] **Step 7: Commit**

```bash
git add pipeline/src/kb/cli.py pipeline/tests/test_cli.py
git commit -m "feat(pipeline): CLI with resumable end-to-end ingestion"
```

---

### Task 12: Seed `works` from the existing TypeScript catalogue

**Files:**
- Create: `pipeline/src/kb/seed.py`
- Modify: `pipeline/src/kb/cli.py` (add a `seed` command)
- Test: `pipeline/tests/test_seed.py`

**Interfaces:**
- Consumes: `psycopg.Connection`
- Produces:
  - `load_bookshelf(path: Path) -> list[SeedWork]` where `SeedWork` is a Pydantic model with `title: str`, `authors: list[str]`, `subjects: list[str]`, `stated_difficulty: str`, `summary: str`, `page_count: int`
  - `seed_works(conn, works: list[SeedWork]) -> int` returning rows inserted; idempotent on `(title, authors)`

Spec §2 requires the 39 books in `src/data/bookShelf.ts` to become `works` rows. Nothing else in this plan writes to `works`, so without this task the table stays empty and `documents.work_id` is always NULL. The TypeScript file is parsed with a regex rather than executed — it is a plain array literal, and shelling out to Node from the Python pipeline would couple the two toolchains for no benefit.

- [x] **Step 1: Write the failing test**

`pipeline/tests/test_seed.py`:

```python
from pathlib import Path

import pytest

from kb.seed import load_bookshelf, seed_works

BOOKSHELF = Path(__file__).resolve().parents[2] / "src" / "data" / "bookShelf.ts"


def test_loads_every_book_from_the_typescript_catalogue():
    works = load_bookshelf(BOOKSHELF)

    assert len(works) == 39


def test_parses_fields_of_a_known_book():
    works = load_bookshelf(BOOKSHELF)

    by_title = {w.title: w for w in works}
    book = by_title["AI and Machine Learning for Coders"]

    assert book.authors == ["Laurence Moroney"]
    assert "Python" in book.subjects
    assert book.stated_difficulty == "intermediate"
    assert book.page_count == 390


@pytest.mark.db
def test_seeding_is_idempotent(db_conn):
    works = load_bookshelf(BOOKSHELF)

    first = seed_works(db_conn, works)
    second = seed_works(db_conn, works)

    assert first == 39
    assert second == 0

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from works")
        assert cur.fetchone()[0] == 39


@pytest.mark.db
def test_seeded_works_carry_difficulty_as_metadata_only(db_conn):
    seed_works(db_conn, load_bookshelf(BOOKSHELF))

    with db_conn.cursor() as cur:
        cur.execute(
            "select stated_difficulty from works "
            "where title = 'The Art of Writing Efficient Programs'"
        )
        assert cur.fetchone()[0] == "expert"
```

- [x] **Step 2: Run the test to verify it fails**

```bash
cd pipeline && uv run pytest tests/test_seed.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'kb.seed'`

- [x] **Step 3: Write the seeder**

`pipeline/src/kb/seed.py`:

```python
"""Seed the works catalogue from the existing TypeScript fixture.

bookShelf.ts is a plain array literal, so it is parsed with regular expressions
rather than executed. Shelling out to Node would couple the Python pipeline to
the TypeScript toolchain for no benefit.
"""

import re
from pathlib import Path

import psycopg
from pydantic import BaseModel

_ENTRY = re.compile(r"\{(.*?)\}", re.DOTALL)
_STRING_FIELD = re.compile(r"(\w+):\s*'((?:[^'\\]|\\.)*)'")
_ARRAY_FIELD = re.compile(r"(\w+):\s*\[(.*?)\]", re.DOTALL)
_NUMBER_FIELD = re.compile(r"(\w+):\s*(\d+)")
_ARRAY_ITEM = re.compile(r"'((?:[^'\\]|\\.)*)'")


class SeedWork(BaseModel):
    title: str
    authors: list[str]
    subjects: list[str]
    stated_difficulty: str
    summary: str
    page_count: int


def _unescape(value: str) -> str:
    return value.replace("\\'", "'").replace("\\\\", "\\")


def load_bookshelf(path: Path) -> list[SeedWork]:
    source = path.read_text(encoding="utf-8")
    works: list[SeedWork] = []

    for entry in _ENTRY.finditer(source):
        block = entry.group(1)

        arrays = {
            name: [_unescape(m) for m in _ARRAY_ITEM.findall(body)]
            for name, body in _ARRAY_FIELD.findall(block)
        }
        # Strip array bodies so their quoted items do not leak into string fields.
        scalar_block = _ARRAY_FIELD.sub("", block)
        strings = {
            name: _unescape(value) for name, value in _STRING_FIELD.findall(scalar_block)
        }
        numbers = {name: int(value) for name, value in _NUMBER_FIELD.findall(scalar_block)}

        if "bookTitle" not in strings:
            continue

        works.append(
            SeedWork(
                title=strings["bookTitle"],
                authors=arrays.get("authorName", []),
                subjects=arrays.get("subject", []),
                stated_difficulty=strings.get("difficulty", "intermediate"),
                summary=strings.get("summary", ""),
                page_count=numbers.get("pageCount", 0),
            )
        )

    return works


def seed_works(conn: psycopg.Connection, works: list[SeedWork]) -> int:
    """Insert any work not already present, matched on title. Returns rows inserted."""
    inserted = 0
    with conn.cursor() as cur:
        for work in works:
            cur.execute("select 1 from works where title = %s", (work.title,))
            if cur.fetchone() is not None:
                continue
            cur.execute(
                "insert into works (kind, title, authors, subjects, stated_difficulty, "
                "summary, page_count) values ('book', %s, %s, %s, %s, %s, %s)",
                (
                    work.title,
                    work.authors,
                    work.subjects,
                    work.stated_difficulty,
                    work.summary,
                    work.page_count,
                ),
            )
            inserted += 1
    return inserted
```

- [x] **Step 4: Add the CLI command**

Append to `pipeline/src/kb/cli.py`, immediately before the `if __name__ == "__main__":` block:

```python
@app.command()
def seed(
    bookshelf: Path = typer.Option(
        Path(__file__).resolve().parents[3] / "src" / "data" / "bookShelf.ts",
        help="Path to the TypeScript bookShelf catalogue.",
    ),
) -> None:
    """Seed the works catalogue from the TypeScript fixture."""
    from kb.seed import load_bookshelf, seed_works

    with connect() as conn:
        inserted = seed_works(conn, load_bookshelf(bookshelf))
        conn.commit()
    typer.echo(f"seeded {inserted} works")
```

- [x] **Step 5: Run the tests to verify they pass**

```bash
cd pipeline && uv run pytest tests/test_seed.py -v
```

Expected: 4 passed

- [x] **Step 6: Verify the CLI command**

```bash
cd pipeline && uv run kb seed
```

Expected: `seeded 39 works` on the first run, `seeded 0 works` on the second.

- [x] **Step 7: Commit**

```bash
git add pipeline/src/kb/seed.py pipeline/src/kb/cli.py pipeline/tests/test_seed.py
git commit -m "feat(pipeline): seed works catalogue from bookShelf.ts"
```

---

## Definition of done

- `uv run pytest` passes with zero skips against a live Postgres.
- `kb seed` writes 39 `works` rows and is a no-op on the second run.
- `kb ingest book.epub` writes `documents`, `sections` and `chunks` rows and three `complete` rows in `pipeline_runs`.
- Re-running the same command reports "already ingested" and writes nothing.
- The no-text-loss invariant holds for every fixture and for at least one real book.
- `page_start` is NULL for EPUB and Markdown sources, populated for PDF.
- A scanned PDF is rejected with a `ParseError` naming the character count, not silently ingested as page-number noise.

## What Plan 2 picks up

Local BGE-M3 embeddings, PydanticAI + GLM 5.2 wiring, `semantic_split` segmentation, and stages 4–7 (extract, resolve with the merge review queue, edges with cycle-breaking, cluster). The `exposition` column stays NULL until then — it arrives as an extra field on the extraction call rather than a separate pass.
