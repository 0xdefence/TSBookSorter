# Erin

Erin is a learning app. Books go in through a content-ingestion pipeline that
builds a knowledge graph in Postgres; a Next.js app renders that graph as a
topographic **trail** of **waypoints** — one per stage of a book, unlocking as
the learner demonstrates mastery of the concepts each stage teaches.

## Two runtimes, one contract

| | |
|---|---|
| `pipeline/` | Python CLI (`kb`), run with `uv run kb ...` from inside `pipeline/`. Parses a source file (EPUB/PDF/Markdown), segments it into chunks, and writes the result to Postgres. |
| `src/` | Next.js app. Reads the same Postgres database through Supabase's Data API and renders it as the trail. |

**Postgres is the interface between them, deliberately.** The pipeline exposes
no HTTP API and the app never calls it directly — every hand-off is a row in a
table. Schema is owned entirely by `supabase/migrations/`; neither runtime
carries its own migration logic, so one set of `create table` statements is
what runs in development, in CI, and in production.

## Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) (this repo was built and CI-pinned against `2.111.0`)
- Docker (the Supabase CLI runs Postgres and friends in containers)
- [uv](https://docs.astral.sh/uv/) for the Python pipeline (`requires-python = ">=3.12,<3.13"`, which `uv` provisions automatically)
- Node.js 22+ for the Next.js app

## Getting started from scratch

```bash
# 1. Start the local Supabase stack (Postgres, the Data API, Studio).
supabase start

# 2. Apply the schema. This runs every file in supabase/migrations/ against
#    a fresh local database — it's what CI does too, one file at a time.
supabase db reset

# 3. Install each runtime's dependencies.
cd pipeline && uv sync && cd ..
npm install

# 4. Copy the env templates and fill in the local values `supabase status`
#    prints (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, etc — see the comments
#    in .env.example for local vs. hosted). Next.js loads .env.local; the
#    pipeline loads pipeline/.env.
cp .env.example .env.local
cp pipeline/.env.example pipeline/.env

# 5. Seed the catalogue — 39 works from pipeline/fixtures/bookShelf.ts.
#    This must run before step 6, which looks works up by title.
cd pipeline && uv run kb seed && cd ..

# 6. Seed a demo trail (stages, concepts, prerequisites) so the app has
#    something to render. Requires step 5 first.
cd pipeline && uv run kb seed-graph && cd ..

# 7. Generate the TypeScript types the app is built against, from the
#    now-migrated schema.
npm run db:types

# 8. Run the app.
npm run dev
```

Visit `http://localhost:3000`.

### Ingesting a real book

```bash
cd pipeline
uv run kb ingest path/to/book.epub --work-title "Exact Title From works.title"
```

`--work-title` links the ingested document to a catalogue entry (looked up in
`works.title` — run `kb seed` first). It's optional: ingesting without it
still works, for a source with no catalogue entry yet, but the CLI prints a
warning, and the document will not appear in the app until it's linked to a
work — every frontend query joins on `documents.work_id`.

## Running the tests

Two independent suites, one per runtime:

```bash
# Pipeline (requires the local Supabase Postgres from `supabase start`)
cd pipeline && uv run pytest

# Next.js app
npm test
```

`npm run lint` and `npm run build` are also expected to pass clean; both run
in CI alongside both test suites (see `.github/workflows/ci.yml`).

## Known issues

Findings from review that are deferred rather than fixed are tracked, not
lost, in:

- [`docs/known-issues-v0-plan1.md`](./docs/known-issues-v0-plan1.md) — the pipeline (ingestion, parsing, persistence)
- [`docs/known-issues-erin-plan1.md`](./docs/known-issues-erin-plan1.md) — the Data API layer, the trail renderer, and CI/process gaps
