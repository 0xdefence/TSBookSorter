# Known issues — Erin Plan 1 (Foundation & Trail)

**Status:** recorded 2026-08-05, during the whole-branch review that preceded
merging `v0-frontenddesign` to `main`. None of these block the merge — the
Important-tier ones are the highest priority for the start of Plan 2.

This is the tracked home for findings that would otherwise live only in
`.superpowers/`, which is git-ignored and does not survive a merge. See
[`docs/known-issues-v0-plan1.md`](./known-issues-v0-plan1.md) for the pipeline
side's equivalent ledger (ingestion, parsing, persistence). This file covers
the Data API layer, the Next.js trail renderer, and process/CI gaps found
while reviewing them.

Nothing here is speculative — each item cites the code and the evidence.

---

## Open — important

### 1. PostgREST's `max_rows = 1000` silently truncates queries — worst case, mastery regresses

**Where:** `supabase/config.toml:18` sets `max_rows = 1000` for the local (and,
by the same default, hosted) Data API. Several queries in
`src/db/queries/waypoints.ts` and `src/db/queries/trails.ts` read tables
through that API with no `.range()`/pagination and no code path that detects
a truncated result.

**The dangerous instance:** `src/db/queries/waypoints.ts:76-80`, the
`concept_mastery` fetch in `getTrail()`:

```ts
const { data: mastery, error: masteryError } = await db
  .from('concept_mastery')
  .select('concept_id, level')
  .eq('user_id', DEMO_LEARNER_ID);
```

If a learner's mastery rows exceed 1000, PostgREST returns the first 1000 and
nothing signals the cut. `masteryByConceptId` is built only from what came
back, so every mastery row past the limit is treated as *absent* —
`resolveTrail` (`src/lib/readiness.ts:52-60`) then reads those concepts as
unmastered. A stamped waypoint whose concepts got truncated out of the
response regresses to locked or available, and the trail lies about what the
learner has already demonstrated. This is a data-loss-shaped bug wearing a
UI-glitch costume.

**Also affected, same file:** `stage_concepts` at
`src/db/queries/waypoints.ts:58-66`. Truncation here has the *opposite*
failure mode: a stage that is truncated out of `conceptsByStage` reads as
teaching zero concepts, and `resolveTrail`'s own rule —
`waypoint.conceptIds.length === 0` → stamped (`src/lib/readiness.ts:58-60`,
deliberately, so a content-free waypoint doesn't strand the learner) — then
marks it stamped despite teaching real concepts. Locked-when-it-should-be-open
and stamped-when-it-shouldn't-be are both live, from the same root cause, in
the same file.

**Also affected:** `src/db/queries/trails.ts:34-37` (`stages` in
`listTrailsInProgress`) and `:88-97` (`works` and `stages` in
`listCatalogue`). Lower risk today — 39 works and 4 stages are nowhere near
1000 — but both are unbounded reads with the same blind spot.

**Fix shape:** either paginate with `.range()` until a page comes back short,
or add a cheap `count: 'exact'` sanity check that throws when the returned row
count equals `max_rows` (a suspicious-round-number heuristic, not a proof, but
enough to fail loudly instead of silently). `concept_mastery` should be fixed
first — it is the one where truncation deletes evidence rather than just
under-counting a catalogue.

### 2. No regression test for Data API grants, unlike RLS

**Where:** `supabase/migrations/20260806000002_grant_service_role.sql` is the
first migration to grant table privileges to `service_role` — every table
silently 42501'd before it (see that file's own header for the discovery
story). RLS has a standing regression test —
`pipeline/tests/test_migrations.py:18`,
`test_row_level_security_is_enabled_on_every_table` — that fails if a new
table is added without `enable row level security`. Grants have no equivalent.
A future migration that adds a table and forgets it needs `grant select ...
to service_role` (or, once Plan 2 lands the first write path, `insert`) will
pass every existing test and still 42501 in production.

**Fix, scheduled for Plan 2:** a test alongside the first migration that
grants `insert` (the mastery-stamping write path — see
`20260806000002_grant_service_role.sql`'s note that `service_role` is
`select`-only until then), asserting every table in `information_schema.tables`
has the expected `service_role` privileges via `information_schema.role_table_grants`.
Land it in the same PR as that first `insert` grant, the way RLS's test landed
with RLS itself.

### 3. Two documents on one work collide in the trail

**Where:** `src/db/queries/waypoints.ts:36-40` builds a work's waypoint set by
joining `stages` to `documents` and filtering on `documents.work_id`, across
*every* document belonging to that work:

```ts
const { data: stages, error: stagesError } = await db
  .from('stages')
  .select('id, ordinal, title, documents!inner(work_id)')
  .eq('documents.work_id', workId)
  .order('ordinal');
```

But `stages.ordinal` is only unique per document —
`unique (document_id, ordinal)` at
`supabase/migrations/20260806000001_graph_and_learner.sql:144`. A work with
two ingested documents (a legitimate case once Finding 1's `--work-title`
makes multi-document works easy to create — e.g. a re-ingested edition, or a
companion PDF ingested alongside the main epub) can have two stages that are
each validly "ordinal 0" under that per-document constraint.

Once merged, both `resolveTrail` (`src/lib/readiness.ts:48`) and `layoutTrail`
(`src/lib/trailLayout.ts:49`) sort the combined list by `ordinal` value alone;
ties are broken by whatever order the query happens to return (there is no
secondary `.order()` key), which is not guaranteed stable across requests.
`layoutTrail` positions nodes by *sorted array index*, not by the raw ordinal
value, so tied stages don't literally overlap pixel-for-pixel — but they
render as an arbitrarily-ordered, unlabeled pair both claiming to be "step 0"
of the trail, and `resolveTrail`'s "lowest-ordinal unstamped ready waypoint is
active" rule (`src/lib/readiness.ts:33-35` comment) becomes nondeterministic
about which of the tied pair gets the resume marker.

**Fix shape:** either scope the merge to a single canonical document per work
(reject/ignore a second one for waypoint purposes) or make the ordinal
comparison document-aware — e.g. sort by `(document_id, ordinal)` and offset
each additional document's ordinals past the previous document's range —
before merged multi-document works go live.

### 4. `isMastered` and the Log's `.gte('level', …)` implement "stamped" independently

**Where:** `src/lib/readiness.ts:22-24`:

```ts
export function isMastered(level: number | undefined): boolean {
  return level !== undefined && level >= MASTERY_THRESHOLD;
}
```

vs. `src/db/queries/trails.ts:39-43`, which filters at the query level instead
of calling `isMastered`:

```ts
const { data: mastery, error: masteryError } = await db
  .from('concept_mastery')
  .select('concept_id, level')
  .eq('user_id', DEMO_LEARNER_ID)
  .gte('level', MASTERY_THRESHOLD);
```

Both are correct today — `.gte('level', MASTERY_THRESHOLD)` and
`level >= MASTERY_THRESHOLD` are the same comparison against the same
constant. But they are two independent implementations of one concept
("stamped"), one in a TS predicate and one in a PostgREST filter, and no test
asserts they agree. A future change to either (e.g. `isMastered` growing a
second condition, such as a recency check) would silently desync the trail's
own state from the Log's counts, and nothing would fail.

**Fix shape:** either have `listTrailsInProgress` fetch unfiltered mastery and
filter with `isMastered` in TS (costs the same `max_rows` exposure as Finding
1, so pair the fixes), or add a test that seeds mixed-level mastery rows and
asserts `listTrailsInProgress`'s stamped count matches what `resolveTrail`
would produce for the same data.

### 5. Waypoint state is color-only for stamped/active/available — WCAG 1.4.1

**Where:** `src/components/Trail/WaypointNode.tsx:41-43`:

```tsx
<span className={styles.mark} aria-hidden>
  {MARK[waypoint.state]}
</span>
```

`MARK` (line 7) maps each state to a distinct glyph (`✓ ◉ ○ ●`), but the span
carrying it is `aria-hidden` — a screen reader announces the waypoint title
and concept count but nothing that distinguishes stamped from active from
available. Sighted users get glyph *and* color; a screen reader user gets
neither, only the CSS class name change captured by `data-testid`
(line 49 area), which isn't exposed to assistive tech at all. This is exactly
the WCAG 1.4.1 (Use of Color) failure mode: state conveyed by a visual-only
channel with no text alternative. The locked state already does this right —
`blockedLabel` (line 37) narrates *why* a locked waypoint is closed — the
other three states have no equivalent narration.

Worth flagging pointedly: this project's schema carries a
`learner_accommodations` table (arriving in Plan 2 per
`docs/known-issues-v0-plan1.md`'s region note) specifically for accessibility
data. A color-only state indicator in the one component that renders the
trail is off-key with that stated priority.

**Fix shape:** give the mark visually-hidden text (e.g. a `sr-only` span
reading "Stamped" / "Active — resume here" / "Available" / "Locked") or move
the state word into an `aria-label` on the waypoint's container element.

---

## Deferred minors

Recorded during review; none block anything.

### 6. `vitest.config.ts` triggers an ESM-in-CommonJS warning

**Where:** `vitest.config.ts`, whole file. Confirmed by running `npm test`:

```
(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` in the closest package.json
```

Cosmetic today (tests still run, 24 pass) but slated to matter once Vite
flips `configLoader: 'native'`'s default. **The fix is renaming the file to
`vitest.config.mts`, not adding `"type": "module"` to `package.json`** — the
latter would flip module resolution for the entire repo (every `.js`
interpreted as ESM) to silence a warning from one config file.

### 7. `web` and `types` CI jobs are not required status checks

**Where:** `.github/workflows/ci.yml` defines four jobs — `pipeline`, `web`,
`types`, `secrets`. Checked against the live branch protection rule via
`gh api repos/:owner/:repo/branches/main/protection`, only two contexts are
required to merge: `"Pipeline tests"` and `"No committed secrets"`. `"Web
app"` (lint/test/build for the Next.js app) and `"Generated types match the
schema"` (the drift check between migrations and
`src/db/types.generated.ts`) both run on every PR but are not currently
blocking. A red `web` or `types` job would not stop a merge today.

**Fix:** a GitHub branch-protection settings change (Settings → Branches →
`main` → required status checks), adding `Web app` and `Generated types match
the schema` to the required list. Not a code change — flagged here so it
doesn't get lost the same way the migration count below did.

### 8. The spur label over-states the detour

**Where:** `src/db/queries/waypoints.ts:119-125` builds each off-trail spur's
label from *every* concept the off-trail stage teaches:

```ts
for (const stage of offTrail) {
  offTrailLabels[stage.id] = {
    title: stage.title,
    workTitle: stage.documents.works.title,
    conceptNames: (conceptsByStage.get(stage.id) ?? []).map((c) => c.name),
  };
}
```

For the demo fixture's cross-work detour, "The Memory Hierarchy" teaches two
concepts (spatial locality, temporal locality —
`pipeline/src/kb/seed_graph.py:47-66`), but only spatial locality is the
actual prerequisite for false sharing
(`pipeline/src/kb/seed_graph.py:453-457`, the `concept_edges` row). The
rendered spur label reads "spatial locality, temporal locality," overstating
what the learner is being sent off-trail to learn.

The precise dependency already exists in the data —
`concept_edges.prerequisite_id → dependent_id` — but nothing in
`getTrail()` reads `concept_edges`; it reads `stage_concepts`, which is
coarser (every concept a stage teaches, not the specific one another concept
depends on).

**Fix shape:** join `concept_edges` for the specific prerequisite concept(s)
that the on-trail stage's concepts actually depend on, instead of listing
everything the off-trail stage happens to teach.

### 9. `next lint` is deprecated

**Where:** `package.json:10`, `"lint": "next lint"`. Confirmed by running
`npm run lint`:

```
`next lint` is deprecated and will be removed in Next.js 16.
For new projects, use create-next-app to choose your preferred linter.
For existing projects, migrate to the ESLint CLI:
npx @next/codemod@canary next-lint-to-eslint-cli .
```

Passes clean today. But the `no-restricted-properties` rule in
`.eslintrc.json` is a security control — it's what keeps
`SUPABASE_SERVICE_ROLE_KEY` reads confined to `src/db/server.ts` (see Finding
5 of the branch review, now fixed in that file's docstring). That control
should migrate to the plain ESLint CLI deliberately, on its own schedule, not
get discovered broken the day Next 16 ships and removes `next lint` out from
under it.

### 10. Stale package identity

**Where:** `package.json`.
- `"main": "index.js"` (line 5) — that file does not exist; nothing in the
  Next.js app is entered through it.
- `"description": "TS Book Cataloguer"` (line 4) — predates the Erin rename;
  no longer describes the project (see the README fix in this same review
  pass).
- `"tsx": "^4.23.0"` (line 38, devDependencies) — confirmed unused: no script
  in `"scripts"` invokes `tsx`, and no other tracked file references it.

None of these break anything; all three are cheap to clean up and were left
for whoever next edits `package.json` for an unrelated reason, so the diff
doesn't read as unrelated churn.

---

## Parked — process state as of 2026-08-05

Work stopped here deliberately to start on containerisation. Three things are
outstanding, and none of them is a code defect:

**The fix wave itself is unreviewed.** Commit `8475bbf` applied all seven
findings from the whole-branch review, including a behaviour change —
`kb ingest --work-title`. Every other commit on this branch went through an
independent review before being accepted; this one did not. A scoped re-review
of `00ae1b1..8475bbf` is the outstanding step. Both suites are green (89
pipeline, 24 web) and the tree is clean, so this is a missing gate rather than
a known problem.

**The branch is not merged.** `v0-frontenddesign` is 22 commits ahead of where
it started. Local `main` is also one commit stale — it sits at `bc9d654`, behind
`293dea0`, which is already on this branch.

**`kb ingest --work-title` is new and lightly exercised.** It closes the gap
where an ingested document could never appear in the app (`documents.work_id`
was never set, and every frontend query inner-joins on it). It has three tests,
but it has not been run against a real book end to end — no stages exist until
Plan 2 builds `assemble`, so the full path cannot be exercised yet.

---

## Not this document's job

**Hosted `service_role` grants.** `supabase/migrations/20260806000002_grant_service_role.sql`'s
header says hosted stays broken until the grant migration is pushed — that
note belongs to, and now lives in,
[`docs/known-issues-v0-plan1.md`](./known-issues-v0-plan1.md#hosted-push-note),
which owns the hosted-environment story (project ref, region, migration
count). This file is scoped to the Data API / trail-rendering layer and
process gaps found alongside it.
