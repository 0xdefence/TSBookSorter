# Erin

Erin is a learning app built around a simple idea: **a book is a trail, and you
walk it by explaining what you learned in your own words.**

Content is decomposed into concepts, those concepts are ordered by what they
assume, and the result is rendered as a topographic trail of waypoints that
unlock as you demonstrate understanding. Because concepts are canonical across
the whole library, mastering one in a systems book already counts when a
machine-learning book asks for it.

It is styled as a field journal of a learning expedition — not a mascot app.
The gamification is meant to stay credible to adult developers.

---

## Status — read this before running it

Erin is **partly built**, and the parts that are missing are the interesting
ones. Being specific, since the gap is not obvious from using it:

| | State |
|---|---|
| Parse EPUB / PDF / Markdown into sections | ✅ built |
| Segment into chunks, compute chunk traits | ✅ built |
| Extract concepts, resolve them, infer prerequisites, cluster topics, generate flashcards, assemble stages | ❌ **not built** |
| The Log, the library, the trail | ✅ built |
| Waypoint brief, flashcards, writing a log entry, grading, earning a stamp | ❌ **not built** |

Two consequences you will notice immediately when you run it:

- **The knowledge graph you see is hand-authored, not extracted.** `kb seed-graph`
  writes a fixture shaped like real pipeline output — 4 waypoints across 2 books,
  with one genuine cross-book prerequisite. It exists so the app could be built
  in parallel with the extraction stages. It is not a demo of extraction, because
  extraction does not exist yet.
- **Only 2 of the 39 catalogued books have trails**, and every waypoint shows
  `0/N` with the first one active. Nothing writes mastery yet — that arrives with
  the grading path. This is expected, not broken.

The design documents are the real specification, and they explain *why* rather
than *what*:

- [`docs/superpowers/specs/2026-08-04-v0-ingestion-pipeline-design.md`](./docs/superpowers/specs/2026-08-04-v0-ingestion-pipeline-design.md) — the pipeline, the data model, and the reasoning behind both
- [`docs/superpowers/specs/2026-08-05-erin-frontend-slice1-design.md`](./docs/superpowers/specs/2026-08-05-erin-frontend-slice1-design.md) — the app, the trail topology, and the grading contract

---

## Vocabulary

The words in the UI map onto the schema exactly. Worth skimming before reading
the code, because the domain words are load-bearing.

| Schema | Erin calls it | Meaning |
|---|---|---|
| `works` | **Trail** | one book |
| `stages` | **Waypoint** | a chapter-sized unit of it |
| `stage_prereqs` within a work | the spine | the vertical line you walk |
| `stage_prereqs` across works | **Detour** | a prerequisite from a *different* book, drawn branching off the side |
| `concepts` | **Concepts** | deliberately unmetaphored — it is the honest word |
| a written note | **Log entry** | what you write to be assessed |
| mastery above threshold | **Stamped** | the waypoint is done |
| partial credit | **Draft mark** | names what is missing, invites a revision |

---

## Two runtimes, one contract

| | |
|---|---|
| `pipeline/` | Python CLI (`kb`), run with `uv run kb ...` from inside `pipeline/`. Parses a source file, segments it into chunks, and writes rows to Postgres. |
| `src/` | Next.js app. Reads the same Postgres through Supabase's Data API and renders the trail. |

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

# 6. Seed the demo trail so the app has something to render (see Status
#    above — this fixture is hand-authored, not extracted). Requires step 5.
cd pipeline && uv run kb seed-graph && cd ..

# 7. Generate the TypeScript types the app is built against.
npm run db:types

# 8. Run the app.
npm run dev
```

Visit `http://localhost:3000`. You should see two trails — *Computer Systems: A
Programmer's Perspective* at `0/1` and *The Art of Writing Efficient Programs* at
`0/3`. Open the latter: three waypoints, the bottom one active in amber, and a
detour spur off the top one pointing at the other book.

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

Note that ingesting today produces sections and chunks, not waypoints. Waypoints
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
- [`docs/known-issues-erin-plan1.md`](./docs/known-issues-erin-plan1.md) — the Data API layer, the trail renderer, and CI/process gaps

The most consequential open item is the first entry in the second file:
PostgREST's `max_rows = 1000` truncates unbounded queries silently, and the
worst instance would make the trail understate what a learner has demonstrated.
