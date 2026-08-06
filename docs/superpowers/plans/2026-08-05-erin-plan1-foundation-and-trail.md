# Erin Plan 1 — Foundation & Trail Implementation Plan

> **Status: complete — all 8 tasks delivered.** Marked off 2026-08-06.
>
> Every task in this plan was built and shipped. Several of its deliverables
> have since been **superseded** by the loop-closing work that followed, so read
> the steps below as a record of what was done, not a description of the app as
> it stands:
>
> | This plan built | Now |
> |---|---|
> | The Log at `/` | **Today** at `/`; the map moved to `/path/[workId]` |
> | The trail at `/trail/[workId]` | the path map; `src/components/Trail/*` deleted |
> | Ink-and-paper dark design tokens | light-first editorial system, one accent |
> | Trail / Waypoint / Stamped / Detour | Path / Quest / Mastered / Dependency |
>
> `readiness.ts` — Task 6's core deliverable — survives untouched and is still
> what decides which quests are open.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land the remaining v0 database schema, seed a walkable demo knowledge graph, and build the Erin Next.js app up to a browsable topographic trail with correct waypoint states.

**Architecture:** Postgres is the contract. A Python seed command writes graph rows shaped like real pipeline output; a Next.js App Router frontend reads them exclusively through React Server Components using the Supabase service-role key, so Row Level Security stays deny-all and no key reaches the browser. Trail geometry and waypoint readiness are pure functions with no database or React dependency, tested in isolation.

**Tech Stack:** PostgreSQL 17 + pgvector (Supabase), Python 3.12 (psycopg 3, Typer, pytest), Next.js 15 App Router, React 19, TypeScript, CSS Modules, Vitest + React Testing Library.

**Spec:** [`docs/superpowers/specs/2026-08-05-erin-frontend-slice1-design.md`](../specs/2026-08-05-erin-frontend-slice1-design.md)

## Global Constraints

- **Row Level Security on every table, in the migration that creates it.** Enforced by `pipeline/tests/test_migrations.py::test_row_level_security_is_enabled_on_every_table`. No exceptions.
- **Enums are created with the existing idempotent guard**, matching `supabase/migrations/20260805000001_extensions_and_enums.sql`: `do $$ begin create type ... exception when duplicate_object then null; end $$;`
- **Tables are created with `create table if not exists`**, matching the existing migration style.
- **Embedding columns are `vector(1024)`.** This is the BGE-M3 working assumption from v0 spec §12 item 1. Slice 1 never reads them, but the column width is fixed here — see the note in Task 1 Step 1.
- **No Supabase import in any client component.** Enforced by the `server-only` package, which fails the build. An ESLint rule additionally confines reads of `process.env` to `src/db/server.ts`, so the key's name cannot appear anywhere it could be bundled. The rule guards the secret, NOT the module path — restricting imports of `@/db/server` would block the Server Components that legitimately need it.
- **The mastery threshold is one shared constant**, `MASTERY_THRESHOLD = 0.7`, used by both readiness and stamping. Never inline the literal `0.7`.
- **Single-player.** `user_id` is one constant, `DEMO_LEARNER_ID`, defined once.
- **Vocabulary in all user-facing copy:** Trail, Waypoint, Detour, Concepts, Log entry, Stamped, Draft mark. Never: dungeon, boss, quest, XP.
- **Design tokens are the only source of colour and of the spacing scale** — padding, gap and margin come from `--space-*`, colour from the palette tokens. No hex value appears outside `tokens.css`.
  **Scope note:** this does NOT govern layout geometry or decorative texture. `trailLayout.ts`'s exported constants (`SPINE_X`, `ROW_HEIGHT`, `SPUR_X_OFFSET`, …) are the single named source for trail positions and stay in TypeScript, because moving them into CSS would separate them from the pure function that tests them. The contour gradient's px values are texture, not spacing. Component widths in `rem` are layout, not spacing scale. None of these are defects.
- **Node 22+, npm** (the repo has `package-lock.json`).
- **Every page that reads the database declares `export const dynamic = 'force-dynamic'`.** Otherwise Next.js prerenders it at build time, calling `getDb()` where no database is configured — which is CI's exact state — or bakes development data into the bundle.
- **Every task ends with a commit.**

---

## File Structure

**Database**

| File | Responsibility |
|---|---|
| `supabase/migrations/20260806000001_graph_and_learner.sql` | NEW — every remaining v0 spec §4.3–4.9 table, enum and RLS statement |

**Pipeline (Python)**

| File | Responsibility |
|---|---|
| `pipeline/fixtures/bookShelf.ts` | MOVED from `src/data/bookShelf.ts` — catalogue source data for `kb seed` |
| `pipeline/src/kb/seed_graph.py` | NEW — writes the demo graph fixture |
| `pipeline/src/kb/cli.py` | MODIFY — fixture path, new `seed-graph` command |
| `pipeline/tests/conftest.py` | MODIFY — require the new tables |
| `pipeline/tests/test_migrations.py` | MODIFY — assert new tables and enums |
| `pipeline/tests/test_seed.py` | MODIFY — new fixture path |
| `pipeline/tests/test_seed_graph.py` | NEW |

**Next.js app** — every path under `src/`, which is emptied of the old learning project first.

| File | Responsibility |
|---|---|
| `src/app/layout.tsx` | Root layout — fonts, token stylesheet, `<html>` shell |
| `src/app/globals.css` | Reset and base element styles |
| `src/styles/tokens.css` | The Erin design tokens — the single source of colour, type and spacing |
| `src/app/page.tsx` | The Log (home) |
| `src/app/library/page.tsx` | The library list |
| `src/app/trail/[workId]/page.tsx` | The trail |
| `src/db/server.ts` | The ONLY module holding the service-role key. `import 'server-only'` |
| `src/db/learner.ts` | `DEMO_LEARNER_ID` |
| `src/db/types.generated.ts` | Generated by `supabase gen types typescript` |
| `src/db/queries/trails.ts` | Reads for the Log and library |
| `src/db/queries/waypoints.ts` | Reads for one trail's waypoints, prereqs and mastery |
| `src/lib/constants.ts` | `MASTERY_THRESHOLD` |
| `src/lib/readiness.ts` | PURE — readiness ratio and waypoint state. No React, no DB |
| `src/lib/trailLayout.ts` | PURE — spine and spur geometry. No React, no DB |
| `src/components/Trail/Trail.tsx` | Renders a laid-out trail |
| `src/components/Trail/WaypointNode.tsx` | One node in its four states |
| `src/components/Trail/DetourSpur.tsx` | One off-trail spur |
| `src/components/Trail/Trail.module.css` | Trail styling, contour background |

**Tests (TypeScript)**

| File | Responsibility |
|---|---|
| `tests/lib/readiness.test.ts` | Readiness and state rules |
| `tests/lib/trailLayout.test.ts` | Geometry |
| `tests/components/Trail.test.tsx` | The four states and the spur render |

---

### Task 1: Remaining database schema

Lands every table and enum from v0 spec §4.3–4.9 that does not yet exist. This is a hard prerequisite for everything else — the frontend is built against a schema that is currently 5 tables of the ~25 the spec defines.

**Files:**
- Create: `supabase/migrations/20260806000001_graph_and_learner.sql`
- Modify: `pipeline/tests/test_migrations.py`
- Modify: `pipeline/tests/conftest.py:14` (the `_REQUIRED_TABLES` tuple)

**Interfaces:**
- Consumes: the five existing tables (`works`, `documents`, `sections`, `chunks`, `pipeline_runs`), the eight existing enums, and the `vector` extension — all from `20260805000001` and `20260805000002`.
- Produces: tables `topics`, `concepts`, `concept_aliases`, `raw_concepts`, `concept_edges`, `broken_edges`, `concept_teachings`, `flashcards`, `flashcard_concepts`, `stages`, `stage_concepts`, `stage_prereqs`, `raw_concept_embeddings`, `concept_embeddings`, `chunk_embeddings`, `concept_merge_reviews`, `learner_profiles`, `learner_accommodations`, `learner_aptitudes`, `concept_mastery`. Enums `edge_source`, `teaching_role`, `card_kind`, `review_status`, `accommodation_kind`, `profile_source`, `aptitude_dimension`.

- [x] **Step 1: Write the failing test**

Add to `pipeline/tests/test_migrations.py`, after the existing `test_migrations_create_expected_tables`:

```python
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
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `cd pipeline && uv run pytest tests/test_migrations.py -v`
Expected: `test_graph_and_learner_tables_exist`, `test_graph_enums_exist`, `test_concept_edges_reject_self_loops` and `test_concept_mastery_level_is_bounded` all FAIL. The first two fail on the assertion; the last two fail with `psycopg.errors.UndefinedTable` for `concepts`.

- [x] **Step 3: Write the migration**

Create `supabase/migrations/20260806000001_graph_and_learner.sql`.

Note on ordering: v0 spec §4.3 presents `raw_concepts` before `concepts`, but `raw_concepts.concept_id` references `concepts(id)`, and `concepts.topic_id` references `topics(id)`. The creation order below is topics → concepts → raw_concepts, which is the reverse of the spec's presentation order and is required for the foreign keys to resolve.

Note on `vector(1024)`: this width is the BGE-M3 assumption from v0 spec §12 item 1 and is **not yet confirmed against a real model**. Changing it later means a new column, not an `ALTER`. If the embedding model has been confirmed by the time this task runs and its dimension differs, change all three occurrences below and record the decision in the spec.

```sql
-- Remaining schema from the v0 ingestion spec, §4.3 through §4.9.
--
-- Creation order is topics -> concepts -> raw_concepts, which reverses the
-- spec's presentation order. raw_concepts.concept_id references concepts(id)
-- and concepts.topic_id references topics(id), so the spec's order does not
-- resolve.
--
-- RLS is enabled on every table at the foot of this file. See
-- 20260805000004_enable_rls.sql for why, and
-- tests/test_migrations.py::test_row_level_security_is_enabled_on_every_table
-- for what enforces it.

-- ---------------------------------------------------------------- enums

do $$ begin
    create type edge_source as enum ('llm_assumes','document_order','manual');
exception when duplicate_object then null; end $$;

do $$ begin
    create type teaching_role as enum ('introduces','develops','applies','assumes');
exception when duplicate_object then null; end $$;

do $$ begin
    create type card_kind as enum ('recall','definition','application');
exception when duplicate_object then null; end $$;

do $$ begin
    create type review_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;

do $$ begin
    create type accommodation_kind as enum
        ('audio_input','audio_output','extended_time','high_spacing',
         'short_chunks','plain_language','captions');
exception when duplicate_object then null; end $$;

do $$ begin
    create type profile_source as enum ('self_declared','observed');
exception when duplicate_object then null; end $$;

do $$ begin
    create type aptitude_dimension as enum ('numeric','verbal','spatial','code');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------- concepts

create table if not exists topics (
    id          uuid primary key default gen_random_uuid(),
    name        text not null,
    description text,
    ordinal     int
);

create table if not exists concepts (
    id                    uuid primary key default gen_random_uuid(),
    canonical_name        text not null,
    definition            text not null,
    domain                text,
    topic_id              uuid references topics(id),
    first_taught_chunk_id uuid references chunks(id),
    depth                 int,
    foundation_size       int,
    resolution_version    text not null,
    unique (canonical_name, domain)
);

create table if not exists concept_aliases (
    concept_id uuid not null references concepts(id) on delete cascade,
    alias      text not null,
    primary key (concept_id, alias)
);

create table if not exists raw_concepts (
    id             uuid primary key default gen_random_uuid(),
    chunk_id       uuid not null references chunks(id) on delete cascade,
    name           text not null,
    definition     text not null,
    assumes        text[] not null default '{}',
    model          text not null,
    prompt_version text not null,
    extracted_at   timestamptz not null default now(),
    concept_id     uuid references concepts(id)
);

-- ---------------------------------------------------------------- edges

create table if not exists concept_edges (
    id                uuid primary key default gen_random_uuid(),
    prerequisite_id   uuid not null references concepts(id) on delete cascade,
    dependent_id      uuid not null references concepts(id) on delete cascade,
    confidence        real not null check (confidence >= 0 and confidence <= 1),
    source            edge_source not null,
    evidence_chunk_id uuid references chunks(id),
    unique (prerequisite_id, dependent_id, source),
    check (prerequisite_id <> dependent_id)
);

create table if not exists broken_edges (
    id              uuid primary key default gen_random_uuid(),
    prerequisite_id uuid not null references concepts(id) on delete cascade,
    dependent_id    uuid not null references concepts(id) on delete cascade,
    confidence      real not null,
    scc_size        int  not null,
    broken_at       timestamptz not null default now()
);

create table if not exists concept_teachings (
    concept_id  uuid not null references concepts(id) on delete cascade,
    chunk_id    uuid not null references chunks(id)   on delete cascade,
    role        teaching_role not null,
    quality     real,
    cost_tokens int not null,
    primary key (concept_id, chunk_id)
);

-- ------------------------------------------------------ cards and stages

create table if not exists flashcards (
    id             uuid primary key default gen_random_uuid(),
    chunk_id       uuid not null references chunks(id) on delete cascade,
    kind           card_kind not null,
    question       text not null,
    answer         text not null,
    model          text not null,
    prompt_version text not null
);

create table if not exists flashcard_concepts (
    flashcard_id uuid not null references flashcards(id) on delete cascade,
    concept_id   uuid not null references concepts(id)   on delete cascade,
    primary key (flashcard_id, concept_id)
);

create table if not exists stages (
    id          uuid primary key default gen_random_uuid(),
    document_id uuid not null references documents(id) on delete cascade,
    section_id  uuid references sections(id) on delete set null,
    ordinal     int  not null,
    title       text not null,
    chunk_start int  not null,
    chunk_end   int  not null,
    page_start  int,
    page_end    int,
    unique (document_id, ordinal)
);

create table if not exists stage_concepts (
    stage_id   uuid not null references stages(id)   on delete cascade,
    concept_id uuid not null references concepts(id) on delete cascade,
    primary key (stage_id, concept_id)
);

create table if not exists stage_prereqs (
    stage_id              uuid not null references stages(id) on delete cascade,
    prerequisite_stage_id uuid not null references stages(id) on delete cascade,
    primary key (stage_id, prerequisite_stage_id),
    check (stage_id <> prerequisite_stage_id)
);

-- ----------------------------------------------------------- embeddings

create table if not exists raw_concept_embeddings (
    raw_concept_id uuid primary key references raw_concepts(id) on delete cascade,
    model          text not null,
    embedding      vector(1024) not null
);

create table if not exists concept_embeddings (
    concept_id uuid primary key references concepts(id) on delete cascade,
    model      text not null,
    embedding  vector(1024) not null
);

create table if not exists chunk_embeddings (
    chunk_id  uuid primary key references chunks(id) on delete cascade,
    model     text not null,
    embedding vector(1024) not null
);

-- --------------------------------------------------------- review queue

create table if not exists concept_merge_reviews (
    id                      uuid primary key default gen_random_uuid(),
    resolution_version      text not null,
    proposed_canonical_name text not null,
    proposed_definition     text not null,
    proposed_domain         text,
    raw_concept_ids         uuid[] not null,
    member_count            int not null,
    status                  review_status not null default 'pending',
    reviewer_note           text,
    reviewed_at             timestamptz
);

-- ------------------------------------------------------------- learner
-- Accommodations are stored, diagnoses are not. See v0 spec §4.8.

create table if not exists learner_profiles (
    user_id   uuid primary key,
    languages text[] not null default '{}',
    interests text[] not null default '{}'
);

create table if not exists learner_accommodations (
    user_id uuid not null,
    kind    accommodation_kind not null,
    value   jsonb,
    source  profile_source not null,
    primary key (user_id, kind)
);

create table if not exists learner_aptitudes (
    user_id   uuid not null,
    dimension aptitude_dimension not null,
    level     real not null,
    source    profile_source not null,
    primary key (user_id, dimension)
);

create table if not exists concept_mastery (
    user_id    uuid not null,
    concept_id uuid not null references concepts(id) on delete cascade,
    level      real not null check (level >= 0 and level <= 1),
    evidence   jsonb,
    updated_at timestamptz not null default now(),
    primary key (user_id, concept_id)
);

-- ------------------------------------------------------------- indexes

create index if not exists concepts_topic_idx           on concepts (topic_id);
create index if not exists raw_concepts_chunk_idx       on raw_concepts (chunk_id);
create index if not exists raw_concepts_concept_idx     on raw_concepts (concept_id);
create index if not exists concept_edges_dependent_idx  on concept_edges (dependent_id);
create index if not exists concept_edges_prereq_idx     on concept_edges (prerequisite_id);
create index if not exists concept_teachings_chunk_idx  on concept_teachings (chunk_id);
create index if not exists flashcards_chunk_idx         on flashcards (chunk_id);
create index if not exists stages_document_ordinal_idx  on stages (document_id, ordinal);
create index if not exists stage_concepts_concept_idx   on stage_concepts (concept_id);
create index if not exists stage_prereqs_prereq_idx     on stage_prereqs (prerequisite_stage_id);
create index if not exists concept_mastery_user_idx     on concept_mastery (user_id);

-- ------------------------------------------------------------------ RLS
-- Every table above. Deny-all for anon/authenticated until policies exist.
-- The learner_* tables hold accessibility data — see the region note in
-- docs/known-issues-v0-plan1.md.

alter table topics                 enable row level security;
alter table concepts               enable row level security;
alter table concept_aliases        enable row level security;
alter table raw_concepts           enable row level security;
alter table concept_edges          enable row level security;
alter table broken_edges           enable row level security;
alter table concept_teachings      enable row level security;
alter table flashcards             enable row level security;
alter table flashcard_concepts     enable row level security;
alter table stages                 enable row level security;
alter table stage_concepts         enable row level security;
alter table stage_prereqs          enable row level security;
alter table raw_concept_embeddings enable row level security;
alter table concept_embeddings     enable row level security;
alter table chunk_embeddings       enable row level security;
alter table concept_merge_reviews  enable row level security;
alter table learner_profiles       enable row level security;
alter table learner_accommodations enable row level security;
alter table learner_aptitudes      enable row level security;
alter table concept_mastery        enable row level security;
```

- [x] **Step 4: Apply the migration**

Run:
```bash
supabase db reset
```
Expected: all five migrations apply with no error. If `supabase start` is not running, run it first.

- [x] **Step 5: Update the conftest required-table list**

In `pipeline/tests/conftest.py`, replace the `_REQUIRED_TABLES` tuple:

```python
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
```

This makes a half-migrated database fail loudly with a useful message rather than producing confusing errors deep inside a seed test.

- [x] **Step 6: Run the full pipeline suite**

Run: `cd pipeline && uv run pytest -v`
Expected: PASS, including the four new tests and the pre-existing 75.

- [x] **Step 7: Commit**

```bash
git add supabase/migrations/20260806000001_graph_and_learner.sql \
        pipeline/tests/test_migrations.py pipeline/tests/conftest.py
git commit -m "feat(db): add graph, card, stage and learner tables

Lands every remaining table from v0 spec 4.3-4.9. RLS enabled on all
twenty, per the convention test. Creation order is topics -> concepts ->
raw_concepts, reversing the spec's presentation order so the foreign
keys resolve."
```

---

### Task 2: Retire the TypeScript learning project

`src/` currently holds the pre-Erin in-memory catalogue. `works` was seeded from it in v0 Plan 1 Task 12, so it is now a duplicate source of truth for data Postgres owns. It is removed to make room for the Next.js app.

**`bookShelf.ts` is moved, not deleted.** `pipeline/src/kb/cli.py` reads it as the seed source and `pipeline/tests/test_seed.py` depends on it — deleting it breaks a passing test. It becomes pipeline input data.

**Files:**
- Move: `src/data/bookShelf.ts` → `pipeline/fixtures/bookShelf.ts`
- Delete: `src/data/userBase.ts`, `src/data/userLogs.ts`, `src/data/notePad.ts`, `src/query/userQuery.ts`, `src/query/notePadQuery.ts`, `src/query/bookQuery.ts`, `src/types/types.ts`, `src/index.ts`
- Modify: `pipeline/src/kb/cli.py:120-124` (the `seed` command's default path)
- Modify: `pipeline/tests/test_seed.py`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `pipeline/fixtures/bookShelf.ts` as the stable catalogue fixture path. An empty `src/`, ready for Task 4.

- [x] **Step 1: Update the seed test to the new path, and watch it fail**

In `pipeline/tests/test_seed.py`, line 7 currently reads:

```python
BOOKSHELF = Path(__file__).resolve().parents[2] / "src" / "data" / "bookShelf.ts"
```

Replace it with:

```python
BOOKSHELF = Path(__file__).resolve().parents[1] / "fixtures" / "bookShelf.ts"
```

`parents[1]` from `pipeline/tests/test_seed.py` is `pipeline/`; the old `parents[2]` was the repository root.

- [x] **Step 2: Run the seed test to verify it fails**

Run: `cd pipeline && uv run pytest tests/test_seed.py -v`
Expected: FAIL — `FileNotFoundError` or an assertion about a missing file, because the fixture has not moved yet.

- [x] **Step 3: Move the fixture**

```bash
mkdir -p pipeline/fixtures
git mv src/data/bookShelf.ts pipeline/fixtures/bookShelf.ts
```

- [x] **Step 4: Update the CLI default path**

In `pipeline/src/kb/cli.py`, the `seed` command currently reads:

```python
    bookshelf: Path = typer.Option(
        Path(__file__).resolve().parents[3] / "src" / "data" / "bookShelf.ts",
        help="Path to the TypeScript bookShelf catalogue.",
    ),
```

Replace it with:

```python
    bookshelf: Path = typer.Option(
        Path(__file__).resolve().parents[2] / "fixtures" / "bookShelf.ts",
        help="Path to the bookShelf catalogue fixture.",
    ),
```

`parents[2]` from `pipeline/src/kb/cli.py` is `pipeline/`. The old path used `parents[3]` to climb out to the repository root; the fixture now lives inside the pipeline, so it climbs one level less.

- [x] **Step 5: Run the seed test to verify it passes**

Run: `cd pipeline && uv run pytest tests/test_seed.py -v`
Expected: PASS.

- [x] **Step 6: Delete the rest of the learning project**

```bash
git rm src/data/userBase.ts src/data/userLogs.ts src/data/notePad.ts \
       src/query/userQuery.ts src/query/notePadQuery.ts src/query/bookQuery.ts \
       src/types/types.ts src/index.ts
```

`User.skillLevel` and `Book.difficulty`-as-a-gate go with these. v0 spec decision #10 retired both: an authored difficulty label is a second sequencing authority that will disagree with the graph.

- [x] **Step 7: Run the full pipeline suite**

Run: `cd pipeline && uv run pytest -v`
Expected: PASS. Nothing in Python referenced the deleted TypeScript.

- [x] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor: retire the in-memory catalogue, move bookShelf to the pipeline

works was seeded from bookShelf.ts in Plan 1 Task 12, so src/data was a
duplicate source of truth. bookShelf.ts is pipeline input data now and
moves to pipeline/fixtures rather than being deleted -- kb seed and
test_seed.py both read it. skillLevel goes with the rest: v0 decision
10 retired difficulty as a sequencing authority."
```

---

### Task 3: Demo graph seed

Writes a graph shaped like real pipeline output, so the frontend has something honest to render. Four waypoints across two works, with one genuine cross-work prerequisite.

The two works are real catalogue entries and the prerequisite between them is real: *Computer Systems: A Programmer's Perspective* teaches spatial locality, and false sharing in *The Art of Writing Efficient Programs* cannot be understood without it.

`stages` requires a `document_id`, `concepts.first_taught_chunk_id` requires a chunk, and `flashcards.chunk_id` is `not null` — so the seed creates a synthetic document, sections and chunks per work as well.

**Files:**
- Create: `pipeline/src/kb/seed_graph.py`
- Create: `pipeline/tests/test_seed_graph.py`
- Modify: `pipeline/src/kb/cli.py` (add the `seed-graph` command)

**Interfaces:**
- Consumes: `kb.db.connect`, and the tables from Task 1. `works` rows seeded by `kb seed`.
- Produces: `seed_demo_graph(conn: psycopg.Connection) -> SeedGraphResult`, where `SeedGraphResult` is a Pydantic model with fields `works: int`, `stages: int`, `concepts: int`, `flashcards: int`. Constant `DEMO_RESOLUTION_VERSION = "demo-seed-v1"`. CLI command `kb seed-graph`.

- [x] **Step 1: Write the failing tests**

Create `pipeline/tests/test_seed_graph.py`:

```python
import pytest

from kb.seed_graph import DEMO_RESOLUTION_VERSION, seed_demo_graph

pytestmark = pytest.mark.db


@pytest.fixture
def seeded(db_conn):
    """Seed the works catalogue, then the demo graph, in one transaction."""
    from pathlib import Path

    from kb.seed import load_bookshelf, seed_works

    catalogue = Path(__file__).resolve().parents[1] / "fixtures" / "bookShelf.ts"
    seed_works(db_conn, load_bookshelf(catalogue))
    return seed_demo_graph(db_conn)


def test_seeds_four_waypoints_across_two_trails(seeded, db_conn):
    assert seeded.stages == 4
    with db_conn.cursor() as cur:
        cur.execute(
            "select count(distinct d.work_id) from stages s "
            "join documents d on d.id = s.document_id"
        )
        assert cur.fetchone()[0] == 2


def test_every_waypoint_teaches_at_least_one_concept(seeded, db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "select s.title from stages s "
            "where not exists (select 1 from stage_concepts sc "
            "                  where sc.stage_id = s.id)"
        )
        assert [row[0] for row in cur.fetchall()] == []


def test_there_is_exactly_one_cross_work_prerequisite(seeded, db_conn):
    """The detour spur is the whole reason the second trail exists.

    A fixture with only same-work prerequisites cannot exercise the one
    topology decision the design makes, so this asserts the spur is present
    and that there is exactly one of it -- not zero, and not accidentally
    many, which would make the trail layout test ambiguous.
    """
    with db_conn.cursor() as cur:
        cur.execute(
            "select count(*) from stage_prereqs sp "
            "join stages dep  on dep.id  = sp.stage_id "
            "join stages pre  on pre.id  = sp.prerequisite_stage_id "
            "join documents dd on dd.id = dep.document_id "
            "join documents pd on pd.id = pre.document_id "
            "where dd.work_id <> pd.work_id"
        )
        assert cur.fetchone()[0] == 1


def test_every_concept_is_first_taught_somewhere(seeded, db_conn):
    """A concept with no first_taught_chunk_id cannot supply a detour excerpt."""
    with db_conn.cursor() as cur:
        cur.execute(
            "select canonical_name from concepts "
            "where resolution_version = %s and first_taught_chunk_id is null",
            (DEMO_RESOLUTION_VERSION,),
        )
        assert [row[0] for row in cur.fetchall()] == []


def test_every_card_tests_at_least_one_concept(seeded, db_conn):
    """A card with no concept can never open the gate -- it is dead weight."""
    with db_conn.cursor() as cur:
        cur.execute(
            "select f.question from flashcards f "
            "where not exists (select 1 from flashcard_concepts fc "
            "                  where fc.flashcard_id = f.id)"
        )
        assert [row[0] for row in cur.fetchall()] == []


def test_seeding_twice_is_idempotent(db_conn):
    from pathlib import Path

    from kb.seed import load_bookshelf, seed_works

    catalogue = Path(__file__).resolve().parents[1] / "fixtures" / "bookShelf.ts"
    seed_works(db_conn, load_bookshelf(catalogue))

    first = seed_demo_graph(db_conn)
    second = seed_demo_graph(db_conn)

    assert first.stages == second.stages
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from stages")
        assert cur.fetchone()[0] == first.stages
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `cd pipeline && uv run pytest tests/test_seed_graph.py -v`
Expected: FAIL at import — `ModuleNotFoundError: No module named 'kb.seed_graph'`.

- [x] **Step 3: Write the seed module**

Create `pipeline/src/kb/seed_graph.py`:

```python
"""A hand-authored graph shaped like real pipeline output.

Plan 2 of the v0 pipeline produces concepts, edges, cards and stages. Until it
does, the frontend needs something honest to render. This writes that fixture.

It is NOT a substitute for extraction and it must never run against a database
holding real extracted rows: everything it writes carries
resolution_version = 'demo-seed-v1' and it deletes that generation before
rewriting, so real output (which carries a different version) is untouched.

The two works and the prerequisite between them are real. Computer Systems
teaches spatial locality; false sharing in Efficient Programs cannot be
understood without it. A fixture whose prerequisites are nonsense would make
the trail look right while teaching nothing about whether the layout works.
"""

from uuid import UUID

import psycopg
from pydantic import BaseModel

DEMO_RESOLUTION_VERSION = "demo-seed-v1"
DEMO_MODEL = "demo-seed"
DEMO_PROMPT_VERSION = "demo-seed-v1"

PREREQUISITE_WORK = "Computer Systems: A Programmer's Perspective (2nd Edition)"
PRIMARY_WORK = "The Art of Writing Efficient Programs"


class SeedGraphResult(BaseModel):
    works: int
    stages: int
    concepts: int
    flashcards: int


# Each waypoint: (ordinal, title, page_start, page_end, concepts, cards)
# A concept is (name, definition, excerpt) -- the excerpt becomes the chunk
# text, which is what a detour quotes.
# A card is (kind, question, answer, concept_name).

_PREREQUISITE_WAYPOINTS = [
    (
        0,
        "The Memory Hierarchy",
        420,
        448,
        [
            (
                "spatial locality",
                "The tendency of a program to reference memory addresses near "
                "those it has referenced recently.",
                "Data used together is stored together. A program with good "
                "spatial locality references memory addresses close to those it "
                "just touched, so the cache line already fetched is likely to "
                "hold the next value it needs.",
            ),
            (
                "temporal locality",
                "The tendency of a program to reference the same memory address "
                "repeatedly within a short interval.",
                "A variable read inside a tight loop is read again on the next "
                "iteration. Temporal locality is what makes caching a value "
                "worthwhile at all.",
            ),
        ],
        [
            (
                "definition",
                "What is spatial locality?",
                "Referencing memory addresses near those referenced recently.",
                "spatial locality",
            ),
            (
                "recall",
                "Which kind of locality does a tight loop re-reading one "
                "variable exhibit?",
                "Temporal locality.",
                "temporal locality",
            ),
            (
                "application",
                "Why does iterating a 2D array row-major beat column-major in C?",
                "Row-major matches the memory layout, so each cache line "
                "fetched supplies several of the next values -- good spatial "
                "locality.",
                "spatial locality",
            ),
        ],
    ),
]

_PRIMARY_WAYPOINTS = [
    (
        0,
        "Why Performance Matters",
        1,
        18,
        [
            (
                "latency",
                "The time taken to complete a single operation, end to end.",
                "Latency is how long one operation takes. It is the number a "
                "user feels, and it does not improve merely because the system "
                "handles more work per second.",
            ),
            (
                "throughput",
                "The number of operations completed per unit of time.",
                "Throughput counts operations per second. A system can raise "
                "throughput and worsen latency at the same time by batching, "
                "which is why the two must be measured separately.",
            ),
            (
                "Amdahl's law",
                "The speedup of a program from optimising one part is limited "
                "by the fraction of total time that part occupies.",
                "If a routine accounts for a fifth of runtime, making it "
                "infinitely fast still leaves four fifths. Amdahl's law is the "
                "arithmetic that stops you optimising the wrong thing.",
            ),
        ],
        [
            (
                "definition",
                "What is latency?",
                "The end-to-end time for a single operation.",
                "latency",
            ),
            (
                "definition",
                "What is throughput?",
                "Operations completed per unit of time.",
                "throughput",
            ),
            (
                "application",
                "A routine takes 20% of runtime. What is the best possible "
                "whole-program speedup from optimising it alone?",
                "1.25x -- the other 80% is untouched.",
                "Amdahl's law",
            ),
        ],
    ),
    (
        1,
        "CPU Cache",
        41,
        58,
        [
            (
                "cache line",
                "The fixed-size block, typically 64 bytes, that the processor "
                "transfers between memory and cache.",
                "When the processor needs a value it does not fetch a single "
                "byte. It fetches an entire cache line -- typically 64 bytes -- "
                "and this single fact explains more performance mysteries than "
                "any other detail of the memory system.",
            ),
            (
                "cache miss",
                "A memory reference that is not present in cache and must be "
                "served from a slower level of the hierarchy.",
                "A cache miss costs on the order of a hundred cycles. The "
                "processor is not slow; it is waiting.",
            ),
            (
                "prefetching",
                "Speculatively loading data into cache before it is referenced.",
                "The hardware prefetcher recognises a stride and fetches ahead. "
                "Predictable access patterns are fast partly because they are "
                "predictable.",
            ),
        ],
        [
            (
                "definition",
                "How large is a typical cache line?",
                "64 bytes.",
                "cache line",
            ),
            (
                "recall",
                "Roughly what does a main-memory cache miss cost?",
                "On the order of a hundred cycles.",
                "cache miss",
            ),
            (
                "application",
                "Why does a predictable stride outperform random access even "
                "when both touch the same number of bytes?",
                "The hardware prefetcher can recognise the stride and load "
                "ahead, hiding the miss latency.",
                "prefetching",
            ),
        ],
    ),
    (
        2,
        "Sharing Data Between Threads",
        102,
        131,
        [
            (
                "false sharing",
                "The performance loss when two threads write to distinct "
                "addresses that happen to occupy the same cache line.",
                "Two threads write to neighbouring addresses and never share a "
                "single value between them. The hardware does not know that. It "
                "sees two cores writing one cache line and bounces ownership "
                "between them on every write.",
            ),
            (
                "memory barrier",
                "An instruction constraining the order in which memory "
                "operations become visible to other threads.",
                "A barrier does not slow memory down. It forbids a reordering "
                "the processor would otherwise be free to perform.",
            ),
            (
                "atomic operation",
                "An operation that completes indivisibly with respect to other "
                "threads.",
                "An atomic increment cannot be observed half-done. That "
                "guarantee is not free -- it costs a round trip to whichever "
                "core currently owns the line.",
            ),
        ],
        [
            (
                "definition",
                "What is false sharing?",
                "Two threads writing distinct addresses on the same cache line, "
                "causing the line to bounce between cores.",
                "false sharing",
            ),
            (
                "application",
                "Two threads each increment their own counter and the program "
                "is slower than one thread. Why?",
                "The counters share a cache line, so every write invalidates "
                "the other core's copy -- false sharing.",
                "false sharing",
            ),
            (
                "recall",
                "What does a memory barrier constrain?",
                "The order in which memory operations become visible to other "
                "threads.",
                "memory barrier",
            ),
        ],
    ),
]


def _work_id(conn: psycopg.Connection, title: str) -> UUID:
    with conn.cursor() as cur:
        cur.execute("select id from works where title = %s", (title,))
        row = cur.fetchone()
    if row is None:
        raise LookupError(
            f"No works row titled {title!r}. Run `kb seed` first to load the "
            "catalogue from pipeline/fixtures/bookShelf.ts."
        )
    return row[0]


def _clear_demo_generation(conn: psycopg.Connection) -> None:
    """Remove only what a previous demo seed wrote.

    Concepts are keyed on resolution_version, documents on a demo:// source_uri.
    Real extracted rows carry neither and survive.

    ORDER MATTERS, and the obvious order is wrong. concepts.first_taught_chunk_id
    references chunks with NO ACTION, so deleting documents first cascades to
    chunks and fails on that reference. Concepts must go first; deleting them
    cascades to concept_aliases, concept_edges, concept_teachings,
    stage_concepts, flashcard_concepts, concept_embeddings and concept_mastery.
    Deleting documents then cascades to sections, chunks, stages, stage_prereqs
    and flashcards.
    """
    with conn.cursor() as cur:
        cur.execute(
            "delete from concepts where resolution_version = %s",
            (DEMO_RESOLUTION_VERSION,),
        )
        cur.execute("delete from documents where source_uri like 'demo://%'")


def _seed_trail(
    conn: psycopg.Connection, work_id: UUID, slug: str, waypoints: list
) -> tuple[dict[int, UUID], dict[str, UUID], int, int]:
    """Write one work's document, chunks, concepts, stages and cards.

    Returns (stage_id by ordinal, concept_id by name, concept count, card count).
    """
    stage_ids: dict[int, UUID] = {}
    concept_ids: dict[str, UUID] = {}
    concept_count = 0
    card_count = 0

    with conn.cursor() as cur:
        cur.execute(
            "insert into documents (work_id, kind, source_uri, content_hash, "
            "parser_version) values (%s, 'markdown', %s, %s, 'demo') returning id",
            (work_id, f"demo://{slug}", f"demo-{slug}"),
        )
        document_id = cur.fetchone()[0]

        chunk_ordinal = 0
        for ordinal, title, page_start, page_end, concepts, cards in waypoints:
            cur.execute(
                "insert into sections (document_id, parent_id, ordinal, depth, "
                "title, origin) values (%s, null, %s, 0, %s, 'canonical') "
                "returning id",
                (document_id, ordinal, title),
            )
            section_id = cur.fetchone()[0]

            chunk_start = chunk_ordinal
            for name, definition, excerpt in concepts:
                cur.execute(
                    "insert into chunks (document_id, section_id, ordinal, text, "
                    "content_hash, token_count, char_start, char_end, page_start, "
                    "page_end, strategy) "
                    "values (%s, %s, %s, %s, %s, %s, 0, %s, %s, %s, "
                    "'canonical_section') returning id",
                    (
                        document_id,
                        section_id,
                        chunk_ordinal,
                        excerpt,
                        f"demo-{slug}-{chunk_ordinal}",
                        max(1, len(excerpt) // 4),
                        len(excerpt),
                        page_start,
                        page_end,
                    ),
                )
                chunk_id = cur.fetchone()[0]

                cur.execute(
                    "insert into concepts (canonical_name, definition, "
                    "first_taught_chunk_id, resolution_version) "
                    "values (%s, %s, %s, %s) returning id",
                    (name, definition, chunk_id, DEMO_RESOLUTION_VERSION),
                )
                concept_ids[name] = cur.fetchone()[0]
                concept_count += 1

                cur.execute(
                    "insert into concept_teachings (concept_id, chunk_id, role, "
                    "quality, cost_tokens) values (%s, %s, 'introduces', 0.8, %s)",
                    (concept_ids[name], chunk_id, max(1, len(excerpt) // 4)),
                )
                chunk_ordinal += 1

            cur.execute(
                "insert into stages (document_id, section_id, ordinal, title, "
                "chunk_start, chunk_end, page_start, page_end) "
                "values (%s, %s, %s, %s, %s, %s, %s, %s) returning id",
                (
                    document_id,
                    section_id,
                    ordinal,
                    title,
                    chunk_start,
                    chunk_ordinal - 1,
                    page_start,
                    page_end,
                ),
            )
            stage_ids[ordinal] = cur.fetchone()[0]

            for name, _definition, _excerpt in concepts:
                cur.execute(
                    "insert into stage_concepts (stage_id, concept_id) "
                    "values (%s, %s)",
                    (stage_ids[ordinal], concept_ids[name]),
                )

            # Cards attach to the chunk that first teaches their concept, which
            # is what gives a card a real citation rather than a synthetic one.
            for kind, question, answer, concept_name in cards:
                cur.execute(
                    "select first_taught_chunk_id from concepts where id = %s",
                    (concept_ids[concept_name],),
                )
                card_chunk_id = cur.fetchone()[0]
                cur.execute(
                    "insert into flashcards (chunk_id, kind, question, answer, "
                    "model, prompt_version) values (%s, %s, %s, %s, %s, %s) "
                    "returning id",
                    (
                        card_chunk_id,
                        kind,
                        question,
                        answer,
                        DEMO_MODEL,
                        DEMO_PROMPT_VERSION,
                    ),
                )
                card_id = cur.fetchone()[0]
                cur.execute(
                    "insert into flashcard_concepts (flashcard_id, concept_id) "
                    "values (%s, %s)",
                    (card_id, concept_ids[concept_name]),
                )
                card_count += 1

            # Within-trail spine: each waypoint requires the one before it.
            if ordinal > 0:
                cur.execute(
                    "insert into stage_prereqs (stage_id, prerequisite_stage_id) "
                    "values (%s, %s)",
                    (stage_ids[ordinal], stage_ids[ordinal - 1]),
                )

    return stage_ids, concept_ids, concept_count, card_count


def seed_demo_graph(conn: psycopg.Connection) -> SeedGraphResult:
    """Write the demo graph. Idempotent -- replaces the demo generation."""
    _clear_demo_generation(conn)

    prereq_work = _work_id(conn, PREREQUISITE_WORK)
    primary_work = _work_id(conn, PRIMARY_WORK)

    prereq_stages, prereq_concepts, prereq_n, prereq_cards = _seed_trail(
        conn, prereq_work, "computer-systems", _PREREQUISITE_WAYPOINTS
    )
    primary_stages, primary_concepts, primary_n, primary_cards = _seed_trail(
        conn, primary_work, "efficient-programs", _PRIMARY_WAYPOINTS
    )

    with conn.cursor() as cur:
        # THE DETOUR. Sharing Data Between Threads (waypoint 3 of the primary
        # trail) requires The Memory Hierarchy from the other work, because
        # false sharing is a spatial-locality phenomenon. This single row is
        # what makes the off-trail spur real, and it is the only cross-work
        # prerequisite in the fixture -- test_there_is_exactly_one_cross_work
        # _prerequisite asserts that.
        cur.execute(
            "insert into stage_prereqs (stage_id, prerequisite_stage_id) "
            "values (%s, %s)",
            (primary_stages[2], prereq_stages[0]),
        )

        # The concept-level edge the stage prerequisite is derived from. Stage 9
        # of the real pipeline derives stage_prereqs from these; the fixture
        # writes both so the shapes match.
        cur.execute(
            "insert into concept_edges (prerequisite_id, dependent_id, "
            "confidence, source) values (%s, %s, 0.95, 'manual')",
            (prereq_concepts["spatial locality"], primary_concepts["false sharing"]),
        )

    return SeedGraphResult(
        works=2,
        stages=len(prereq_stages) + len(primary_stages),
        concepts=prereq_n + primary_n,
        flashcards=prereq_cards + primary_cards,
    )
```

- [x] **Step 4: Run the tests to verify they pass**

Run: `cd pipeline && uv run pytest tests/test_seed_graph.py -v`
Expected: PASS, all six tests.

- [x] **Step 5: Add the CLI command**

In `pipeline/src/kb/cli.py`, add after the existing `seed` command:

```python
@app.command("seed-graph")
def seed_graph() -> None:
    """Seed a demo knowledge graph for frontend development.

    Requires `kb seed` to have run first — it looks up works by title.
    """
    from kb.seed_graph import seed_demo_graph

    with connect() as conn:
        result = seed_demo_graph(conn)
        conn.commit()
    typer.echo(
        f"seeded {result.stages} waypoints across {result.works} trails "
        f"({result.concepts} concepts, {result.flashcards} cards)"
    )
```

- [x] **Step 6: Run it end to end against the local database**

```bash
cd pipeline && uv run kb seed && uv run kb seed-graph
```
Expected: `seeded 39 works` (or the catalogue count), then
`seeded 4 waypoints across 2 trails (11 concepts, 12 cards)`.

Run it a second time. Expected: identical output, no duplicate-key error.

- [x] **Step 7: Run the full pipeline suite**

Run: `cd pipeline && uv run pytest -v`
Expected: PASS.

- [x] **Step 8: Commit**

```bash
git add pipeline/src/kb/seed_graph.py pipeline/tests/test_seed_graph.py \
        pipeline/src/kb/cli.py
git commit -m "feat(pipeline): seed a demo knowledge graph

Four waypoints across two real catalogue works, with one genuine
cross-work prerequisite -- Computer Systems teaches spatial locality,
which false sharing in Efficient Programs depends on. That single
stage_prereqs row is what makes the detour spur renderable.

Idempotent and scoped to resolution_version demo-seed-v1, so it can
never clobber real extracted rows."
```

---

### Task 4: Next.js scaffold and design tokens

Builds the Erin app shell. `src/` is empty after Task 2; this fills it.

**Files:**
- Create: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/styles/tokens.css`
- Create: `next.config.ts`, `vitest.config.ts`, `.eslintrc.json`
- Modify: `package.json`, `tsconfig.json`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: a running Next.js 15 App Router app on `localhost:3000`. CSS custom properties named exactly as in `src/styles/tokens.css` below — later tasks reference these names and must not invent new ones. npm scripts `dev`, `build`, `test`, `lint`, `db:types`.

- [x] **Step 1: Install dependencies**

```bash
npm install next@15 react@19 react-dom@19
npm install -D @types/react @types/react-dom eslint eslint-config-next \
  vitest @vitejs/plugin-react jsdom @testing-library/react \
  @testing-library/jest-dom server-only
```

- [x] **Step 2: Configure package.json scripts**

Replace the `scripts` block in `package.json`:

```json
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:types": "supabase gen types typescript --local > src/db/types.generated.ts"
  },
```

- [x] **Step 3: Write the design tokens**

Create `src/styles/tokens.css`. These names are the contract for every later task — no component may hard-code a colour or a spacing value.

```css
/* The Erin design tokens. The single source of colour, type and spacing.
 *
 * Dark-first, ink-and-paper, with warm earned-progress accents.
 *
 * Usage rule: amber is the "you are making progress" colour and must stay
 * scarce -- streaks, the active waypoint, the stamp itself. Jade appears only
 * at confirmed mastery. Coral is feedback, never punishment. A UI where amber
 * is everywhere has no way left to say "here". */

:root {
  /* --- colour ------------------------------------------------------ */
  --ink-950: #12121b;   /* page background — deep ink navy, not pure black */
  --ink-800: #1c1c2a;   /* card and surface background */
  --ink-600: #33334a;   /* borders, dividers, locked states */
  --paper-100: #f3efe7; /* primary text — warm off-white, not stark white */
  --paper-400: #a8a3b5; /* secondary and muted text */

  --amber-500: #f0a93a; /* streaks, XP, active waypoint, stamp ink */
  --jade-500: #2fd3a3;  /* mastery, correct — sparing, feels earned */
  --coral-500: #ff6b5b; /* needs work — warm, not alarming */

  /* --- type -------------------------------------------------------- */
  --font-display: var(--font-grotesk), system-ui, sans-serif;
  --font-mono: var(--font-mono-face), ui-monospace, monospace;

  --text-display: 2rem;   /* 32/40 700 -1% — waypoint titles, screen headers */
  --text-heading: 1.375rem; /* 22/28 600 — section headers */
  --text-body: 1rem;      /* 16/24 400 — prose, prompts */
  --text-caption: 0.8125rem; /* 13/18 500 +2% — labels, timestamps */
  --text-data: 1.25rem;   /* 20/24 500 mono — measured progress only */

  --leading-display: 2.5rem;
  --leading-heading: 1.75rem;
  --leading-body: 1.5rem;
  --leading-caption: 1.125rem;
  --leading-data: 1.5rem;

  /* --- spacing (4px base) ------------------------------------------ */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
  --space-12: 3rem;
  --space-16: 4rem;

  /* --- motion ------------------------------------------------------ */
  --stamp-duration: 180ms;
  --settle-duration: 220ms;
  --ease-settle: cubic-bezier(0.2, 0.8, 0.3, 1);
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --stamp-duration: 1ms;
    --settle-duration: 1ms;
  }
}
```

- [x] **Step 4: Write the global stylesheet**

Create `src/app/globals.css`:

```css
@import "../styles/tokens.css";

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
}

body {
  background: var(--ink-950);
  color: var(--paper-100);
  font-family: var(--font-display);
  font-size: var(--text-body);
  line-height: var(--leading-body);
  -webkit-font-smoothing: antialiased;
}

h1 {
  font-size: var(--text-display);
  line-height: var(--leading-display);
  font-weight: 700;
  letter-spacing: -0.01em;
  margin: 0;
}

h2 {
  font-size: var(--text-heading);
  line-height: var(--leading-heading);
  font-weight: 600;
  margin: 0;
}

/* Mono is reserved for measured progress -- counts, scores, timestamps.
 * It is the signature typographic move: it makes progress read as data you
 * earned rather than decoration. Applying it to ordinary prose destroys that. */
.data {
  font-family: var(--font-mono);
  font-size: var(--text-data);
  line-height: var(--leading-data);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

a {
  color: inherit;
  text-decoration: none;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 1ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 1ms !important;
  }
}
```

- [x] **Step 5: Write the root layout**

Create `src/app/layout.tsx`. Fonts are self-hosted by `next/font` — no runtime network request, which matters because the design system's type is load-bearing and a FOUT would show the wrong face during the stamp.

```tsx
import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const grotesk = Inter({
  subsets: ['latin'],
  variable: '--font-grotesk',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono-face',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Erin',
  description: 'A field journal of your learning expedition.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${grotesk.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
```

- [x] **Step 6: Write a placeholder home page**

Create `src/app/page.tsx`. Task 7 replaces this with the real Log.

```tsx
export default function Home() {
  return (
    <main>
      <h1>Erin</h1>
    </main>
  );
}
```

- [x] **Step 7: Configure TypeScript, Next and Vitest**

Replace `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules", "pipeline"]
}
```

Create `next.config.ts`:

```ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {};

export default nextConfig;
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
```

Create `.eslintrc.json`.

**Why this guards the secret's name, not the module's path.** An earlier draft restricted imports of `@/db/server`. That was wrong: it blocks every importer, including the Server Components in Tasks 7 and 8 that legitimately need `getDb()`. ESLint cannot tell a Server Component from a client one — but `server-only` can, and it fails the **build** rather than the lint, which is the stronger guard. So the module path is left alone and the rule targets the thing that actually must not leak: the key's identifier.

```json
{
  "extends": "next/core-web-vitals",
  "rules": {
    "no-restricted-properties": [
      "error",
      {
        "object": "process",
        "property": "env",
        "message": "Read SUPABASE_SERVICE_ROLE_KEY only in src/db/server.ts, which is marked server-only. Anywhere else risks inlining the key into the client bundle."
      }
    ]
  },
  "overrides": [
    {
      "files": ["src/db/server.ts"],
      "rules": { "no-restricted-properties": "off" }
    }
  ]
}
```

If `next lint` on your installed version requires flat config (`eslint.config.mjs`) instead, translate the same rule and override into that format — the behaviour is what matters, not the file name.

- [x] **Step 8: Verify the app builds and runs**

Run: `npm run build`
Expected: a successful production build with no type errors.

Run: `npm run dev`, then open `http://localhost:3000`.
Expected: the heading "Erin" in warm off-white on deep ink navy. Confirm in DevTools that `body` computes to `background-color: rgb(18, 18, 27)`. Stop the dev server.

- [x] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(web): scaffold the Erin Next.js app with design tokens

Next 15 App Router, self-hosted Inter and JetBrains Mono via next/font.
tokens.css is the single source of colour, type and spacing -- no
component may hard-code either. The mono face is reserved for measured
progress, which is the design system's signature move.

An eslint no-restricted-imports rule guards @/db/server so the
service-role key cannot reach a client component by accident."
```

---

### Task 5: Typed, server-only database access

The one module that holds the service-role key, and the generated types that make "Postgres is the interface" compile-time enforced.

**Files:**
- Create: `src/db/server.ts`, `src/db/learner.ts`, `src/lib/constants.ts`
- Create: `src/db/types.generated.ts` (generated, checked in)
- Modify: `.env.example`

**Interfaces:**
- Consumes: the schema from Task 1.
- Produces: `getDb(): SupabaseClient<Database>` from `@/db/server`. `DEMO_LEARNER_ID: string` from `@/db/learner`. `MASTERY_THRESHOLD: number` from `@/lib/constants`. Type `Database` from `@/db/types.generated`.

- [x] **Step 1: Install the Supabase client**

```bash
npm install @supabase/supabase-js
```

- [x] **Step 2: Generate the database types**

With local Supabase running and the Task 1 migration applied:

```bash
mkdir -p src/db
npm run db:types
```
Expected: `src/db/types.generated.ts` is written and contains a `Database` type with a `public.Tables` entry for `concepts`, `stages`, `stage_prereqs` and `concept_mastery`.

If the command errors, ensure `supabase status` reports the local stack as running.

- [x] **Step 3: Write the shared constants**

Create `src/lib/constants.ts`:

```ts
/**
 * A concept counts as mastered at or above this level.
 *
 * ONE constant, deliberately. It is read by readiness (which unlocks
 * waypoints) and by stamping (which awards them). If those two drifted apart,
 * a waypoint could unlock at a standard it then refuses to stamp you at, and
 * the trail would be quietly lying about what it wants.
 *
 * The value is a guess pending real notes -- see spec §12 item 3.
 */
export const MASTERY_THRESHOLD = 0.7;
```

- [x] **Step 4: Write the learner constant**

Create `src/db/learner.ts`:

```ts
/**
 * Erin is single-player. There is no auth, so there is one learner.
 *
 * This constant is the entire user model. When accounts arrive it is deleted
 * and every read of it becomes a session lookup -- which is exactly one
 * grep away, by design.
 */
export const DEMO_LEARNER_ID = '00000000-0000-4000-8000-000000000001';
```

- [x] **Step 5: Write the server-only database client**

Create `src/db/server.ts`:

```ts
import 'server-only';

import { createClient } from '@supabase/supabase-js';

import type { Database } from './types.generated';

/**
 * The only module that holds the service-role key.
 *
 * RLS is enabled with no policies, so anon and authenticated are denied
 * everything -- see supabase/migrations/20260805000004_enable_rls.sql. The
 * service-role key bypasses RLS, which is why it must never reach a browser.
 *
 * Two guards, because a convention is not a guard:
 *   1. `import 'server-only'` -- a client component importing this fails the
 *      build, not at runtime in front of a user.
 *   2. An eslint no-restricted-properties rule confining `process.env` reads
 *      to this file, so the key's NAME cannot appear anywhere bundleable.
 *
 * When auth arrives, this file switches to the anon key plus RLS policies and
 * nothing else in the app changes.
 */
let client: ReturnType<typeof createClient<Database>> | null = null;

export function getDb() {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. ' +
        'For local development, take them from `supabase status`. ' +
        'See .env.example.',
    );
  }

  client = createClient<Database>(url, key, {
    auth: { persistSession: false },
  });
  return client;
}
```

- [x] **Step 6: Document the environment variables**

Append to `.env.example`:

```
# --- Erin web app (Next.js) ---
# Server-side only. The service-role key bypasses Row Level Security and must
# never be exposed to a browser -- note the deliberate absence of a
# NEXT_PUBLIC_ prefix, which would inline it into the client bundle.
# Local values come from `supabase status`.
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SERVICE_ROLE_KEY=
```

- [x] **Step 7: Verify it compiles and the guard works**

Run: `npm run build`
Expected: PASS.

Now prove the guard. Temporarily add `'use client';` as the first line of `src/app/page.tsx` and add `import { getDb } from '@/db/server';` beneath it, then run `npm run build`.
Expected: FAIL, with an error naming `server-only`.

**Revert both edits** before continuing.

- [x] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(web): typed server-only database access

getDb() is the only holder of the service-role key, guarded by both the
server-only package and an eslint rule. Types are generated from the
live schema and checked in, so a migration that breaks the app fails at
compile time rather than in a component.

MASTERY_THRESHOLD is one shared constant: readiness and stamping must
never drift apart, or a waypoint could unlock at a standard it then
refuses to stamp."
```

---

### Task 6: Readiness and trail layout

The two pure functions the trail is built from. No React, no database, no async — which is why they can be tested exhaustively and cheaply. These are also the most likely things in the plan to be subtly wrong.

**Files:**
- Create: `src/lib/readiness.ts`, `src/lib/trailLayout.ts`
- Create: `tests/lib/readiness.test.ts`, `tests/lib/trailLayout.test.ts`

**Interfaces:**
- Consumes: `MASTERY_THRESHOLD` from `@/lib/constants`.
- Produces:
  - `type WaypointState = 'stamped' | 'active' | 'available' | 'locked'`
  - `interface WaypointInput { id: string; ordinal: number; title: string; conceptIds: string[]; prerequisiteStageIds: string[]; }`
  - `interface ResolvedWaypoint extends WaypointInput { state: WaypointState; readiness: number; missingConceptIds: string[]; }`
  - `resolveTrail(waypoints: WaypointInput[], masteryByConceptId: Record<string, number>, prerequisiteConceptIdsByStageId: Record<string, string[]>): ResolvedWaypoint[]`
  - `isMastered(level: number | undefined): boolean`
  - `interface LaidOutTrail { nodes: LaidOutNode[]; spurs: LaidOutSpur[]; height: number; }`
  - `interface LaidOutNode { waypointId: string; x: number; y: number; }`
  - `interface LaidOutSpur { fromWaypointId: string; toWaypointId: string; x: number; y: number; }`
  - `layoutTrail(waypoints: ResolvedWaypoint[], offTrailPrereqs: Record<string, string[]>): LaidOutTrail`

- [x] **Step 1: Write the failing readiness tests**

Create `tests/lib/readiness.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { resolveTrail, isMastered } from '@/lib/readiness';
import { MASTERY_THRESHOLD } from '@/lib/constants';

const wp = (ordinal: number, prereqs: string[] = []) => ({
  id: `w${ordinal}`,
  ordinal,
  title: `Waypoint ${ordinal}`,
  conceptIds: [`c${ordinal}`],
  prerequisiteStageIds: prereqs,
});

describe('isMastered', () => {
  it('is true exactly at the threshold', () => {
    expect(isMastered(MASTERY_THRESHOLD)).toBe(true);
  });

  it('is false just below the threshold', () => {
    expect(isMastered(MASTERY_THRESHOLD - 0.001)).toBe(false);
  });

  it('treats an absent level as unmastered rather than throwing', () => {
    expect(isMastered(undefined)).toBe(false);
  });
});

describe('resolveTrail', () => {
  it('marks a waypoint with no prerequisites as ready', () => {
    const [first] = resolveTrail([wp(0)], {}, { w0: [] });
    expect(first.readiness).toBe(1);
    expect(first.state).toBe('active');
  });

  it('locks a waypoint whose prerequisite concepts are unmastered', () => {
    const result = resolveTrail([wp(0), wp(1, ['w0'])], {}, { w0: [], w1: ['c0'] });
    expect(result[1].state).toBe('locked');
    expect(result[1].readiness).toBe(0);
    expect(result[1].missingConceptIds).toEqual(['c0']);
  });

  it('reports partial readiness as a ratio', () => {
    const result = resolveTrail(
      [wp(0), { ...wp(1, ['w0']), id: 'w1' }],
      { a: 1, b: 0 },
      { w0: [], w1: ['a', 'b', 'c'] },
    );
    expect(result[1].readiness).toBeCloseTo(1 / 3);
    expect(result[1].missingConceptIds).toEqual(['b', 'c']);
  });

  it('marks a waypoint stamped when all its own concepts are mastered', () => {
    const [first] = resolveTrail([wp(0)], { c0: 0.9 }, { w0: [] });
    expect(first.state).toBe('stamped');
  });

  it('makes exactly one ready waypoint active, the lowest unstamped ordinal', () => {
    // Both w1 and w2 are ready. Only the lower ordinal pulses.
    const result = resolveTrail(
      [wp(0), wp(1), wp(2)],
      { c0: 0.9 },
      { w0: [], w1: [], w2: [] },
    );
    expect(result.map((w) => w.state)).toEqual(['stamped', 'active', 'available']);
  });

  it('does not resurrect an active state once every waypoint is stamped', () => {
    const result = resolveTrail(
      [wp(0), wp(1)],
      { c0: 0.9, c1: 0.9 },
      { w0: [], w1: [] },
    );
    expect(result.map((w) => w.state)).toEqual(['stamped', 'stamped']);
  });

  it('treats a waypoint that teaches nothing as stamped, not permanently active', () => {
    // A stage with no concepts cannot be failed, so it cannot block the trail.
    // Returning "active" here would strand the learner on a waypoint with
    // nothing to demonstrate.
    const empty = { ...wp(0), conceptIds: [] };
    const [only] = resolveTrail([empty], {}, { w0: [] });
    expect(only.state).toBe('stamped');
  });

  it('returns waypoints in ordinal order regardless of input order', () => {
    const result = resolveTrail([wp(2), wp(0), wp(1)], {}, { w0: [], w1: [], w2: [] });
    expect(result.map((w) => w.ordinal)).toEqual([0, 1, 2]);
  });
});
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `npm test -- tests/lib/readiness.test.ts`
Expected: FAIL — cannot resolve `@/lib/readiness`.

- [x] **Step 3: Implement readiness**

Create `src/lib/readiness.ts`:

```ts
import { MASTERY_THRESHOLD } from './constants';

export type WaypointState = 'stamped' | 'active' | 'available' | 'locked';

export interface WaypointInput {
  id: string;
  ordinal: number;
  title: string;
  /** Concepts this waypoint teaches — from stage_concepts. */
  conceptIds: string[];
  /** Waypoints this one requires — from stage_prereqs. */
  prerequisiteStageIds: string[];
}

export interface ResolvedWaypoint extends WaypointInput {
  state: WaypointState;
  /** |mastered ∩ prerequisites| / |prerequisites|, or 1 when there are none. */
  readiness: number;
  missingConceptIds: string[];
}

export function isMastered(level: number | undefined): boolean {
  return level !== undefined && level >= MASTERY_THRESHOLD;
}

/**
 * Resolve every waypoint on a trail into a renderable state.
 *
 * Readiness is v0 spec §5:
 *   readiness = |mastered ∩ prerequisites| / |prerequisites|
 *
 * Exactly one waypoint per trail is 'active'. Several can be ready at once,
 * but the amber pulse means "resume here" and must be unambiguous — so the
 * lowest-ordinal unstamped ready waypoint takes it and the rest are
 * 'available'.
 *
 * @param waypoints                        the trail's stages, any order
 * @param masteryByConceptId               concept_mastery.level, keyed by concept
 * @param prerequisiteConceptIdsByStageId  the concepts each waypoint requires,
 *                                         accumulated from its prerequisite
 *                                         stages' stage_concepts
 */
export function resolveTrail(
  waypoints: WaypointInput[],
  masteryByConceptId: Record<string, number>,
  prerequisiteConceptIdsByStageId: Record<string, string[]>,
): ResolvedWaypoint[] {
  const ordered = [...waypoints].sort((a, b) => a.ordinal - b.ordinal);

  const resolved = ordered.map((waypoint) => {
    const required = prerequisiteConceptIdsByStageId[waypoint.id] ?? [];
    const missing = required.filter((id) => !isMastered(masteryByConceptId[id]));
    const readiness =
      required.length === 0 ? 1 : (required.length - missing.length) / required.length;

    // A waypoint teaching nothing is stamped, not active. There is nothing to
    // demonstrate, so leaving it active would strand the learner on it forever.
    const stamped =
      waypoint.conceptIds.length === 0 ||
      waypoint.conceptIds.every((id) => isMastered(masteryByConceptId[id]));

    return {
      ...waypoint,
      readiness,
      missingConceptIds: missing,
      state: (stamped
        ? 'stamped'
        : readiness === 1
          ? 'available'
          : 'locked') as WaypointState,
    };
  });

  const resumeAt = resolved.findIndex((w) => w.state === 'available');
  if (resumeAt !== -1) resolved[resumeAt].state = 'active';

  return resolved;
}
```

- [x] **Step 4: Run the tests to verify they pass**

Run: `npm test -- tests/lib/readiness.test.ts`
Expected: PASS, all eleven tests.

- [x] **Step 5: Write the failing layout tests**

Create `tests/lib/trailLayout.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { layoutTrail, SPINE_X, ROW_HEIGHT, SPUR_X_OFFSET } from '@/lib/trailLayout';
import type { ResolvedWaypoint } from '@/lib/readiness';

const resolved = (ordinal: number): ResolvedWaypoint => ({
  id: `w${ordinal}`,
  ordinal,
  title: `Waypoint ${ordinal}`,
  conceptIds: [],
  prerequisiteStageIds: [],
  state: 'locked',
  readiness: 0,
  missingConceptIds: [],
});

describe('layoutTrail', () => {
  it('stacks waypoints on the spine in ordinal order', () => {
    const { nodes } = layoutTrail([resolved(0), resolved(1)], {});
    expect(nodes.map((n) => n.x)).toEqual([SPINE_X, SPINE_X]);
    expect(nodes[0].y - nodes[1].y).toBe(ROW_HEIGHT);
  });

  it('places the highest ordinal at the top', () => {
    // The trail is walked upward: waypoint 1 sits at the bottom, like a
    // route climbing a contour map.
    const { nodes } = layoutTrail([resolved(0), resolved(1)], {});
    const first = nodes.find((n) => n.waypointId === 'w0')!;
    const second = nodes.find((n) => n.waypointId === 'w1')!;
    expect(second.y).toBeLessThan(first.y);
  });

  it('emits no spurs when there are no off-trail prerequisites', () => {
    const { spurs } = layoutTrail([resolved(0), resolved(1)], {});
    expect(spurs).toEqual([]);
  });

  it('offsets a spur to the right of the spine, level with its waypoint', () => {
    const { nodes, spurs } = layoutTrail([resolved(0), resolved(1)], {
      w1: ['other-stage'],
    });
    expect(spurs).toHaveLength(1);
    expect(spurs[0].fromWaypointId).toBe('w1');
    expect(spurs[0].toWaypointId).toBe('other-stage');
    expect(spurs[0].x).toBe(SPINE_X + SPUR_X_OFFSET);
    expect(spurs[0].y).toBe(nodes.find((n) => n.waypointId === 'w1')!.y);
  });

  it('stacks multiple spurs on one waypoint so they cannot overlap', () => {
    const { spurs } = layoutTrail([resolved(0)], { w0: ['a', 'b'] });
    expect(spurs).toHaveLength(2);
    expect(spurs[0].y).not.toBe(spurs[1].y);
  });

  it('ignores off-trail prerequisites for waypoints not on this trail', () => {
    const { spurs } = layoutTrail([resolved(0)], { 'not-here': ['a'] });
    expect(spurs).toEqual([]);
  });
});
```

- [x] **Step 6: Run the tests to verify they fail**

Run: `npm test -- tests/lib/trailLayout.test.ts`
Expected: FAIL — cannot resolve `@/lib/trailLayout`.

- [x] **Step 7: Implement the layout**

Create `src/lib/trailLayout.ts`:

```ts
import type { ResolvedWaypoint } from './readiness';

/** Geometry constants. Exported so tests assert against them, never literals. */
export const SPINE_X = 120;
export const ROW_HEIGHT = 140;
export const SPUR_X_OFFSET = 96;
export const SPUR_ROW_HEIGHT = 44;
export const TOP_PADDING = 80;

export interface LaidOutNode {
  waypointId: string;
  x: number;
  y: number;
}

export interface LaidOutSpur {
  fromWaypointId: string;
  /** The off-trail stage this detour leads to. */
  toWaypointId: string;
  x: number;
  y: number;
}

export interface LaidOutTrail {
  nodes: LaidOutNode[];
  spurs: LaidOutSpur[];
  height: number;
}

/**
 * Position a trail's waypoints and detour spurs.
 *
 * The trail is walked upward — waypoint 1 sits at the bottom and later
 * waypoints climb, like a route on a contour map. So a higher ordinal gets a
 * SMALLER y.
 *
 * Pure geometry: no React, no DOM, no database. That is what makes the spur
 * placement — the one piece of the design that cannot be eyeballed from a
 * screenshot — testable at all.
 *
 * @param waypoints        resolved waypoints, any order
 * @param offTrailPrereqs  cross-work prerequisite stage ids, keyed by the
 *                         waypoint on THIS trail that requires them
 */
export function layoutTrail(
  waypoints: ResolvedWaypoint[],
  offTrailPrereqs: Record<string, string[]>,
): LaidOutTrail {
  const ordered = [...waypoints].sort((a, b) => a.ordinal - b.ordinal);
  const lastIndex = ordered.length - 1;

  const nodes: LaidOutNode[] = ordered.map((waypoint, index) => ({
    waypointId: waypoint.id,
    x: SPINE_X,
    y: TOP_PADDING + (lastIndex - index) * ROW_HEIGHT,
  }));

  const yById = new Map(nodes.map((node) => [node.waypointId, node.y]));

  const spurs: LaidOutSpur[] = [];
  for (const waypoint of ordered) {
    const targets = offTrailPrereqs[waypoint.id] ?? [];
    targets.forEach((target, index) => {
      spurs.push({
        fromWaypointId: waypoint.id,
        toWaypointId: target,
        x: SPINE_X + SPUR_X_OFFSET,
        // Stack multiple spurs so two detours off one waypoint cannot overlap.
        y: yById.get(waypoint.id)! + index * SPUR_ROW_HEIGHT,
      });
    });
  }

  return {
    nodes,
    spurs,
    height: TOP_PADDING * 2 + lastIndex * ROW_HEIGHT,
  };
}
```

- [x] **Step 8: Run both test files to verify they pass**

Run: `npm test`
Expected: PASS, 17 tests.

- [x] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(web): readiness and trail layout as pure functions

Both are pure -- no React, no database, no async -- which is what makes
the spur placement and the active/available distinction testable at all.

Two rules worth naming: exactly one waypoint per trail is active (the
lowest-ordinal ready one), because the amber pulse means 'resume here';
and a waypoint that teaches nothing is stamped rather than active, so it
cannot strand a learner on a stage with nothing to demonstrate."
```

---

### Task 7: The Log and the library

Two screens reading real rows. The first proof that the whole chain — migration, seed, server client, generated types — works end to end.

**Files:**
- Create: `src/db/queries/trails.ts`
- Modify: `src/app/page.tsx`
- Create: `src/app/library/page.tsx`
- Create: `src/app/page.module.css`, `src/app/library/library.module.css`

**Interfaces:**
- Consumes: `getDb()` from `@/db/server`, `DEMO_LEARNER_ID` from `@/db/learner`.
- Produces:
  - `interface TrailSummary { workId: string; title: string; authors: string[]; waypointCount: number; stampedCount: number; }`
  - `listTrailsInProgress(): Promise<TrailSummary[]>` — trails with at least one waypoint
  - `interface CatalogueEntry { workId: string; title: string; authors: string[]; subjects: string[]; hasTrail: boolean; }`
  - `listCatalogue(): Promise<CatalogueEntry[]>`

- [x] **Step 1: Write the queries**

**Note on database grants.** This is the first code in the project to read a table through PostgREST
with the service-role key, rather than through `postgres` (migrations, the Python pipeline) — and
those bypass grants entirely. `service_role` bypasses *row-level* security but holds no *table-level*
privileges, and this Supabase CLI's default does not grant them on new tables, so every query returns
`42501`. A migration (`20260806000002_grant_service_role.sql`) grants `select` on all tables in
`public` to `service_role`, plus an `alter default privileges` clause so the next new table does not
silently reopen the hole. DML is deliberately withheld until the migration that introduces the first
write path. `anon` and `authenticated` are untouched and stay at deny-all.

**Note on nested selects.** `supabase-js` types an embedded to-one relationship
(`documents!inner(...)`) as an object in recent versions, but has historically typed it as an
array. If `npm run build` reports that `stage.documents` is an array, the generated types
disagree with the runtime shape for your version — index it (`stage.documents[0]`) or normalise
once at the top of the function. Do not silence it with `any`; the whole point of the generated
types is that this mismatch is visible.

Create `src/db/queries/trails.ts`:

```ts
import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import { MASTERY_THRESHOLD } from '@/lib/constants';

export interface TrailSummary {
  workId: string;
  title: string;
  authors: string[];
  waypointCount: number;
  stampedCount: number;
}

export interface CatalogueEntry {
  workId: string;
  title: string;
  authors: string[];
  subjects: string[];
  /** False for catalogue entries with no ingested document — most of them. */
  hasTrail: boolean;
}

/**
 * Every work that has at least one waypoint, with its stamped count.
 *
 * A work with no waypoints is a catalogue entry, not a trail — 36 of the 39
 * seeded works are in that state — so the Log would be nothing but dead
 * entries if this did not filter.
 */
export async function listTrailsInProgress(): Promise<TrailSummary[]> {
  const db = getDb();

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('id, documents!inner(work_id, works!inner(id, title, authors))');
  if (stagesError) throw stagesError;

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level')
    .eq('user_id', DEMO_LEARNER_ID)
    .gte('level', MASTERY_THRESHOLD);
  if (masteryError) throw masteryError;

  const { data: stageConcepts, error: conceptsError } = await db
    .from('stage_concepts')
    .select('stage_id, concept_id');
  if (conceptsError) throw conceptsError;

  const masteredConcepts = new Set(mastery.map((row) => row.concept_id));
  const conceptsByStage = new Map<string, string[]>();
  for (const row of stageConcepts) {
    const list = conceptsByStage.get(row.stage_id) ?? [];
    list.push(row.concept_id);
    conceptsByStage.set(row.stage_id, list);
  }

  const byWork = new Map<string, TrailSummary>();
  for (const stage of stages) {
    const work = stage.documents.works;
    const summary = byWork.get(work.id) ?? {
      workId: work.id,
      title: work.title,
      authors: work.authors,
      waypointCount: 0,
      stampedCount: 0,
    };

    summary.waypointCount += 1;

    const concepts = conceptsByStage.get(stage.id) ?? [];
    // A waypoint teaching nothing counts as stamped, matching resolveTrail.
    if (concepts.every((id) => masteredConcepts.has(id))) {
      summary.stampedCount += 1;
    }

    byWork.set(work.id, summary);
  }

  return [...byWork.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** Every work in the catalogue, flagged with whether it has a walkable trail. */
export async function listCatalogue(): Promise<CatalogueEntry[]> {
  const db = getDb();

  const { data: works, error: worksError } = await db
    .from('works')
    .select('id, title, authors, subjects')
    .order('title');
  if (worksError) throw worksError;

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('documents!inner(work_id)');
  if (stagesError) throw stagesError;

  const withTrail = new Set(
    stages.map((stage) => stage.documents.work_id).filter((id): id is string => !!id),
  );

  return works.map((work) => ({
    workId: work.id,
    title: work.title,
    authors: work.authors,
    subjects: work.subjects,
    hasTrail: withTrail.has(work.id),
  }));
}
```

- [x] **Step 2: Write the Log**

Replace `src/app/page.tsx`.

**Every page that reads the database must declare `export const dynamic = 'force-dynamic'`.**
Without it Next.js tries to prerender the route at build time, which calls `getDb()` — so
`npm run build` either fails with no database configured (which is exactly the state CI is in) or
silently bakes development data into the bundle. There is no ISR story here: the Log reflects
mastery that changes as you use the app.

```tsx
import Link from 'next/link';

import { listTrailsInProgress } from '@/db/queries/trails';

import styles from './page.module.css';

// Reads the database per request — never prerender. See the note above.
export const dynamic = 'force-dynamic';

export default async function Log() {
  const trails = await listTrailsInProgress();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>The Log</h1>
        <Link href="/library" className={styles.libraryLink}>
          Library
        </Link>
      </header>

      {trails.length === 0 ? (
        <p className={styles.empty}>
          No trails yet. Ingest a source to open one.
        </p>
      ) : (
        <ul className={styles.trails}>
          {trails.map((trail) => (
            <li key={trail.workId}>
              <Link href={`/trail/${trail.workId}`} className={styles.trail}>
                <span className={styles.title}>{trail.title}</span>
                <span className={styles.authors}>{trail.authors.join(', ')}</span>
                <span className="data">
                  {trail.stampedCount}/{trail.waypointCount}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
```

Create `src/app/page.module.css`:

```css
.main {
  max-width: 42rem;
  margin: 0 auto;
  padding: var(--space-12) var(--space-6);
}

.header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--space-8);
}

.libraryLink {
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  color: var(--paper-400);
}

.libraryLink:hover {
  color: var(--paper-100);
}

.empty {
  color: var(--paper-400);
}

.trails {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.trail {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-1) var(--space-4);
  padding: var(--space-4);
  background: var(--ink-800);
  border: 1px solid var(--ink-600);
  border-radius: var(--space-2);
  transition: border-color var(--settle-duration) var(--ease-settle);
}

.trail:hover {
  border-color: var(--amber-500);
}

.title {
  font-size: var(--text-heading);
  line-height: var(--leading-heading);
  font-weight: 600;
}

.authors {
  grid-column: 1;
  font-size: var(--text-caption);
  color: var(--paper-400);
}

/* The count is measured progress, so it takes the mono face and spans both
 * rows — it reads as data you earned, not as a label.
 *
 * `:global()` is required. `.data` is declared in globals.css and applied as a
 * plain string in the TSX; without :global, CSS Modules hashes this selector
 * into `.page_data__xxxx`, which is never emitted onto any element — so the
 * rule compiles, ships, and silently matches nothing. */
.trail :global(.data) {
  grid-column: 2;
  grid-row: 1 / span 2;
  align-self: center;
  color: var(--amber-500);
}
```

- [x] **Step 3: Write the library**

Create `src/app/library/page.tsx`:

```tsx
import Link from 'next/link';

import { listCatalogue } from '@/db/queries/trails';

import styles from './library.module.css';

export const dynamic = 'force-dynamic';

export default async function Library() {
  const entries = await listCatalogue();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>Library</h1>
        <Link href="/" className={styles.back}>
          The Log
        </Link>
      </header>

      <ul className={styles.entries}>
        {entries.map((entry) => (
          <li key={entry.workId} className={styles.entry}>
            {entry.hasTrail ? (
              <Link href={`/trail/${entry.workId}`} className={styles.open}>
                {entry.title}
              </Link>
            ) : (
              <span className={styles.unopened}>{entry.title}</span>
            )}
            <span className={styles.authors}>{entry.authors.join(', ')}</span>
            {!entry.hasTrail && (
              <span className={styles.note}>Not yet ingested</span>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
```

Create `src/app/library/library.module.css`:

```css
.main {
  max-width: 42rem;
  margin: 0 auto;
  padding: var(--space-12) var(--space-6);
}

.header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--space-8);
}

.back {
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  color: var(--paper-400);
}

.entries {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.entry {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--ink-600);
}

.open {
  font-weight: 600;
}

.open:hover {
  color: var(--amber-500);
}

/* An unopened work is not a failure state — it is a book waiting. It reads
 * muted rather than struck through or greyed to unreadability. */
.unopened {
  color: var(--paper-400);
}

.authors {
  font-size: var(--text-caption);
  color: var(--paper-400);
}

.note {
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  color: var(--ink-600);
}
```

- [x] **Step 4: Verify against the real database**

Ensure the environment is ready:
```bash
supabase status            # must be running
cd pipeline && uv run kb seed && uv run kb seed-graph && cd ..
```

Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` from `supabase status`, then:
```bash
npm run dev
```

Open `http://localhost:3000`.
Expected: two trails — *Computer Systems: A Programmer's Perspective (2nd Edition)* showing `0/1` and *The Art of Writing Efficient Programs* showing `0/3`, both counts in the mono face and amber.

Open `http://localhost:3000/library`.
Expected: all 39 works, with those two linked and the rest marked "Not yet ingested".

Stop the dev server.

- [x] **Step 5: Verify the build**

Run: `npm run build && npm run lint`
Expected: PASS both.

- [x] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(web): the Log and the library

First screens reading real rows -- proof the migration, seed, server
client and generated types chain works end to end.

The Log shows only works with waypoints. 36 of the 39 seeded works are
catalogue entries with no ingested document, so without that filter the
Log would be almost entirely dead rows."
```

---

### Task 8: The trail

The topographic trail — the core screen, and the payoff for the layout work in Task 6.

**Files:**
- Create: `src/db/queries/waypoints.ts`
- Create: `src/app/trail/[workId]/page.tsx`, `src/app/trail/[workId]/trail.module.css`
- Create: `src/components/Trail/Trail.tsx`, `src/components/Trail/WaypointNode.tsx`, `src/components/Trail/DetourSpur.tsx`, `src/components/Trail/Trail.module.css`
- Create: `tests/components/Trail.test.tsx`

**Interfaces:**
- Consumes: `resolveTrail`, `layoutTrail` and their types from Task 6; `getDb()`, `DEMO_LEARNER_ID`.
- Produces:
  - `interface TrailData { workId: string; title: string; waypoints: WaypointInput[]; masteryByConceptId: Record<string, number>; prerequisiteConceptIdsByStageId: Record<string, string[]>; offTrailPrereqs: Record<string, string[]>; offTrailLabels: Record<string, { title: string; workTitle: string; conceptNames: string[] }>; }`
  - `getTrail(workId: string): Promise<TrailData | null>`
  - `<Trail data={...} />` — a Server Component taking `TrailData`

- [x] **Step 1: Write the failing component tests**

Create `tests/components/Trail.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Trail } from '@/components/Trail/Trail';
import type { TrailData } from '@/db/queries/waypoints';

const base: TrailData = {
  workId: 'work-1',
  title: 'The Art of Writing Efficient Programs',
  waypoints: [
    {
      id: 'w0',
      ordinal: 0,
      title: 'Why Performance Matters',
      conceptIds: ['c0'],
      prerequisiteStageIds: [],
    },
    {
      id: 'w1',
      ordinal: 1,
      title: 'CPU Cache',
      conceptIds: ['c1'],
      prerequisiteStageIds: ['w0'],
    },
  ],
  masteryByConceptId: {},
  prerequisiteConceptIdsByStageId: { w0: [], w1: ['c0'] },
  offTrailPrereqs: {},
  offTrailLabels: {},
};

describe('Trail', () => {
  it('renders every waypoint title', () => {
    render(<Trail data={base} />);
    expect(screen.getByText('Why Performance Matters')).toBeDefined();
    expect(screen.getByText('CPU Cache')).toBeDefined();
  });

  it('marks exactly one waypoint as the active one', () => {
    render(<Trail data={base} />);
    expect(screen.getAllByTestId('waypoint-active')).toHaveLength(1);
  });

  it('names what a locked waypoint is waiting for, rather than showing a bare lock', () => {
    // The design system's voice rule: locked states read as invitations.
    render(<Trail data={base} />);
    expect(screen.getByText(/Complete Why Performance Matters/)).toBeDefined();
  });

  it('renders a detour spur with the work it comes from', () => {
    render(
      <Trail
        data={{
          ...base,
          offTrailPrereqs: { w1: ['other'] },
          offTrailLabels: {
            other: {
              title: 'The Memory Hierarchy',
              workTitle: 'Computer Systems',
              conceptNames: ['spatial locality'],
            },
          },
        }}
      />,
    );
    expect(screen.getByText('spatial locality')).toBeDefined();
    expect(screen.getByText(/Computer Systems/)).toBeDefined();
  });

  it('drops a spur whose target stage has no label rather than crashing', () => {
    // A cross-work prerequisite can point at a stage on a work whose document
    // was never ingested. The row exists; the label does not.
    render(<Trail data={{ ...base, offTrailPrereqs: { w1: ['ghost'] } }} />);
    expect(screen.queryByText('Detour')).toBeNull();
    expect(screen.getByText('CPU Cache')).toBeDefined();
  });

  it('renders a trail with no waypoints without crashing', () => {
    render(<Trail data={{ ...base, waypoints: [], prerequisiteConceptIdsByStageId: {} }} />);
    expect(screen.getByText(/No waypoints yet/)).toBeDefined();
  });

  it('renders a waypoint teaching 25 concepts without dropping any', () => {
    // Real extraction may produce far more concepts per stage than the demo
    // fixture's eight — see spec §12 item 5. This asserts the brief's concept
    // list is not silently truncated.
    const many = Array.from({ length: 25 }, (_, i) => `c${i}`);
    render(
      <Trail
        data={{
          ...base,
          waypoints: [{ ...base.waypoints[0], conceptIds: many }],
          prerequisiteConceptIdsByStageId: { w0: [] },
        }}
      />,
    );
    expect(screen.getByText('25 concepts')).toBeDefined();
  });
});
```

- [x] **Step 2: Add the jest-dom matchers to Vitest**

Create `tests/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
```

Add to `vitest.config.ts` inside `test`:

```ts
    setupFiles: ['./tests/setup.ts'],
```

- [x] **Step 3: Run the tests to verify they fail**

Run: `npm test -- tests/components/Trail.test.tsx`
Expected: FAIL — cannot resolve `@/components/Trail/Trail`.

- [x] **Step 4: Write the waypoint queries**

Create `src/db/queries/waypoints.ts`:

```ts
import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import type { WaypointInput } from '@/lib/readiness';

export interface OffTrailLabel {
  title: string;
  workTitle: string;
  conceptNames: string[];
}

export interface TrailData {
  workId: string;
  title: string;
  waypoints: WaypointInput[];
  masteryByConceptId: Record<string, number>;
  /** Concepts each waypoint requires, accumulated from its prerequisite stages. */
  prerequisiteConceptIdsByStageId: Record<string, string[]>;
  /** Cross-work prerequisite stage ids, keyed by the requiring waypoint. */
  offTrailPrereqs: Record<string, string[]>;
  offTrailLabels: Record<string, OffTrailLabel>;
}

export async function getTrail(workId: string): Promise<TrailData | null> {
  const db = getDb();

  const { data: work, error: workError } = await db
    .from('works')
    .select('id, title')
    .eq('id', workId)
    .maybeSingle();
  if (workError) throw workError;
  if (!work) return null;

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('id, ordinal, title, documents!inner(work_id)')
    .eq('documents.work_id', workId)
    .order('ordinal');
  if (stagesError) throw stagesError;

  const stageIds = stages.map((s) => s.id);
  const onThisTrail = new Set(stageIds);

  const { data: prereqs, error: prereqsError } = await db
    .from('stage_prereqs')
    .select('stage_id, prerequisite_stage_id')
    .in('stage_id', stageIds.length ? stageIds : ['00000000-0000-0000-0000-000000000000']);
  if (prereqsError) throw prereqsError;

  // Every stage's concepts — including off-trail prerequisites, whose concepts
  // are what a locked waypoint is actually waiting on.
  const referencedStageIds = [
    ...new Set([...stageIds, ...prereqs.map((p) => p.prerequisite_stage_id)]),
  ];

  const { data: stageConcepts, error: scError } = await db
    .from('stage_concepts')
    .select('stage_id, concepts!inner(id, canonical_name)')
    .in(
      'stage_id',
      referencedStageIds.length
        ? referencedStageIds
        : ['00000000-0000-0000-0000-000000000000'],
    );
  if (scError) throw scError;

  const conceptsByStage = new Map<string, { id: string; name: string }[]>();
  for (const row of stageConcepts) {
    const list = conceptsByStage.get(row.stage_id) ?? [];
    list.push({ id: row.concepts.id, name: row.concepts.canonical_name });
    conceptsByStage.set(row.stage_id, list);
  }

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level')
    .eq('user_id', DEMO_LEARNER_ID);
  if (masteryError) throw masteryError;

  const masteryByConceptId: Record<string, number> = {};
  for (const row of mastery) masteryByConceptId[row.concept_id] = row.level;

  const waypoints: WaypointInput[] = stages.map((stage) => ({
    id: stage.id,
    ordinal: stage.ordinal,
    title: stage.title,
    conceptIds: (conceptsByStage.get(stage.id) ?? []).map((c) => c.id),
    prerequisiteStageIds: prereqs
      .filter((p) => p.stage_id === stage.id)
      .map((p) => p.prerequisite_stage_id),
  }));

  const prerequisiteConceptIdsByStageId: Record<string, string[]> = {};
  for (const waypoint of waypoints) {
    prerequisiteConceptIdsByStageId[waypoint.id] = waypoint.prerequisiteStageIds.flatMap(
      (id) => (conceptsByStage.get(id) ?? []).map((c) => c.id),
    );
  }

  // A prerequisite stage that is NOT on this trail is a detour.
  const offTrailPrereqs: Record<string, string[]> = {};
  const offTrailStageIds = new Set<string>();
  for (const p of prereqs) {
    if (onThisTrail.has(p.prerequisite_stage_id)) continue;
    (offTrailPrereqs[p.stage_id] ??= []).push(p.prerequisite_stage_id);
    offTrailStageIds.add(p.prerequisite_stage_id);
  }

  const offTrailLabels: Record<string, OffTrailLabel> = {};
  if (offTrailStageIds.size > 0) {
    const { data: offTrail, error: offTrailError } = await db
      .from('stages')
      .select('id, title, documents!inner(works!inner(title))')
      .in('id', [...offTrailStageIds]);
    if (offTrailError) throw offTrailError;

    for (const stage of offTrail) {
      offTrailLabels[stage.id] = {
        title: stage.title,
        workTitle: stage.documents.works.title,
        conceptNames: (conceptsByStage.get(stage.id) ?? []).map((c) => c.name),
      };
    }
  }

  return {
    workId: work.id,
    title: work.title,
    waypoints,
    masteryByConceptId,
    prerequisiteConceptIdsByStageId,
    offTrailPrereqs,
    offTrailLabels,
  };
}
```

- [x] **Step 5: Write the trail components**

Create `src/components/Trail/WaypointNode.tsx`:

```tsx
import Link from 'next/link';

import type { ResolvedWaypoint } from '@/lib/readiness';

import styles from './Trail.module.css';

const MARK: Record<ResolvedWaypoint['state'], string> = {
  stamped: '✓',
  active: '◉',
  available: '○',
  locked: '●',
};

export function WaypointNode({
  waypoint,
  x,
  y,
  blockedBy,
}: {
  waypoint: ResolvedWaypoint;
  x: number;
  y: number;
  /** Titles of the waypoints this one is waiting on. */
  blockedBy: string[];
}) {
  const enterable = waypoint.state !== 'locked';

  // Both strings are built in JS rather than interpolated across JSX children.
  // Readability, not correctness: Testing Library concatenates the text-node
  // children of a single element, so inline interpolation inside one <span>
  // asserts fine either way. What WOULD break getByText is splitting a phrase
  // across sibling ELEMENTS — so keep each label inside one element, however
  // it is built.
  const count = waypoint.conceptIds.length;
  const conceptLabel = `${count} concept${count === 1 ? '' : 's'}`;
  const blockedLabel = `Complete ${blockedBy.join(' and ')} to unlock this waypoint`;

  const body = (
    <>
      <span className={styles.mark} aria-hidden>
        {MARK[waypoint.state]}
      </span>
      <span className={styles.waypointTitle}>{waypoint.title}</span>
      <span className={styles.conceptCount}>{conceptLabel}</span>
      {/* Locked states read as invitations, never a bare padlock. Naming the
          waypoint that unblocks this one is the difference between a closed
          door and a direction. */}
      {waypoint.state === 'locked' && blockedBy.length > 0 && (
        <span className={styles.blocked}>{blockedLabel}</span>
      )}
    </>
  );

  return (
    <div
      className={`${styles.waypoint} ${styles[waypoint.state]}`}
      style={{ left: x, top: y }}
      data-testid={`waypoint-${waypoint.state}`}
    >
      {enterable ? (
        <Link href={`/waypoint/${waypoint.id}`} className={styles.waypointLink}>
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}
```

Create `src/components/Trail/DetourSpur.tsx`:

```tsx
import type { OffTrailLabel } from '@/db/queries/waypoints';

import styles from './Trail.module.css';

export function DetourSpur({
  label,
  x,
  y,
}: {
  label: OffTrailLabel;
  x: number;
  y: number;
}) {
  return (
    <div className={styles.spur} style={{ left: x, top: y }}>
      <span className={styles.spurLabel}>Detour</span>
      <span className={styles.spurConcepts}>{label.conceptNames.join(', ')}</span>
      <span className={styles.spurWork}>
        {label.title} — {label.workTitle}
      </span>
    </div>
  );
}
```

Create `src/components/Trail/Trail.tsx`:

```tsx
import { resolveTrail } from '@/lib/readiness';
import { layoutTrail } from '@/lib/trailLayout';
import type { TrailData } from '@/db/queries/waypoints';

import { WaypointNode } from './WaypointNode';
import { DetourSpur } from './DetourSpur';
import styles from './Trail.module.css';

export function Trail({ data }: { data: TrailData }) {
  const resolved = resolveTrail(
    data.waypoints,
    data.masteryByConceptId,
    data.prerequisiteConceptIdsByStageId,
  );
  const { nodes, spurs, height } = layoutTrail(resolved, data.offTrailPrereqs);

  if (resolved.length === 0) {
    return <p className={styles.empty}>No waypoints yet on this trail.</p>;
  }

  const byId = new Map(resolved.map((w) => [w.id, w]));
  const titleById = new Map(resolved.map((w) => [w.id, w.title]));

  return (
    <div className={styles.trail} style={{ height }}>
      {nodes.map((node) => {
        const waypoint = byId.get(node.waypointId)!;
        const blockedBy = waypoint.prerequisiteStageIds
          .map((id) => titleById.get(id) ?? data.offTrailLabels[id]?.title)
          .filter((title): title is string => !!title);

        return (
          <WaypointNode
            key={node.waypointId}
            waypoint={waypoint}
            x={node.x}
            y={node.y}
            blockedBy={blockedBy}
          />
        );
      })}

      {spurs.map((spur) => {
        const label = data.offTrailLabels[spur.toWaypointId];
        if (!label) return null;
        return (
          <DetourSpur
            key={`${spur.fromWaypointId}-${spur.toWaypointId}`}
            label={label}
            x={spur.x}
            y={spur.y}
          />
        );
      })}
    </div>
  );
}
```

Create `src/components/Trail/Trail.module.css`:

```css
/* The topographic trail. Contour lines are a repeating background, deliberately
 * low-contrast: they must read as terrain, not as content competing with the
 * waypoints. */
.trail {
  position: relative;
  background-image: repeating-radial-gradient(
    circle at 30% 40%,
    transparent 0,
    transparent 38px,
    var(--ink-800) 38px,
    var(--ink-800) 39px
  );
  background-size: 100% 100%;
}

.empty {
  color: var(--paper-400);
}

.waypoint {
  position: absolute;
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: var(--space-4);
  align-items: baseline;
  width: 24rem;
}

.waypointLink {
  display: contents;
}

.mark {
  grid-row: 1 / span 3;
  align-self: center;
  font-size: var(--text-heading);
}

.waypointTitle {
  font-size: var(--text-heading);
  line-height: var(--leading-heading);
  font-weight: 600;
}

.conceptCount {
  grid-column: 2;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  color: var(--paper-400);
}

.blocked {
  grid-column: 2;
  margin-top: var(--space-1);
  font-size: var(--text-caption);
  color: var(--paper-400);
}

/* --- states ---
 * Amber is scarce by rule: only the active waypoint carries it, so "here" is
 * never ambiguous. Available waypoints are reachable but quiet. */

.stamped .mark {
  color: var(--jade-500);
}

.active .mark {
  color: var(--amber-500);
  animation: pulse 2.4s var(--ease-settle) infinite;
}

.available .mark {
  color: var(--paper-400);
}

.locked {
  color: var(--ink-600);
}

.locked .waypointTitle {
  color: var(--ink-600);
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

@media (prefers-reduced-motion: reduce) {
  .active .mark {
    animation: none;
  }
}

/* --- the detour spur --- */

.spur {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding-left: var(--space-4);
  border-left: 1px dashed var(--ink-600);
  width: 18rem;
}

.spurLabel {
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  color: var(--amber-500);
  text-transform: lowercase;
}

.spurConcepts {
  font-size: var(--text-body);
}

.spurWork {
  font-size: var(--text-caption);
  color: var(--paper-400);
}
```

- [x] **Step 6: Write the trail page**

Create `src/app/trail/[workId]/page.tsx`:

```tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Trail } from '@/components/Trail/Trail';
import { getTrail } from '@/db/queries/waypoints';

import styles from './trail.module.css';

// Reads the database per request — never prerender. Without this, `npm run
// build` attempts to prerender the route, calls getDb(), and fails wherever no
// database is configured. CI is exactly that environment.
export const dynamic = 'force-dynamic';

export default async function TrailPage({
  params,
}: {
  params: Promise<{ workId: string }>;
}) {
  const { workId } = await params;
  const data = await getTrail(workId);
  if (!data) notFound();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>{data.title}</h1>
        <Link href="/" className={styles.back}>
          The Log
        </Link>
      </header>
      <Trail data={data} />
    </main>
  );
}
```

Create `src/app/trail/[workId]/trail.module.css`:

```css
.main {
  max-width: 52rem;
  margin: 0 auto;
  padding: var(--space-12) var(--space-6);
}

.header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-6);
  margin-bottom: var(--space-8);
}

.back {
  flex-shrink: 0;
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  color: var(--paper-400);
}

.back:hover {
  color: var(--paper-100);
}
```

- [x] **Step 7: Run the tests to verify they pass**

Run: `npm test`
Expected: PASS — all 24 tests across the three files.

- [x] **Step 8: Verify against the real database**

```bash
npm run dev
```

Open `http://localhost:3000`, click *The Art of Writing Efficient Programs*.

Expected:
- Three waypoints stacked, *Why Performance Matters* at the bottom and *Sharing Data Between Threads* at the top.
- *Why Performance Matters* is active — amber `◉`, gently pulsing.
- The other two are locked in `--ink-600`, each naming what unblocks it.
- *Sharing Data Between Threads* carries a detour spur reading `spatial locality` and *The Memory Hierarchy — Computer Systems: A Programmer's Perspective (2nd Edition)*.
- Contour lines are visible but recede behind the waypoints.

Now enable "Reduce motion" in your OS accessibility settings and reload.
Expected: the active waypoint no longer pulses.

Stop the dev server.

- [x] **Step 9: Verify the build and lint**

Run: `npm run build && npm run lint`
Expected: PASS both.

- [x] **Step 10: Commit**

```bash
git add -A
git commit -m "feat(web): the topographic trail

Trail spine with off-trail spurs -- each work reads as a linear route,
and a cross-work prerequisite branches off it as a labelled detour. This
is the resolution of the design system's linear Quest Map against the
stage DAG: the aesthetic survives and the graph stays honest.

Locked waypoints name what unblocks them rather than showing a bare
padlock, per the voice rule that locked states read as invitations."
```

---

## Definition of done

> **All met when this plan completed.** Three no longer describe the app, because
> the screens they name were replaced afterwards: `/` is Today rather than a list
> of trails, there is no `/trail/<id>` route, and `npm test` now runs 18 tests
> rather than 24 — the Trail component tests went with the components they
> covered, and `freshness.test.ts` arrived. The migration count is now seven.

- `supabase db reset` applies five migrations and yields the full v0 schema with RLS on all 25 tables.
- `cd pipeline && uv run pytest` passes, including the six new seed-graph tests.
- `uv run kb seed && uv run kb seed-graph` is idempotent and reports 4 waypoints across 2 trails.
- `npm test` passes 24 tests.
- `npm run build && npm run lint` pass.
- Visiting `/` shows two trails; `/library` shows 39 works; `/trail/<efficient-programs-id>` shows three waypoints, one active, one detour spur.
- With reduced motion enabled, nothing on the trail animates.

## What Plan 2 picks up

The waypoint loop: the brief with inline detour excerpts, the card gate with batched grading, the log entry with per-concept grading, the Stamp and the draft mark, and writes to `concept_mastery`. Spec §5.3, §5.4 and §7.

At that point the loop closes and slice 1 is complete.

> **Delivered 2026-08-06, with one omission and one caveat.**
>
> | Item | State |
> |---|---|
> | The brief | ✅ `/quest/[stageId]` — concepts lead, source text collapsed |
> | The written answer, graded per concept | ✅ `/quest/[stageId]/prove` |
> | The Stamp and the draft mark | ✅ result screen: score ring, what landed, what is missing |
> | Writes to `concept_mastery` | ✅ `POST /api/quests/[stageId]/grade` |
> | **The card gate with batched grading** | ❌ **not built.** `flashcards` and `flashcard_concepts` remain empty; nothing generates cards |
>
> **The caveat, which matters more than the omission:** grading is
> `lib/grading.ts` — deterministic vocabulary overlap against each concept's
> definition. It is not comprehension, every result carries `offline: true`, and
> the result screen says so to the learner. `OPENROUTER_API_KEY` is unset.
>
> So the loop closes mechanically, but slice 1 is **not** complete: it is
> complete once a model grades the answer and the card gate exists.
