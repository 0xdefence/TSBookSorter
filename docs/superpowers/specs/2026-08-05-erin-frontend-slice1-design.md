# Erin — v1 Frontend, Slice 1

**Date:** 2026-08-05
**Status:** Design approved, pending spec review
**Branch:** `v0-frontenddesign`

**Related:** [v0 ingestion pipeline spec](2026-08-04-v0-ingestion-pipeline-design.md) ·
[v0 Plan 1](../plans/2026-08-04-v0-plan1-foundation-and-content.md) ·
[known issues](../../known-issues-v0-plan1.md)

---

## 1. Context

The v0 spec describes a knowledge-graph-driven learning game. Content is decomposed into
concepts, sequenced by prerequisite, and a learner progresses by demonstrating understanding
in their own words. v0 builds the graph; v1 is the game.

v0 is partially delivered. Plan 1 landed stages 1–3 — `parse`, `segment`, `traits` — plus
persistence, the run ledger and the `works` seed. **Stages 4–9 (`extract`, `resolve`, `edges`,
`cluster`, `cards`, `assemble`) are Plan 2 and unbuilt**, so no concepts, prerequisite edges,
topics, flashcards or stages exist in Postgres today.

The v0 spec anticipates this: *"The game can be built against hand-seeded rows before the
pipeline is finished."* This spec takes that path. The frontend and the remaining pipeline
stages proceed in parallel, with the schema as the contract between them.

### The app is called Erin

A design system for the app arrived alongside this brainstorm. Its thesis: Erin is a **field
journal of a learning expedition**, not a mascot app. You're on a journey, each lesson is a
waypoint, and proving what you learned earns a stamp in your log. This keeps the gamification
credible to adult developers.

**Naming note.** The thesis as written derives from *errand* — literally "a task you go out and
complete." The app is Erin, which does not carry that etymology. The expedition aesthetic stands
on its own merits and nothing in this spec depends on the wordplay, but the thesis paragraph in
the design system needs a different justification. Flagged, not blocking.

### Two conflicts with the v0 spec, resolved here

**Dungeon vs. expedition.** v0 decision #2 is "work as dungeon, chapters as stages, boss gates
each stage." The design system is explicitly anti-dungeon-crawler. **The design system wins** as
the newer and more considered position. `dungeon`, `boss` and `XP bar` retire in favour of
`trail`, `waypoint`, `stamp` and `log`. §3 gives the full mapping.

**Linear trail vs. DAG.** The design system's Quest Map is a single vertical line — Quest 1 → 2 →
3 → 4. But `stage_prereqs` after transitive reduction is a directed acyclic graph with cross-work
edges: a waypoint in book C can be gated by a waypoint in book A. A purely linear trail cannot
express that, and building one would make the graph work in stages 6–9 decorative.

Resolved as **trail spine with off-trail spurs** (§5.2): each work reads as a linear trail,
preserving the topographic aesthetic, and cross-work prerequisites appear as short labelled
spurs branching off it.

---

## 2. Scope

### The slice

One hand-seeded work, walked end to end:

> land on the Log → open its trail → enter a waypoint → read the brief → clear the card gate →
> write the log entry → get stamped → the next waypoint unlocks.

This is a vertical slice rather than a horizontal layer because it cuts through every place the
design can be wrong: the Postgres contract, the grading rubric, and the signature Stamp moment.
A horizontal build — the whole map first, then the whole exercise — would not surface a bad
grading rubric until late.

### In scope

1. The remaining v0 schema migrations (§4) — a hard prerequisite, currently missing
2. The Log (home), and a thin library list
3. The trail view — waypoints in locked / active / stamped states, one cross-work detour spur,
   readiness derived from `stage_prereqs`
4. The waypoint brief, with inline detour excerpts
5. The card gate — batched grading, concept-level gate rule
6. The log entry — batched per-concept grading, the Stamp, the draft mark
7. Writes to `concept_mastery`
8. A seed command producing a realistic demo graph across two works

### Out of scope for slice 1

Streaks, XP, levels. The journal / log history view. Accommodations onboarding. Personalised
chunk cost weighting. Route mode selection (critical path vs. mastery). Spaced repetition.
Self-serve upload. Authentication and accounts. Topic regions on the map.

Every one of those has schema support already. None is needed to learn whether the core loop
feels right, which is the only question slice 1 exists to answer.

### Decomposition of the rest

"The Erin frontend" is too large for one spec. The remainder, in no fixed order:

| # | Sub-project | Owns |
|---|---|---|
| 1 | Shell & Log | *(partly in slice 1)* full library, catalogue-vs-ingested states |
| 2 | The Trail | *(partly in slice 1)* topic regions, route mode selection |
| 3 | Progression | streaks, journal history, cross-book credit surfacing |
| 4 | Profile | accommodations onboarding, preferences feeding cost weighting |
| 5 | Accounts | auth, RLS policies, multi-user |

Each gets its own spec → plan → implementation cycle.

---

## 3. Vocabulary

One vocabulary, mapped to the schema, so there is no ambiguity between spec, design system and
code. Both the design system's "Quest" language and the v0 spec's "dungeon/boss" language retire.

| Schema | Erin calls it | Notes |
|---|---|---|
| `works` | **Trail** | one book = one trail |
| `stages` | **Waypoint** | chapter-bounded |
| `stage_prereqs` within a work | the trail spine | rendered as the vertical line |
| `stage_prereqs` across works | **Detour** | rendered as an off-trail spur |
| `concepts` | **Concepts** | plain word, deliberately unmetaphored — it is the honest one |
| `flashcards` | **Cards** | |
| the written note | **Log entry** | |
| `concept_mastery.level` ≥ 0.7 for all stage concepts | **Stamped** | full amber stamp |
| partial | **Draft mark** | dotted outline, names what is missing |

---

## 4. Prerequisite — the schema does not exist yet

Live migrations create five tables — `works`, `documents`, `sections`, `chunks`, `pipeline_runs`
— and eight of the spec's fifteen enums. **`concepts`, `concept_aliases`, `concept_edges`,
`broken_edges`, `topics`, `concept_teachings`, `flashcards`, `flashcard_concepts`, `stages`,
`stage_concepts`, `stage_prereqs`, `raw_concepts`, the embedding tables, `concept_merge_reviews`
and every `learner_*` table are absent.**

Building "against hand-seeded rows" therefore begins with a migration, not a component.

**Decision: land the full remaining schema from v0 spec §4.3–4.9, not only the tables slice 1
touches.** A partial migration means a second pass later that Plan 2 would have had to write
regardless. It is mechanical, already specified exactly, and unblocks Plan 2 as a side effect.

Two constraints carry over:

- **RLS on every table in the same migration that creates it.** This is enforced, not merely
  documented — `pipeline/tests/test_migrations.py::test_row_level_security_is_enabled_on_every_table`
  fails on any public table without it.
- **The embedding column width is fixed by the local embedding model** and must be confirmed
  before the migration runs (v0 spec §12 item 1). Slice 1 does not read embeddings, but the
  migration creates the columns, so the open item lands here.

---

## 5. Screens

### 5.1 Routes

```
/                            The Log — trails in progress, next waypoint, resume
/library                     all works · ingested vs. catalogue-only
/trail/[workId]              the trail — waypoints, spurs, readiness
/waypoint/[stageId]          the brief — what to read, what to watch for, detours
/waypoint/[stageId]/cards    the card gate
/waypoint/[stageId]/note     the log entry → Stamp or draft mark
```

The design system's Lesson/Exercise distinction maps onto this directly.
`/waypoint/[stageId]` is the paper-toned journal-entry screen with generous whitespace.
`/cards` and `/note` are the darker focused workspace, with the note textarea as the
unambiguous focal point and everything else receding.

### 5.2 The trail

Trail spine with off-trail spurs. The spine is the work's own waypoint order; a spur is a
cross-work `stage_prereqs` edge, rendered as a short branch labelled with the concept it
supplies and the work it comes from.

```
  ░░ contour lines ░░

        ●  Waypoint 4          locked      --ink-600
        │
        ◉  Waypoint 3          active      amber, gentle pulse
        │───┐
        │   ○ Gradient Descent             the detour
        │     from another log
        │   ┗━ detour · 2 waypoints
        │
        ✓  Waypoint 2          stamped     jade mark
        │
        ✓  Waypoint 1          stamped
```

**Readiness** is computed from `stage_prereqs` against `concept_mastery`, per v0 spec §5:
`readiness(waypoint) = |mastered ∩ prerequisites| / |prerequisites|`, where *mastered* means
`concept_mastery.level ≥ 0.7` — the same constant as the stamp threshold (§7.2), named once and
shared.

Three states, and exactly one waypoint per trail is active:

| State | Rule | Rendering |
|---|---|---|
| **Stamped** | already stamped | jade mark |
| **Active** | the lowest-ordinal unstamped waypoint with readiness 1.0 | amber, gentle pulse |
| **Available** | readiness 1.0, but not the lowest such | amber outline, no pulse |
| **Locked** | readiness < 1.0 | `--ink-600` |

The distinction between active and available matters: several waypoints can be ready at once, but
the pulse means "resume here" and must be unambiguous. A locked waypoint **names what is missing
and where to get it** — "Complete Waypoint 2 to unlock this waypoint" rather than a bare padlock,
per the design system's voice rule that empty and locked states read as invitations.

Waypoint state is **derived entirely from `concept_mastery`**. Nothing else is persisted — in
particular, "I've read it" (§5.3) is navigation only and writes no row. This keeps the trail
truthful: it shows what you have demonstrated, never what you have clicked.

### 5.3 The waypoint brief

Erin is a **companion to reading, not a reader**. The brief tells you what to read in your own
copy; it does not render the chapter.

Short quoted excerpts do appear inline where they earn it — specifically for a detour concept,
so following a spur does not always mean fetching a second physical book. Excerpts are
definition-length, sourced from the chunk that `concepts.first_taught_chunk_id` points at, and
attributed with work and page.

```
WAYPOINT 3 · CPU Cache
────────────────────────────────
Read   Ch. 3, pp. 41–58
       The Art of Writing Efficient Programs

Watch for
  · cache line
  · spatial locality
  · false sharing

Detour · spatial locality
  ┌──────────────────────────────┐
  │ "Data used together is       │
  │  stored together"            │
  │  — Systems, p. 212           │
  └──────────────────────────────┘

              [ I've read it → ]
```

### 5.4 The Stamp and the draft mark

The design system's one orchestrated moment. A hand-stamp seal animates on in a single decisive
motion — 150–200ms scale-and-settle, slight rotation for texture, amber ink, ease-out rather
than a bouncy spring. Everything else in the UI stays quiet so this lands.

Partial credit gets a **draft mark** instead: a dotted outline with the per-concept shortfalls
named inline, inviting revision rather than signalling failure.

```
DRAFT MARK  · · · · · ·

  cache line          0.9  ✓
  spatial locality    0.8  ✓
  false sharing       0.3  —

  Missing: why two threads writing to
  neighbouring addresses costs you,
  even when they never share data.

              [ revise log entry → ]
```

**Reduced motion** replaces the stamp animation with an instant fade-and-mark. This is asserted
in tests (§10), not left to good intentions.

---

## 6. Data access

RLS is enabled with no policies — deny-all for `anon` and `authenticated`. The migration comment
states plainly that those roles are the boundary it exists to draw. Client-side Supabase reads
are therefore impossible until policies exist.

| | Approach | Trade-off |
|---|---|---|
| **A** ← chosen | Server Components read Postgres with the service-role key; grading in a Route Handler | RLS deny-all stays intact. The OpenRouter key is server-side by construction. Nothing sensitive reaches the browser. Cost: no client-side realtime, every interaction is a server round-trip — acceptable at single-player scale |
| B | Write permissive `anon` read policies now, fetch client-side | Snappier and more conventional. But it means writing throwaway policies for a `user_id` that does not exist yet, and rewriting them when auth lands |
| C | Route Handlers for everything, client components fetch | Uniform, portable to a future mobile client. Pure overhead today — a hand-written API layer whose only consumer lives in the same repo |

**A**, with the boundary written into the code rather than merely intended:

- A single `src/db/server.ts`, marked `import 'server-only'`, is the only module holding the
  service-role key.
- No Supabase import appears in any client component. This is a lint rule, not a convention.
- When auth arrives, reads move to the anon key plus RLS policies, and `server.ts` is the only
  file that changes.

**Types are generated**, via `supabase gen types typescript`, checked in, and regenerated by an
npm script. This is what makes "Postgres is the interface" a claim TypeScript enforces rather
than a slogan — a schema change that breaks the app fails at compile time.

**Single player.** No auth, so `user_id` is one hard-coded UUID constant in `src/db/learner.ts`.
One constant to delete when accounts arrive.

---

## 7. The grading contract

Two structured calls per waypoint. Both server-side, both batched, both via OpenRouter using the
same PydanticAI-equivalent pattern the pipeline uses — schema-validated output with client-side
validation and retry regardless of native support (v0 spec §6, decision #19).

### 7.1 Call 1 — the card gate

**Input** per card: question, canonical answer, the learner's answer, and the card's
`concept_ids` from `flashcard_concepts`.
**Output** per card: `{ correct: boolean, confidence: number }`.

One call for all of a waypoint's cards, not one call per card.

**Gate rule: the gate opens when every concept in `stage_concepts` that has at least one card has
at least one correct card.**

Not a blunt percentage across all cards. A percentage lets you clear the gate while recalling
nothing whatsoever about one concept — and that is precisely the concept the log entry will then
fail on, which makes the gate worse than useless because it gave false assurance.

Recall per concept = fraction of that concept's cards answered correctly, via
`flashcard_concepts`.

**Concepts with no cards are exempt from the gate**, not treated as failures. A concept the card
generator produced nothing for must not make a waypoint permanently unenterable — the log entry
still assesses it, so it is not skipped, only ungated.

**Retry re-asks only the cards answered incorrectly**, not the whole set. Retries are unlimited.

### 7.2 Call 2 — the log entry

**Input:** the concepts in `stage_concepts` with their definitions, plus the learner's written
note.
**Output** per concept: `{ level: number, missing: string | null }`.

- Every concept ≥ **0.7** → **Stamp**.
- Otherwise → **draft mark**, listing shortfalls with their `missing` text.

**The stamp is judged on this note's scores, never on merged mastery.** If you already mastered
*cache line* at 0.9 on another trail and this note scores it 0.4, the waypoint does not stamp.
Prior credit unlocks waypoints; it does not write them for you. This keeps the two mechanisms
cleanly separated:

| Mechanism | Reads | Effect |
|---|---|---|
| Readiness (§5.2) | merged `concept_mastery.level` | unlocks waypoints — cross-book credit lives here |
| Stamp (§7.2) | this note's per-concept scores | earns the stamp — always your own words, this time |

The threshold is a single named constant shared with §5.2, tunable, and the first thing to
revisit if stamping feels too easy or too punishing.

### 7.3 Reconciling two signals

The cards and the note both produce evidence, and `concept_mastery.level` is a single number.
They do not compete, because **they measure different quantities**:

- **Cards measure recall.** Can you retrieve it?
- **The note measures understanding.** Can you explain it?

`concept_mastery.level` is set by the note alone. Card results land in `evidence` as
corroboration and never touch `level`.

This turns the apparent conflict into a signal worth having: a concept with high recall and low
understanding is a **nameable state** — *"you can recall this, you can't yet explain it"* — which
is exactly the mentor-annotating-your-log voice the design system asks for.

### 7.4 Writing mastery

```
level    = max(existing, note_level)
evidence = appended, not replaced:
           { stage_id, note_level, card_recall, model,
             prompt_version, graded_at }
```

`max()` because a worse note should never demote you and there is no spaced repetition in slice 1
to justify decay. When SRS arrives it replaces this rule outright — noted so that the successor
spec knows this is a placeholder with a known expiry, not a considered permanent policy.

Cross-book credit falls out of this for free: mastery attaches to concepts, so a concept mastered
on one trail is already mastered when another trail's waypoint asks for it.

---

## 8. Seeding

Slice 1 needs a hand-authored fixture shaped like what Plan 2 will eventually produce.

**Seed against a real work.** *The Art of Writing Efficient Programs* is already a `works` row
from Plan 1 Task 12, and it is the book the v0 spec itself keeps reaching for — cache lines,
false sharing, the `vectorisation` collision. Seeding it means the fixture reads honestly and the
vocabulary on screen matches the vocabulary in the spec.

**Shape:** a `kb seed-graph --demo` command producing four waypoints across two works.

- **3 waypoints** on *Efficient Programs* — the primary trail. ~8 concepts each, chained by
  `stage_prereqs`, ~6 cards per waypoint.
- **1 waypoint** on a **second** work, made a prerequisite of waypoint 3 via a cross-work
  `stage_prereqs` row.

The second work exists solely to make the detour spur real. A trail with no spur cannot validate
the one topology decision this design makes, and the spur is the element most likely to be wrong
in layout.

**Implemented in Python beside the pipeline** (`pipeline/src/kb/seed_graph.py`), not as raw SQL,
so it reuses the existing `persist.py` helpers instead of rotting into a second and divergent way
of writing these rows. Idempotent, keyed on a fixed `resolution_version` of `demo-seed-v1`, so
re-running replaces cleanly.

**Honest caveat.** The fixture is an invention of what good extraction output looks like. If real
GLM 5.2 output differs materially — noisier concepts, many more per stage, weaker definitions —
some UI assumptions break, most likely *"~8 concepts fits comfortably on a screen."* That is the
accepted cost of building in parallel. The mitigation is that the concept list in the brief and
the shortfall list in the draft mark must both handle 25 concepts without falling over, and that
is a test (§10), not an aspiration.

---

## 9. What happens to the existing `src/`

The TypeScript learning-project fixtures are superseded. `works` was seeded from `bookShelf.ts`
in Plan 1 Task 12, so the array is now a duplicate source of truth for data Postgres owns.

| Path | Fate | Why |
|---|---|---|
| `src/data/bookShelf.ts` | **moved** to `pipeline/fixtures/bookShelf.ts` | see below |
| `src/data/{userBase,userLogs,notePad}.ts` | deleted | the database owns this now |
| `src/query/*` | deleted | they query in-memory arrays; each becomes a Postgres query |
| `src/types/types.ts` | replaced | by generated Supabase types |
| `src/index.ts` | deleted | the `console.log` scratchpad |

**`bookShelf.ts` cannot simply be deleted.** `kb seed` reads it as the source of the `works`
catalogue (`pipeline/src/kb/cli.py`, default argument), and `pipeline/tests/test_seed.py` depends
on it. Deleting it breaks the pipeline and a passing test.

It moves to `pipeline/fixtures/bookShelf.ts` rather than being deleted, because it stopped being
application code the moment Task 12 ran — it is now *pipeline input data* that happens to be
written in TypeScript syntax. The CLI's default path and the seed test update with it. It is
never imported by the Next.js app.

`User.skillLevel` and difficulty-as-a-gate go with them. v0 spec decision #10 already retired
both; keeping them would give the app a second sequencing authority that disagrees with the
graph, which is the exact failure that decision exists to prevent.

`src/` is effectively emptied and rebuilt as the Next.js app. Worth stating plainly because it is
the entire current TypeScript codebase, but nothing in it survives contact with the schema.

---

## 10. Testing

Four layers, cheapest and most deterministic first.

**1 — Pure functions.** Trail layout (waypoint and spur geometry), readiness computation from
`stage_prereqs`, the card gate rule, the stamp threshold, the `max()` mastery merge. All
deterministic. The gate rule is the single most likely thing here to be subtly wrong, and it is
fully testable without a database or a model.

**2 — Grading contract, record/replay.** Capture real GLM 5.2 responses once for both calls,
replay in tests. This makes the two riskiest calls in the app deterministic and free to exercise,
using the same pattern the pipeline already established for its LLM stages.

**3 — Component tests on the states that are easy to forget.** A locked waypoint. A waypoint with
zero concepts. A waypoint with 25 concepts. A note scoring 0.69 on exactly one concept. A grading
call that times out. A spur pointing at a work with no ingested document. These are where a
pretty happy-path UI quietly breaks.

**4 — One end-to-end walk.** Seed → Log → trail → waypoint → cards → note → stamped → next
waypoint unlocked. This is the assertion that the slice works; everything above it is detail.

**Reduced motion is asserted, not assumed.** With `prefers-reduced-motion: reduce`, the Stamp
must render as an instant fade-and-mark with no scale, rotation or spring.

---

## 11. Decision log

| # | Decision | Rationale |
|---|---|---|
| 1 | Build against hand-seeded rows, in parallel with Plan 2 | Sanctioned by v0 spec §3; the schema is the contract, so neither side blocks the other |
| 2 | Design system supersedes the dungeon metaphor | Newer and more considered; keeps gamification credible to adult developers |
| 3 | Trail spine with off-trail spurs | Preserves the topographic aesthetic while staying honest to the DAG. A linear trail would make stages 6–9 decorative |
| 4 | Vertical slice through the whole loop, not horizontal layers | Cuts through every place the design can be wrong — schema contract, grading rubric, the Stamp — at once |
| 5 | Land the full remaining schema, not a subset | A partial migration means a second pass Plan 2 would have written anyway |
| 6 | Companion to reading, with short inline excerpts | Fits the field-journal thesis; avoids rendering whole copyrighted chapters; keeps detours resolvable without a second physical book |
| 7 | Per-concept grading from one note | Honest to `concept_mastery`'s shape; makes the draft mark instructive rather than merely a lower number |
| 8 | Cards graded in one batched call, gated per concept | One call not twelve; a percentage gate gives false assurance on exactly the concept the note will fail |
| 9 | Cards set recall, the note sets `level` | Two signals measuring different quantities cannot compete for authority. Yields "recalls it, can't explain it" as a usable state |
| 9b | Stamps judged on this note; readiness on merged mastery | Prior credit unlocks a waypoint but never writes it for you — the stamp is always your own words, this time |
| 10 | `level = max(existing, new)` | No SRS in slice 1 to justify decay. Explicitly a placeholder with a known expiry |
| 11 | Server Components + service role; no client-side Supabase | RLS deny-all stays intact and unweakened; the OpenRouter key is server-side by construction |
| 12 | Generated Supabase types, checked in | Makes "Postgres is the interface" compile-time enforced rather than aspirational |
| 13 | Seed a real catalogue work, two trails, one spur | The spur is the only way to validate the topology decision; a single-trail fixture cannot |
| 14 | Seed written in Python beside the pipeline | Reuses `persist.py`; prevents a second divergent way of writing these rows |
| 15 | Delete `src/data`, `src/query`, `src/types` | Duplicate source of truth for data Postgres now owns; `skillLevel` is a second sequencing authority |
| 16 | `bookShelf.ts` moves to `pipeline/fixtures/` rather than being deleted | It is pipeline input data, not app code — `kb seed` and `test_seed.py` both read it |

---

## 12. Open items to confirm before implementation

1. **Embedding model output dimension** — inherited from v0 spec §12 item 1, and it lands here
   because this spec's migration creates the `vector(N)` columns. Confirm before running it.
2. **Grading model** — v0 spec §12 item 7 deferred this to v1. GLM 5.2 and Sonnet 5 are both
   viable. Grading is low-volume and high-stakes, and unlike bulk extraction its cost is
   negligible, so the cheaper-model argument is weaker here. Recommendation: benchmark both on
   the seed fixture's concepts before choosing.
3. **The 0.7 stamp threshold** — a guess. Tune once real notes exist.
4. **Second work for the detour spur** — which catalogue work supplies the prerequisite. Pick one
   whose subject genuinely precedes *Efficient Programs* so the fixture is not nonsense.
5. **Concepts-per-waypoint ceiling** — the fixture assumes ~8. Real extraction may produce far
   more. The UI must degrade gracefully at 25; whether it needs to at 100 is unknown until Plan 2
   produces real output.
6. **The design system's naming thesis** — the *errand* etymology does not survive the rename to
   Erin (§1). Needs a replacement justification, or a different name.
