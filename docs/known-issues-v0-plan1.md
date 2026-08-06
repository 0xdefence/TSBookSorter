# Known issues — v0 Plan 1 (Foundation & Content Ingestion)

**Status:** parked by decision on 2026-08-05. Tasks 1–10 and 12 are complete and
reviewed; Task 11 (CLI) is implemented but has open findings.

## Environment as of parking

| | |
|---|---|
| Local | Supabase CLI 2.111.0, `supabase start` — Postgres 17.6 + pgvector on `127.0.0.1:54322` |
| Hosted | Project `tsbooksorter`, **eu-west-2 (London)**, free tier. Project ref, connection strings and keys live in `.env` (git-ignored) — see `.env.example` for the shape. |
| Schema | Owned by `supabase/migrations/`. `supabase db reset` locally, `supabase db push` to hosted. **Seven migrations as of 2026-08-06, all applied to hosted** — see "Hosted push note" below. |
| Tests | 89 pipeline (pytest) + 18 web (vitest), all green in CI |

The database password is not stored in this repository. Reset it from
Dashboard → Settings → Database if lost.

**Region note.** eu-west-2 was chosen because the spec's `learner_accommodations`
table holds accessibility data. Keeping it in the UK avoids international transfer
questions entirely. Those tables arrive in Plan 2 — **write Row Level Security
policies alongside them, not after.** Nothing is exposed today because the tables
do not yet exist.

### Hosted push note

`supabase/migrations/20260806000002_grant_service_role.sql` grants `service_role`
the table-level `SELECT` privilege PostgREST needs — see that file's own header
for why every table silently returned `42501` to `service_role` before it, RLS
notwithstanding (`BYPASSRLS` does not confer table privileges). That migration
was **local-only when this note was written.** It has since been applied — see
below.

### Hosted push, resolved 2026-08-06

All seven migrations are now applied to hosted `tsbooksorter`, and
`supabase_migrations.schema_migrations` lists all seven, so the CLI and the
database agree and a future `supabase db push` is a no-op rather than a
re-run.

The remote was found at **four of seven**, not empty: `works`, `documents`,
`sections`, `chunks` and `pipeline_runs` existed, and the entire graph and
learner half did not. Only the three genuinely pending migrations were applied,
in order. Anyone tempted to "just re-run them all" against a hosted project
should read the ledger first.

Verified after the push:

| Check | Result |
|---|---|
| Ledger | 7 versions |
| Tables in `public` | 25 |
| RLS enabled | 25 of 25, with **0 policies** — deny-all for `anon`/`authenticated`, as designed |
| `concept_mastery` → `service_role` | `INSERT`, `SELECT`, `UPDATE` — and no `DELETE` |
| Every other table → `service_role` | no `INSERT`/`UPDATE`/`DELETE`; the grant stayed scoped |

That last row is the one worth re-checking after any future grant migration.
The grading route relies on `max(existing, new)` so a weak retry cannot
un-teach a concept, and a stray `DELETE` grant would route straight around that
guarantee.

**The hosted database has schema but no data.** Neither `kb seed` nor
`kb seed-graph` has been run against it, so a hosted-facing client would render
an empty library.

**Related:** [`docs/known-issues-erin-plan1.md`](./known-issues-erin-plan1.md)
records the Data API / trail-rendering findings from the branch review that
produced this note — including the `max_rows = 1000` truncation risk and the
missing grants regression test that would have caught this class of gap
sooner.

Everything below was found by the two-stage review process during implementation.
Nothing here is speculative — each item cites the code and the evidence.

**Related:** [the design spec](superpowers/specs/2026-08-04-v0-ingestion-pipeline-design.md) ·
[the implementation plan](superpowers/plans/2026-08-04-v0-plan1-foundation-and-content.md)

---

## A note on the CLI

`kb ingest` is v0's ingestion entry point, not the product. The product is the
Next.js learning game in v1 — see spec §3. The CLI exists because ingestion is an
offline batch operation run once per book, and because "Postgres is the interface"
means the pipeline never needs an HTTP surface of its own.

When the UI arrives, self-serve upload replaces the CLI as the way content enters
the system. The pipeline stages underneath do not change; only the trigger does.
Everything in this document is about the pipeline, and survives that change.

---

## Open — blocking

### 1. CRITICAL — the failure path can permanently orphan chunks

**Where:** `pipeline/src/kb/cli.py:42-47`, interacting with `pipeline/src/kb/persist.py:36-61`

`replace_sections` opens with an unconditional `DELETE FROM sections WHERE document_id = %s`
*before* the per-section insert loop that can realistically fail. If that loop raises,
`ingest_source`'s `except` branch calls `finish_run(..., "failed")` and then `conn.commit()` —
durably committing the DELETE without `upsert_chunks` ever running.

Because `chunks.section_id` is `ON DELETE SET NULL`, every existing chunk on that document
has its `section_id` set to NULL, and that state is committed permanently. This is exactly
the failure `pipeline/tests/test_persist.py::test_resectioning_alone_orphans_existing_chunks`
was written to prevent, reached by a path that test does not exercise.

**Trigger:** any re-ingest (`--force`, or a retry of a previously successful document) where
the section insert loop fails partway.

**Why it survived verification.** The implementer checked this exact branch and reported it
safe — but their test monkeypatched `replace_sections` itself to raise, so no SQL ran and no
DELETE executed. The verification was structurally incapable of detecting the bug.

**Sub-case worth knowing:** if the underlying error is a genuine Postgres error, the
transaction aborts server-side, `finish_run`'s own UPDATE then fails too, the original
exception is masked, and the commit is skipped. No orphaning in that path — but the failure
goes completely unrecorded instead.

**Agreed fix (not yet applied).** Wrap all four operations — sections, segment, traits,
chunks — in a single `try`/`except`. On any failure, roll back so nothing partial is ever
committed, then open a **fresh transaction** solely to write the `failed` ledger row. This
resolves issue 2 below at the same time. Add a test that makes the insert loop fail against
the real database, since the existing style of verification cannot catch it.

---

## Open — important

### 2. Failures outside `replace_sections` leave no ledger trace

**Where:** `pipeline/src/kb/cli.py:44-64`

Only `replace_sections` is wrapped in `try`/`except`. Segment, traits and `upsert_chunks`
are not. Since nothing commits until the end, an exception in any of them rolls back the
whole transaction — including the `start_run`-inserted `running` rows — leaving **no
`pipeline_runs` row at all** for the failed attempt. This violates the plan's own constraint
that every stage writes a ledger row.

The same absence of intermediate commits does avoid a worse failure: a failed `upsert_chunks`
cannot leave the three stages falsely marked `complete`, because those updates and the
failing write roll back together. So the design accidentally avoids the worse mode at the
cost of near-total silence on failure.

Fixed by the same change as issue 1.

### 3. Resumability is all-or-nothing rather than per-stage

**Where:** `pipeline/src/kb/cli.py:34-39`

`already_done` requires *all three* stages complete before skipping. If any one is
incomplete, all three are redone from scratch rather than resuming only the incomplete ones.
Not a correctness bug — `upsert_chunks` fully rewrites chunks each time — but it does not
deliver the finer-grained resumability the interface prose describes.

### 4. `test_cli.py` grows the shared database without bound

**Where:** `pipeline/tests/test_cli.py`, interacting with `pipeline/tests/conftest.py:25-31`

`db_conn`'s post-yield `rollback()` is a no-op for these tests, because `ingest_source`
commits inside the test body — there is nothing left to roll back. Every local or CI run
therefore permanently adds rows to `documents`, `sections`, `chunks` and `pipeline_runs`.

A second consecutive run *does* still pass (verified): `write_epub` now embeds a fresh UUID
per call so content hashes never collide, and no test asserts an unscoped `count(*)`. But
there is no cleanup mechanism, and CI pointed at a non-ephemeral database will accumulate
rows indefinitely.

**Suggested fix:** a fixture that truncates the content tables after the module, or point
CI at an ephemeral database per run.

---

## Scheduled for Plan 2 — do not carry forward as-is

### 5. `upsert_chunks` deletes and re-inserts every chunk

**Where:** `pipeline/src/kb/persist.py:64-105`

A deliberate, approved Plan 1 simplification: safe **only** because nothing yet hangs off
`chunks`. The plan's own Architecture section says an improved segmenter should re-process
only chunks whose text actually changed.

**This must be replaced with a hash-diffed upsert before `raw_concepts` exists.** Chunks
cascade to that table, so a blanket delete would destroy paid-for LLM extraction output —
which spec §8 explicitly forbids. Treat this as Plan 2's opening task.

---

## Deferred minors

Recorded during review; none block anything.

| # | Where | Issue |
|---|---|---|
| 6 | `tests/test_config.py:1` | Unused `import pytest` |
| 7 | `tests/test_config.py` | No test that a missing `KB_DATABASE_URL` raises a validation error |
| 8 | `migrations/002_content.sql` | `chunks_document_ordinal_idx` duplicates the implicit index from `unique (document_id, ordinal)` |
| 9 | `src/kb/db.py` | `apply_migrations` takes no advisory lock; concurrent runners could race on `schema_migrations` |
| 10 | `tests/conftest.py` | `migrated_database` calls `conn.commit()` after `apply_migrations`, which already commits |
| 11 | `src/kb/ledger.py` | No test covers `finish_run` rejecting an invalid status |
| 12 | `src/kb/ledger.py:20-30` | `start_run`'s upsert leaves `tokens_in`/`tokens_out` stale from a prior failed run |
| 13 | `src/kb/parsing/markdown.py` | An **unclosed** code fence still leaves `#` comments inside it parsed as headings |
| 14 | `src/kb/parsing/markdown.py` | Headingless Markdown raises `ParseError` rather than degrading to one synthetic section |
| 15 | `src/kb/parsing/markdown.py` | ATX closing hashes (`## Heading ##`) are captured into the title verbatim |
| 16 | `src/kb/parsing/epub.py` | `_toc_titles` handles nested TOCs but the fixture is flat — recursion unverified |
| 17 | `src/kb/parsing/epub.py` | The `origin="synthetic"` fallback and `_href_key` mismatch path are both untested |
| 18 | `src/kb/parsing/epub.py:90` | `sections[-1].char_end = len(text)` is a no-op; the loop already guarantees it |
| 19 | `src/kb/parsing/pdf.py` | Duplicate-page outline entries produce a zero-length section |
| 20 | `src/kb/parsing/pdf.py` | `_outline_titles` docstring says "top-level" but `walk()` recurses and flattens; all sections get `depth=0` |
| 21 | `src/kb/config.py` | `Settings.min_chars_per_page` and `target_chunk_tokens` are now dead — nothing reads them after parsers were decoupled from Settings, and they can drift from the module defaults |
| 22 | `src/kb/traits.py` | Bare `except Exception` around `py3langid.classify`; fallback untested |
| 23 | `tests/test_segment.py` | `test_no_text_is_lost` cannot catch gaps *between* sections — `make_doc` tiles by construction |
| 24 | `tests/test_segment.py` | No test exercises a whitespace-only section being skipped |
| 25 | `src/kb/persist.py:43,85` | `ids.get()` / `section_ids.get()` / `traits.get()` return `None` silently on a missing key |
| 26 | `src/kb/persist.py:12-29` | `upsert_document`'s SELECT-then-INSERT is non-atomic; a concurrent duplicate raises `UniqueViolation` and leaves the transaction aborted, so a catching caller must `rollback()` before reuse |
| 27 | `src/kb/cli.py:58-63` | The invariant comment claims no commit above it "on the success path" — true but incomplete, since the risk lives in the `except` branch |
| 28 | plan doc | `write_outlined_pdf` filler prose no longer byte-matches the implemented fixture (cosmetic) |
| 29 | `src/kb/seed.py:74` | **Important.** `seed_works` keys idempotency on `title` alone, but the brief's Interfaces block specifies `(title, authors)`. Harmless against the current fixture (all 39 titles are unique) but does not implement the stated contract — two works sharing a title would silently collapse to one. The brief's own code sample contradicted the Interfaces line directly above it. |
| 30 | `src/kb/seed.py:15` | `_ENTRY` is a non-greedy `\{(.*?)\}` with no brace-depth tracking — a summary containing a literal `{` or `}` would truncate that entry, and the `bookTitle` guard would silently drop it rather than raise |
| 31 | `tests/test_seed.py` | No test exercises `summary`, which is the one field with escaped-apostrophe risk. Parsing was independently verified correct, but nothing guards against a future regression in `_STRING_FIELD` or `_unescape` |
| 32 | `src/kb/seed.py:74-75` | SELECT-then-INSERT is racy and `works.title` has no unique constraint to backstop it. Immaterial for a manually-run seed; would matter if automated |

---

## Not a defect — recorded so it is not re-litigated

**Duplicate-paragraph offsets in `_split_long_section`.** The `text.index(part, cursor)`
re-location looks like it could match a wrong occurrence when a paragraph repeats. It cannot.
The sufficient property is that `cursor` is always a valid lower bound with only whitespace
between it and the true start; since `part` is guaranteed non-blank, a whitespace gap can
never contain a full match. Verified by induction, by a 200-trial randomised fuzz across
seven configurations, and independently re-derived by a reviewer.

---

## What the run produced

- **Tasks 1–10 complete and reviewed.** Six needed a fix round.
- **Task 11 implemented**, findings above open.
- **Task 12 (seed 39 works from `bookShelf.ts`) not started.**
- **71 tests passing** against a live database at the point of parking.

**Thirteen Important-or-worse findings, every one originating in the plan document rather
than an implementation.** Two of them — the Markdown contiguity violation and the
`math_density` false-positive — were bugs that every test passed over, because the fixtures
were structurally incapable of exposing them. That is the main lesson to carry into Plans 2
and 3: detailed code in a plan reads as authoritative while carrying an ordinary first-draft
defect rate, and fixtures written alongside the code they test inherit its blind spots.
