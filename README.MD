# Erin

Erin is a learning app built around a simple idea: **a book is a path, and you
walk it by explaining what you learned in your own words.**

Content is decomposed into concepts, those concepts are ordered by what they
assume, and the result is rendered as a path of quests that unlock as you
demonstrate understanding. Because concepts are canonical across the whole
library, mastering one in a systems book already counts when a machine-learning
book asks for it.

The interface is editorial minimalism — a warm neutral canvas, near-black type,
one accent colour that only ever appears to mean something. Progress is real
rather than decorative: every number on the profile is derived from concepts you
actually demonstrated, so the app cannot flatter you.

---

## Status — read this before running it

Erin is **partly built**, and the parts that are missing are the interesting
ones. Being specific, since the gap is not obvious from using it:

| | State |
|---|---|
| Parse EPUB / PDF / Markdown into sections | ✅ built |
| Segment into chunks, compute chunk traits | ✅ built |
| Extract concepts, resolve them, infer prerequisites, cluster topics, generate flashcards, assemble stages | ❌ **not built** |
| Today, the library, the path map, the profile | ✅ built |
| Quest brief, writing an answer, grading, mastering a concept | ✅ built |
| Grading by a **model** rather than word overlap | ❌ **not built** |
| Flashcards, spaced repetition scheduling | ❌ **not built** |

Three consequences you will notice immediately when you run it:

- **The knowledge graph you see is hand-authored, not extracted.** `kb seed-graph`
  writes a fixture shaped like real pipeline output — 4 quests across 2 books,
  with one genuine cross-book prerequisite. It exists so the app could be built
  in parallel with the extraction stages. It is not a demo of extraction, because
  extraction does not exist yet.
- **Grading is word overlap, not comprehension.** `src/lib/grading.ts` scores an
  answer by measuring vocabulary shared with the concept's definition. It is
  deterministic, it is testable, and it is *not* an assessment. Every result it
  produces is flagged `offline: true` and the result screen says so on the
  learner's behalf. Set `OPENROUTER_API_KEY` when the model path lands.
- **Only 2 of the 39 catalogued books have paths.** This is expected, not broken.

The loop does close, though: answering a quest writes `concept_mastery`, and XP,
the streak, the weekly goal and the progress grid are all derived from those rows
— there is no separate score to drift out of sync with what you demonstrated.

The hosted `tsbooksorter` project carries all seven migrations as of
2026-08-06, but **no seed data** — schema only. Run `kb seed` and
`kb seed-graph` against it before pointing a hosted client at it. See
[`docs/known-issues-v0-plan1.md`](./docs/known-issues-v0-plan1.md).

The design documents are the real specification, and they explain *why* rather
than *what*:

- [`docs/superpowers/specs/2026-08-04-v0-ingestion-pipeline-design.md`](./docs/superpowers/specs/2026-08-04-v0-ingestion-pipeline-design.md) — the pipeline, the data model, and the reasoning behind both
- [`docs/superpowers/specs/2026-08-05-erin-frontend-slice1-design.md`](./docs/superpowers/specs/2026-08-05-erin-frontend-slice1-design.md) — the app, the path topology, and the grading contract. Written before the Trail/Waypoint → Path/Quest rename, so read its vocabulary against the table below.

---

## Vocabulary

The words in the UI map onto the schema exactly. Worth skimming before reading
the code, because the domain words are load-bearing.

| Schema | Erin calls it | Meaning |
|---|---|---|
| `works` | **Path** | one book |
| `stages` | **Quest** | a chapter-sized unit of it |
| `sections` (via `stages.section_id`) | **Chapter** | the heading a run of quests sits under |
| `stage_prereqs` within a work | the spine | the line the quests hang off |
| `stage_prereqs` across works | **Dependency** | a prerequisite from a *different* book |
| `concepts` | **Concepts** | deliberately unmetaphored — it is the honest word |
| mastery ≥ `MASTERY_THRESHOLD` | **Mastered** | the concept is held, permanently |
| `updated_at` age | **Worth revisiting** | held a while ago; a suggestion, never a demotion |

**Mastered and worth-revisiting are two different questions, deliberately.**
`lib/readiness.ts` reads mastery and never reads freshness, so a concept going
stale can never re-lock a quest — returning after a break finds the path exactly
where you left it. `tests/lib/freshness.test.ts` asserts this directly rather
than leaving it to whoever edits next to remember.

---

## Two runtimes, one contract

| | |
|---|---|
| `pipeline/` | Python CLI (`kb`), run with `uv run kb ...` from inside `pipeline/`. Parses a source file, segments it into chunks, and writes rows to Postgres. |
| `src/` | Next.js app. Reads the same Postgres through Supabase's Data API, renders the path, and writes `concept_mastery` when an answer is graded. |

**Postgres is the interface between them, deliberately.** The pipeline exposes
no HTTP API and the app never calls it — every hand-off is a row in a table.
The contract is a schema, so neither side blocks the other and either can be
rewritten without the other noticing.

Schema is owned entirely by `supabase/migrations/`. Neither runtime carries
migration logic, so one set of `create table` statements is what runs in
development, in CI, and in production. `src/db/types.generated.ts` is generated
from that schema and checked in, which is what makes the contract compile-time
enforced rather than aspirational — CI fails if the two drift apart.

Row Level Security is enabled on every table with **no policies**, so `anon` and
`authenticated` are denied everything. The app reads through the service-role
key from Server Components only; that key never reaches the browser.

---

## Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) — built and CI-pinned against `2.111.0`
- Docker — the Supabase CLI runs Postgres and friends in containers
- [uv](https://docs.astral.sh/uv/) for the pipeline (`requires-python = ">=3.12,<3.13"`, which uv provisions itself)
- Node.js 22+ for the app

If you would rather not install uv and Node, skip to
[Running with Docker](#running-with-docker) — you still need the Supabase CLI
and Docker, because Postgres comes from the Supabase stack either way.

---

## Getting started from scratch

```bash
# 1. Start the local Supabase stack (Postgres, the Data API, Studio).
supabase start

# 2. Apply the schema. Runs every file in supabase/migrations/ against a
#    fresh local database — the same thing CI does, one file at a time.
supabase db reset

# 3. Install each runtime's dependencies.
cd pipeline && uv sync && cd ..
npm install

# 4. Copy the env templates and fill in the values `supabase status` prints.
#    Next.js loads .env.local; the pipeline loads pipeline/.env. See the
#    comments in each template for local vs. hosted.
cp .env.example .env.local
cp pipeline/.env.example pipeline/.env

# 5. Seed the catalogue — 39 works from pipeline/fixtures/bookShelf.ts.
#    Must run before step 6, which looks works up by title.
cd pipeline && uv run kb seed && cd ..

# 6. Seed the demo path so the app has something to render (see Status
#    above — this fixture is hand-authored, not extracted). Requires step 5.
cd pipeline && uv run kb seed-graph && cd ..

# 7. Generate the TypeScript types the app is built against.
npm run db:types

# 8. Run the app.
npm run dev
```

Visit `http://localhost:3000`. **Today** opens on a single Continue card for the
next quest, with the weekly goal beneath it. Tap *See full path* for the map, or
the **Library** tab for both paths — *Computer Systems: A Programmer's
Perspective* at `0/1` and *The Art of Writing Efficient Programs* at `0/3`. Open
the latter: three quests down the spine, the first one filled in the accent
colour, and a cross-book dependency on the one above it.

Open a quest, read the concepts, hit **Prove It**, and write a couple of
sentences explaining them. Submitting scores the answer, writes
`concept_mastery`, and the XP, streak and progress grid all move with it.

### Ingesting a real book

```bash
cd pipeline
uv run kb ingest path/to/book.epub --work-title "Exact Title From works.title"
```

`--work-title` links the document to a catalogue entry (looked up in
`works.title`, so run `kb seed` first). It is optional — a source with no
catalogue entry still ingests — but the CLI warns you, because **an unlinked
document never appears in the app**: every frontend query joins on
`documents.work_id`.

Note that ingesting today produces sections and chunks, not quests. Quests
require the extraction stages, which are not built (see Status).

---

## Running with Docker

Compose wraps the two runtimes so a fresh clone runs without installing Node or
uv. It is a **local development / demo** setup, not a production image: source is
bind-mounted, so edits hot-reload exactly as they would on the host.

Postgres is **not** a Compose service — it still comes from the Supabase CLI on
the host, so steps 1 and 2 above are still required. The containers reach it via
`host.docker.internal`.

```bash
# Steps 1–2 above still apply: `supabase start`, `supabase db reset`.

# The web container needs the service-role key. It isn't secret for local
# Supabase — it's a fixed, well-known development JWT — but it isn't
# hardcoded in the compose file either. Export it first:
export SUPABASE_SERVICE_ROLE_KEY=$(supabase status --output json | python3 -c \
  "import json,sys;print(json.load(sys.stdin)['SERVICE_ROLE_KEY'])")

# Start the app on :3000.
docker compose up -d web
```

Then seed, exactly as in steps 5 and 6 above:

```bash
docker compose run --rm pipeline kb seed
docker compose run --rm pipeline kb seed-graph
```

Visit `http://localhost:3000`.

### Why the pipeline is invoked, not started

`pipeline` is a **batch** tool — `kb ingest` runs once and exits. It is not a
server, so it sits behind a Compose profile and `docker compose up` never starts
it. You invoke it per job:

```bash
docker compose run --rm pipeline kb seed
docker compose run --rm pipeline kb seed-graph

# Drop source files into ./books on the host first — it's git-ignored and
# bind-mounted to /books in the container.
docker compose run --rm pipeline kb ingest /books/some-book.epub \
  --work-title "Exact Title From works.title"
```

`--rm` removes the one-off container after each run. `docker compose down` stops
`web` when you are finished.

Because of that profile, plain `docker compose build` builds only `web`. To
build both:

```bash
docker compose --profile tools build
```

---

## Running the tests

Two independent suites, one per runtime:

```bash
# Pipeline — requires the local Supabase Postgres from `supabase start`.
cd pipeline && uv run pytest

# Next.js app.
npm test
```

`npm run lint` and `npm run build` are expected to pass clean.

CI (`.github/workflows/ci.yml`) runs four jobs on `main`: both suites, a secrets
scan, and a `types` job that regenerates `src/db/types.generated.ts` against a
freshly migrated database and fails on any diff. That last one is what keeps
"Postgres is the interface" true rather than merely intended.

The pipeline suite **fails the build if any test is skipped** — a skipped
database test looks identical to a passing one in a summary, and that would let
persistence quietly stop being verified while CI stayed green.

---

## Known issues

Findings from review that were deferred rather than fixed are tracked, not lost:

- [`docs/known-issues-v0-plan1.md`](./docs/known-issues-v0-plan1.md) — the pipeline: ingestion, parsing, persistence, hosted environment
- [`docs/known-issues-erin-plan1.md`](./docs/known-issues-erin-plan1.md) — the Data API layer, the path renderer, and CI/process gaps

The most consequential open item is the first entry in the second file:
PostgREST's `max_rows = 1000` truncates unbounded queries silently, and the
worst instance would make the path understate what a learner has demonstrated.
