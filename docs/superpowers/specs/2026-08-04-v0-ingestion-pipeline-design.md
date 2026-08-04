# v0 — Content Ingestion Pipeline

**Date:** 2026-08-04
**Status:** Design approved, pending spec review
**Branch:** `worktree-data-modellingforv0`

---

## 1. Context

TSBookSorter today is a TypeScript learning project: a strict-typed, in-memory catalogue of 39 technical books with pure query functions over hand-written fixture arrays. There is no persistence, no write path, and no runtime surface beyond a `console.log` scratchpad.

The product it is becoming is **a knowledge-graph-driven learning game**. Content is decomposed into topic-level concepts, those concepts are sequenced by prerequisite relationships, and a learner progresses by demonstrating understanding in their own words. The campaign map players see is a *rendering* of that graph.

Everything downstream — the campaign, flashcards, mastery, personalised routing — depends on the graph existing and being correct. **Ingestion is the keystone, so it is v0.** The game is v1 and gets its own spec.

### Product decisions already made

| Decision | Value |
|---|---|
| Users | Single player for now; built so accounts can be added later |
| Campaign shape | Each work is a dungeon; stages are chapters; a boss gates each stage |
| Boss | Flashcards summarise the stage; the learner writes a note, graded on understanding in their own words |
| Stack | Python pipeline (offline) · Supabase Postgres + pgvector · Next.js + TypeScript for v1 |
| Models | **GLM 5.2 via OpenRouter** for all generation, driven by **PydanticAI**; embeddings run **locally** (BGE-M3, 1024d) |
| Integration | **Postgres is the interface between Python and TypeScript — not HTTP** |

---

## 2. Scope

### In scope for v0

A Python CLI that takes a source file and produces, in Supabase Postgres, a sequenced and topic-clustered representation of its content, with everything the v1 game and its route planner need.

1. Parsing EPUB, PDF and Markdown into documents and sections
2. Segmenting into content-addressed chunks
3. Computing intrinsic chunk traits (readability, math/code density, language, exposition style)
4. Extracting concepts and their assumed prerequisites per chunk
5. Resolving concepts to canonical entities across the whole library, with a human review queue
6. Inferring a prerequisite DAG, including cycle detection and breaking
7. Clustering concepts into topics
8. Generating flashcards
9. Assembling game-facing stages, stage prerequisites, and route-planning primitives (`depth`, `foundation_size`, costed `concept_teachings`)

### Explicitly out of scope for v0

Any UI. XP, levels, streaks. Spaced-repetition scheduling. Note grading. Authentication. Next.js. OCR for scanned PDFs. Route *selection* (needs a learner — v1). Populating learner profile tables (v0 defines them; v1 fills them).

**v0 does not know a game exists.** It describes content. The app matches learners to it.

### Verification

v0 is verified by inspecting rows in Supabase and by running a greedy set cover by hand against `concept_teachings` to confirm a sensible curriculum falls out. No UI is required to know whether it worked.

---

## 3. Architecture

Python never becomes a service the app calls. It is an **offline pipeline** run per source. It writes rows; the Next.js app reads them.

```
  ┌─ Python pipeline (offline, run per source) ──────────────┐
  │  parse → segment → traits → extract → resolve →          │
  │  edges → cluster → cards → assemble                      │
  └───────────────────────────┬──────────────────────────────┘
                              │ writes
                    ┌─────────▼──────────┐
                    │ Supabase Postgres  │  works, documents, sections, chunks,
                    │ + pgvector         │  raw_concepts, concepts, concept_edges,
                    │                    │  topics, flashcards, stages, learner_*
                    └─────────▲──────────┘
                              │ reads / writes game state
  ┌───────────────────────────┴──────────────────────────────┐
  │  Next.js + TypeScript (v1) — map, stages, XP, notes       │
  │  note grading: OpenRouter call, inline (model TBD in v1)   │
  └──────────────────────────────────────────────────────────┘
```

### Why the database is the interface

- **The contract is a schema, not an API.** No CORS, no service auth, no version negotiation, no keeping two deploys in sync.
- **Neither side blocks the other.** The game can be built against hand-seeded rows before the pipeline is finished; the pipeline can be rewritten without the app noticing.
- **Python lands where it is genuinely better** — batch corpus processing, embeddings, graph algorithms, notebook iteration — and stays out of the request path.
- **Runtime work stays in TypeScript.** Note grading must be fast and is one API call; Python would only add latency. If a fine-tuned local grader is ever wanted, *that one endpoint* becomes a service. Nothing else moves.

Cost: adding a source is not self-serve — it means running a CLI command, not clicking upload. For a single player with 39 books, acceptable.

---

## 4. Data model

Supabase Postgres with the `vector` extension enabled.

### 4.1 Enums

```sql
create type work_kind          as enum ('book','paper','course','article');
create type source_kind        as enum ('epub','pdf','markdown','html');
create type section_origin     as enum ('canonical','synthetic');
create type chunk_strategy     as enum ('canonical_section','semantic_split','fixed_window');
create type exposition_style   as enum ('formal','analogy','worked_example','visual','narrative');
create type difficulty         as enum ('beginner','intermediate','advanced','expert');
create type edge_source        as enum ('llm_assumes','document_order','manual');
create type teaching_role      as enum ('introduces','develops','applies','assumes');
create type card_kind          as enum ('recall','definition','application');
create type review_status      as enum ('pending','approved','rejected');
create type pipeline_stage     as enum ('parse','segment','traits','extract','resolve',
                                        'edges','cluster','cards','assemble');
create type run_status         as enum ('running','complete','failed','partial');
create type accommodation_kind as enum ('audio_input','audio_output','extended_time',
                                        'high_spacing','short_chunks','plain_language','captions');
create type profile_source     as enum ('self_declared','observed');
create type aptitude_dimension as enum ('numeric','verbal','spatial','code');
```

### 4.2 Content layers

Three layers, because a `Book` row cannot represent a paper with no book, a book owned in two formats, or a catalogue entry not yet ingested (36 of the current 39).

```sql
-- LAYER 1 — the intellectual thing. What the campaign is "about".
create table works (
  id                 uuid primary key default gen_random_uuid(),
  kind               work_kind not null,
  title              text not null,
  authors            text[] not null default '{}',
  subjects           text[] not null default '{}',
  stated_difficulty  difficulty,        -- DESCRIPTIVE ONLY. Never gates, never sequences.
  summary            text,
  page_count         int,               -- display only; often null
  created_at         timestamptz not null default now()
);

-- LAYER 2 — the artifact actually parsed. A work may have several.
create table documents (
  id             uuid primary key default gen_random_uuid(),
  work_id        uuid references works(id) on delete cascade,  -- nullable: loose PDFs
  kind           source_kind not null,
  source_uri     text not null,
  content_hash   text not null unique,      -- sha256 of the raw bytes
  parser_version text not null,
  parsed_at      timestamptz not null default now()
);

create table sections (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  parent_id   uuid references sections(id) on delete cascade,
  ordinal     int  not null,
  depth       int  not null default 0,
  title       text not null,
  origin      section_origin not null,      -- 'canonical' (real TOC) | 'synthetic' (inferred)
  unique (document_id, parent_id, ordinal)
);

-- LAYER 3 — the atomic unit. Everything downstream hangs off this.
create table chunks (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references documents(id) on delete cascade,
  section_id   uuid references sections(id) on delete set null,
  ordinal      int  not null,                -- global order within document
  text         text not null,
  content_hash text not null,                -- sha256(text) — the idempotency anchor
  token_count  int  not null,
  char_start   int  not null,
  char_end     int  not null,
  page_start   int,                          -- NULL for EPUB — pages do not exist there
  page_end     int,
  strategy     chunk_strategy not null,

  -- intrinsic traits (stage 3) — describe content, know nothing about learners
  reading_level real,                        -- Flesch–Kincaid grade
  math_density  real,                        -- fraction of tokens in formulae
  code_density  real,
  has_diagrams  boolean,
  language      text,                        -- BCP-47
  exposition    exposition_style,

  unique (document_id, ordinal),
  unique (document_id, content_hash)
);
```

`sections.origin` makes the "canonical chapters where possible, chunk where messy" requirement explicit rather than implicit. The UI can honestly show *"Chapter 3: CPU Cache"* for one work and *"Section 3: Cache Behaviour (inferred)"* for another instead of pretending they are the same quality of data.

### 4.3 Concepts

```sql
-- Verbatim LLM output. NEVER mutated. The most valuable decision in this schema.
create table raw_concepts (
  id             uuid primary key default gen_random_uuid(),
  chunk_id       uuid not null references chunks(id) on delete cascade,
  name           text not null,
  definition     text not null,
  assumes        text[] not null default '{}',   -- unresolved names, as the model said them
  model          text not null,
  prompt_version text not null,
  extracted_at   timestamptz not null default now(),
  concept_id     uuid references concepts(id)    -- filled by stage 5; NULL until resolved
);

-- Canonical, deduped across the WHOLE library. Enables cross-book credit.
create table concepts (
  id                    uuid primary key default gen_random_uuid(),
  canonical_name        text not null,
  definition            text not null,
  domain                text,                    -- disambiguator: 'systems' vs 'ml'
  topic_id              uuid references topics(id),
  first_taught_chunk_id uuid references chunks(id),
  depth                 int,                     -- longest path from a root concept
  foundation_size       int,                     -- |ancestors| — total scaffolding required
  resolution_version    text not null,           -- which clustering run produced this row
  unique (canonical_name, domain)
);

create table concept_aliases (
  concept_id uuid not null references concepts(id) on delete cascade,
  alias      text not null,
  primary key (concept_id, alias)
);
```

**The identity problem this solves.** In this library, *"vectorisation"* in *The Art of Writing Efficient Programs* means SIMD — packing operations into wide CPU registers. *"Vectorisation"* in *AI and Machine Learning for Coders* means turning text into embedding vectors. Same string, unrelated concepts. Merging them would make the graph claim that CPU cache lines are a prerequisite for NLP, and every downstream stage would inherit the corruption while the map still looked fine.

Three defences:

1. **Cluster on the embedding of `name + definition`, never the name alone.** The two vectorisations have wildly different definitions and separate cleanly in embedding space where they collide on string match.
2. **`domain` as an explicit disambiguator**, with uniqueness on the pair.
3. **`resolution_version` on every concept.** Retuning the threshold writes a new generation instead of mutating the old one, so two runs can be diffed to see exactly what merged differently.

### 4.4 Edges, topics, teachings

```sql
create table concept_edges (
  id                uuid primary key default gen_random_uuid(),
  prerequisite_id   uuid not null references concepts(id) on delete cascade,
  dependent_id      uuid not null references concepts(id) on delete cascade,
  confidence        real not null check (confidence >= 0 and confidence <= 1),
  source            edge_source not null,
  evidence_chunk_id uuid references chunks(id),      -- why this edge exists
  unique (prerequisite_id, dependent_id, source),
  check (prerequisite_id <> dependent_id)            -- self-loops blocked in the DB
);

create table broken_edges (               -- what cycle-breaking removed, and why
  id                uuid primary key default gen_random_uuid(),
  prerequisite_id   uuid not null references concepts(id) on delete cascade,
  dependent_id      uuid not null references concepts(id) on delete cascade,
  confidence        real not null,
  scc_size          int  not null,
  broken_at         timestamptz not null default now()
);

create table topics (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  ordinal     int
);

-- Which chunks teach which concept, and what it costs to learn it there.
-- This is what makes "best explanation across the library" possible.
create table concept_teachings (
  concept_id  uuid not null references concepts(id) on delete cascade,
  chunk_id    uuid not null references chunks(id)   on delete cascade,
  role        teaching_role not null,
  quality     real,                     -- how good is this exposition of THIS concept, 0..1
  cost_tokens int not null,             -- reading cost, from the chunk
  primary key (concept_id, chunk_id)
);
```

### 4.5 Cards and stages

```sql
create table flashcards (
  id             uuid primary key default gen_random_uuid(),
  chunk_id       uuid not null references chunks(id) on delete cascade,
  kind           card_kind not null,
  question       text not null,
  answer         text not null,
  model          text not null,
  prompt_version text not null
);

create table flashcard_concepts (        -- a card may test several concepts
  flashcard_id uuid not null references flashcards(id) on delete cascade,
  concept_id   uuid not null references concepts(id)   on delete cascade,
  primary key (flashcard_id, concept_id)
);

create table stages (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  section_id  uuid references sections(id) on delete set null,
  ordinal     int  not null,
  title       text not null,
  chunk_start int  not null,             -- inclusive chunk ordinal
  chunk_end   int  not null,             -- inclusive
  page_start  int,
  page_end    int,
  unique (document_id, ordinal)
);

create table stage_concepts (
  stage_id   uuid not null references stages(id)   on delete cascade,
  concept_id uuid not null references concepts(id) on delete cascade,
  primary key (stage_id, concept_id)
);

-- Derived from concept_edges, then transitively reduced.
create table stage_prereqs (
  stage_id            uuid not null references stages(id) on delete cascade,
  prerequisite_stage_id uuid not null references stages(id) on delete cascade,
  primary key (stage_id, prerequisite_stage_id),
  check (stage_id <> prerequisite_stage_id)
);
```

### 4.6 Embeddings

Separate typed tables rather than one polymorphic table, so foreign keys keep referential integrity.

```sql
create extension if not exists vector;

-- Dimension is fixed per column and set by the embedding model.
-- OpenRouter has NO embeddings endpoint at all — see §6. Embeddings run locally via
-- sentence-transformers (BGE-M3 or equivalent, 1024 dims). Confirm the exact model's
-- output dimension before running this migration: changing it later means a new
-- column or table, not an ALTER.

create table raw_concept_embeddings (
  raw_concept_id uuid primary key references raw_concepts(id) on delete cascade,
  model          text not null,
  embedding      vector(1024) not null
);

create table concept_embeddings (
  concept_id uuid primary key references concepts(id) on delete cascade,
  model      text not null,
  embedding  vector(1024) not null
);

create table chunk_embeddings (          -- used by semantic splitting and synthetic sections
  chunk_id  uuid primary key references chunks(id) on delete cascade,
  model     text not null,
  embedding vector(1024) not null
);
```

### 4.7 Concept merge review queue

Merges above a size threshold are proposed, not applied, until approved. This is the human gate on exactly the operation that can corrupt the graph.

```sql
create table concept_merge_reviews (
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
```

### 4.8 Learner profile (defined in v0, populated in v1)

**Accommodations are stored, diagnoses are not.** Not "has dyslexia" — "prefers audio input", "needs high spacing", "prefers short chunks".

Three reasons, and they compound. The app never needs the diagnosis, only the behaviour — storing the diagnosis forces every consumer to independently translate a medical fact into a UI decision, and that logic will drift. It works for people without a diagnosis, who are exactly the people diagnosis-keyed accommodation excludes. And it is the difference between ordinary preference data and special-category health data under GDPR Article 9 — cheap to get right now, painful to retrofit once there are real users.

```sql
create table learner_profiles (
  user_id   uuid primary key,
  languages text[] not null default '{}',   -- BCP-47, ordered by fluency
  interests text[] not null default '{}'    -- 'music','football' → analogy sourcing
);

create table learner_accommodations (
  user_id uuid not null,
  kind    accommodation_kind not null,
  value   jsonb,
  source  profile_source not null,
  primary key (user_id, kind)
);

create table learner_aptitudes (
  user_id   uuid not null,
  dimension aptitude_dimension not null,
  level     real not null,
  source    profile_source not null,        -- self-report seeds; behaviour refines
  primary key (user_id, dimension)
);

-- Mastery attaches to CONCEPTS, not stages. This is what enables cross-book credit:
-- master gradient descent in one book, and the next book's stage on it already knows.
create table concept_mastery (
  user_id    uuid not null,
  concept_id uuid not null references concepts(id) on delete cascade,
  level      real not null check (level >= 0 and level <= 1),
  evidence   jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, concept_id)
);
```

### 4.9 Run ledger

```sql
create table pipeline_runs (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid references documents(id) on delete cascade,
  stage       pipeline_stage not null,
  input_hash  text not null,
  status      run_status not null,
  model          text,
  prompt_version text,
  tokens_in   int,
  tokens_out  int,
  error       jsonb,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  unique (document_id, stage, input_hash)
);
```

---

## 5. Why `difficulty` is descriptive only

`works.stated_difficulty` exists, is populated from the current fixture data, and **nothing gates or sequences on it.**

An authored difficulty label is relative to nothing. *The Art of Writing Efficient Programs* is tagged `expert`, but its opening chapter on why performance matters is readable by anyone, while chapter 3 of an `intermediate` book may be harder for a specific learner because it assumes something they have never met. Worse, a difficulty gate **competes with the graph for authority over sequencing** — two sources of truth that will disagree, where the label is wrong and the graph is right.

The same critique retires `User.skillLevel` from the current TypeScript model. Both are scalars standing in for what the graph computes properly. If a headline number is wanted for display, derive it from the maximum `depth` among mastered concepts.

### What replaces it

**Absolute, content-derived:** `concepts.depth` (longest path from a root) and `concepts.foundation_size` (size of the ancestor closure). `foundation_size` is the more robust of the two — `depth` is a single path and one spurious edge inflates it.

**Honest caveat:** these are relative to *this corpus*. If the library never teaches calculus, gradient descent has no calculus ancestors and reads as shallower than it truly is. That is an upgrade not because it is objective but because it is **knowable and fixable by ingesting more**, unlike a publisher's label.

**Learner-relative (v1):** `readiness(stage) = |mastered ∩ prerequisites| / |prerequisites|`. A stage at 1.0 is available now; at 0.4 it names the concepts you are missing and where to get them. That is a badge that teaches something, where `expert` merely says no.

### Route planning

The "fastest route to the same depth of knowledge" is **not** a shortest-path problem, because one chunk teaches several concepts at once. It is a **weighted set cover**: choose the minimum-cost set of chunks that collectively teach every concept in the ancestor closure of the target minus what is already mastered, then topologically order the result. NP-hard in general; greedy gives a `ln(n)` approximation in about thirty lines and is entirely adequate at this scale.

The payoff, and the reason the pipeline is worth building at all:

> The same concept is taught in five of these books. The route picks the **best exposition of each prerequisite from anywhere in the library** — a curriculum that hops between books, assembled per learner. No single book can do that.

Personalisation re-weights the same cost function rather than adding machinery:

```
cost(chunk, learner) = base_cost(chunk) / fit(chunk_traits, learner_profile)
```

A learner strong with numbers routes through the formal derivation; one who loved music at school gets the chapter reaching for analogies. Same destination, same depth, different road.

Two route modes fall out for free, and make a good campaign mechanic:

| Route | Set covered | Feels like |
|---|---|---|
| Critical path | Ancestor closure of the target only | Speedrun — minimum sufficient foundation |
| Mastery | Closure + siblings in the same topic cluster | Completionist — the surrounding territory |

---

## 6. Model selection and cost

**v0 runs on exactly two models: GLM 5.2 for every generation call, and a local embedding model.** One API key, one local dependency.

### Generation — GLM 5.2 via OpenRouter

All generation routes through OpenRouter's OpenAI-compatible endpoint (`https://openrouter.ai/api/v1`), driven by **PydanticAI**. Model is selected per call by slug, so swapping is a config change.

Verified against OpenRouter's live model list on 2026-08-04:

| Model | Slug | Context | $/M in | $/M out | Native schema |
|---|---|---|---|---|---|
| **GLM 5.2** ← chosen | `z-ai/glm-5.2-20260616` | 1,048,576 | $0.76 | $2.42 | ✅ |
| Kimi K2.7 Code | `moonshotai/kimi-k2.7-code-20260612` | 262,144 | $0.73 | $3.50 | ✅ |
| Claude Sonnet 5 | `anthropic/claude-sonnet-5` | 1,000,000 | $2.00* | $10.00* | ✅ |
| Kimi K3 | `moonshotai/kimi-k3-20260715` | 1,048,576 | $3.00 | $15.00 | ❌ |
| Claude Opus 5 | `anthropic/claude-opus-5` | 1,000,000 | $5.00 | $25.00 | ✅ |

\* Introductory rate, ends 2026-08-31; standard is $3/$15.

GLM 5.2 carries **all** v0 stages — bulk extraction (4), card generation (8), and merge adjudication (5). Adjudication is low volume and could justify a stronger model, but starting single-model keeps v0 simple; escalating just that stage is a one-line change if the review queue shows GLM merging badly.

**Kimi K3 is not used.** At $3/$15 it costs the same as Sonnet 5 at standard rates while lacking native schema enforcement, so it is dominated on both axes for this workload.

### Structured outputs — native, with a client-side backstop

PydanticAI supports several output modes, and the pipeline layers two of them:

1. **Native `structured_outputs`** on GLM 5.2 — constrained decoding server-side, near-zero schema failure.
2. **Pydantic validation + retry** on every response regardless. On a validation failure the error text is fed back into a retry; after N attempts the chunk is marked failed per §8.

Layer 2 exists so that **model choice is never gated on schema support**. Swapping to a model without `structured_outputs` (Kimi K3, or anything future) degrades the retry rate, not correctness. PydanticAI's tool-output mode is the fallback if prompted JSON proves unreliable on a given model — models are heavily trained on tool-call formatting, so it typically beats raw JSON mode.

> **Schema enforcement buys parseability, not correctness.** A response that validates perfectly can still hallucinate a concept or invent a prerequisite. Nothing in this layer detects that — the eval set (§9) and the merge review queue (§4.7) are what catch it. Do not treat "we have structured outputs" as a quality guarantee.

A secondary risk: over-rigid schemas can degrade judgment tasks. If extraction quality disappoints, loosen the schema before blaming the model.

### Embeddings — local, in-process

**OpenRouter has no embeddings endpoint at all** — the API is chat-completions only (`/api/v1/chat/completions`, `/api/v1/generation`). This is structural, not a model gap: no slug can serve embeddings, GLM 5.2 included. GLM 5.2 is a generative model; producing a dense vector requires hidden-state access or a contrastive training objective, and a chat API returns text tokens.

So embeddings run **locally in Python** via `sentence-transformers`, using BGE-M3 or an equivalent **1024-dimension** model. Stages 2, 5 and 7 all depend on this.

Cost is not the reason. The whole library is ~11M tokens, which at typical hosted rates is roughly **$0.22** — even twenty re-embeds would be under $5. The reasons are:

- **One provider total.** No second account, key or SDK alongside OpenRouter.
- **Free, unlimited re-embedding.** The resolution threshold is the riskiest parameter in the pipeline and will be retuned repeatedly; changing the embedding model invalidates concept resolution entirely. Local makes that compute, not a repeat bill.
- **Ecosystem fit.** This is Python's home turf, and the pipeline is already Python.

Constraints that hold whatever the model:

- The output dimension fixes the `vector(N)` column width and must be confirmed before the first migration runs.
- Every embedding row records its `model`, so a model change is a new column plus a re-embed — never two vector spaces silently mixed in one column.
- Changing the embedding model means a new `resolution_version`.

### No batch discount, and caching is unverified

Two economics assumptions that hold on a first-party API do **not** carry over:

- **There is no batch endpoint at 50% off.** Every call is billed at list rate.
- **Prompt caching through OpenRouter is provider-dependent and unverified for GLM 5.2.** The cost model below assumes **no caching** — the system prompt is billed in full on every call. If caching works, actual spend lands under the estimate, which is the right direction to be wrong in.

### Rough cost per book

Assumptions: 400 pages ≈ 270K tokens, chunked at ~800 tokens → ~340 chunks; ~1.5K-token system prompt billed in full each call; ~400 output tokens per call.

| Line | Calculation | Cost |
|---|---|---|
| Chunk text in | 340 × 800 = 272K @ $0.76/M | $0.21 |
| System prompt in (uncached) | 340 × 1.5K = 510K @ $0.76/M | $0.39 |
| Output | 340 × 400 = 136K @ $2.42/M | $0.33 |
| **Extraction subtotal** | | **~$0.93** |
| Card generation | similar shape | ~$0.93 |
| Merge adjudication | tens of calls, not hundreds | negligible |
| Embeddings | local | $0.00 |
| **Per book** | | **~$1.85** |
| **39-book library** | | **~$72** |

For comparison, the same work on Sonnet 5 is ~$228 at introductory rates and ~$342 from September — 3× to 4.7× more. That gap is the case for benchmarking extraction quality on one book before assuming the cheaper model is adequate (§12).

Order-of-magnitude only. Actual spend depends on chunk size, extraction verbosity and how many times prompts get retuned. `pipeline_runs.tokens_in/out` records real usage per stage, so the estimate can be replaced with measurement after the first book. A token budget with a hard stop guards against runaway spend.

---

## 7. Pipeline stages

Nine stages. Each is independently runnable, each persists to Postgres before the next begins, and each follows **plan → execute → verify**. A stage is marked complete only when its verify assertion passes.

| # | Stage | Reads | Writes | Notes |
|---|---|---|---|---|
| 1 | `parse` | source file | `documents`, `sections` | EPUB spine + NCX/TOC; PDF text + outline; Markdown headings |
| 2 | `segment` | `documents`, `sections` | `chunks` | Chapter-bounded where a real TOC exists, sub-split when long; semantic split on topic shift otherwise |
| 3 | `traits` | `chunks` | `chunks.*` trait columns | Deterministic metrics local; `exposition` is one extra field on the stage-4 call |
| 4 | `extract` | `chunks` | `raw_concepts` | Per-chunk, batched, structured output. What does this teach? What does it assume? |
| 5 | `resolve` | `raw_concepts` | `concepts`, `concept_aliases`, `concept_merge_reviews`, `raw_concepts.concept_id` | Embed `name + definition`, cluster, merge. Large merges queue for review |
| 6 | `edges` | `raw_concepts.assumes`, `concepts` | `concept_edges`, `broken_edges` | Resolve assumed names to canonical concepts; add document-order priors; Tarjan SCC; break lowest-confidence edge per cycle |
| 7 | `cluster` | `concept_edges`, `concept_embeddings` | `topics`, `concepts.topic_id` | Community detection — the map's regions |
| 8 | `cards` | `chunks`, `concepts` | `flashcards`, `flashcard_concepts` | Per chunk, batched, structured output |
| 9 | `assemble` | everything above | `stages`, `stage_concepts`, `stage_prereqs`, `concept_teachings`, `concepts.depth`, `concepts.foundation_size` | Derivation rule and transitive reduction below |

### Stage 9 derivation rule

> **Stage B requires stage A if B teaches a concept whose prerequisite is first taught in A** — hence `concepts.first_taught_chunk_id`.

**Transitive reduction is required, not optional.** A stage teaching 12 concepts with 4 prerequisites each yields up to 48 edges, most implied by others. Without reduction the campaign map is an unreadable hairball.

`depth` and `foundation_size` are computed here by topological-order dynamic programming over the reduced DAG, which is well-defined only because stage 6 guarantees acyclicity.

---

## 8. Error handling and resumability

### One bad chunk must not kill a 400-page ingest

Extraction and card generation are per-chunk with schema-validated output. On malformed output: retry with exponential backoff. After N failures, record that chunk as failed and continue. The run ends `partial`, listing exactly which chunks need another pass. Aborting the book instead would mean one flaky response costs an hour and real money.

### Scanned PDFs fail loudly

A parse yielding near-zero extractable characters fails at stage 1 rather than silently producing a document of page-number noise. OCR is out of scope for v0; the pipeline's job is to reject the source clearly.

### Cycle-breaking is a first-class step

The LLM *will* assert both A-requires-B and B-requires-A. Stage 6 runs Tarjan's algorithm, breaks the lowest-confidence edge in each strongly-connected component, and writes what it broke to `broken_edges` for inspection. The verify assertion is a recursive CTE proving no cycle remains; if it fails, the stage fails.

### Re-running is always safe

`chunks.content_hash` plus the `pipeline_runs` ledger mean an unchanged document is a no-op, and an improved segmenter re-processes only chunks whose text actually changed. Every stage answers "what work is already done?" with a query rather than a guess.

### Generations, not mutations

Stage 5 writes a new `resolution_version` rather than editing existing concepts. Current and previous generations are retained; older ones are pruned explicitly.

### Cost control

A token budget per run with a hard stop. `pipeline_runs.tokens_in/out` records actual spend per stage.

---

## 9. Testing

There is **no test suite today** — `npm test` is still the `exit 1` stub from `npm init`, and the Python side needs pytest from scratch. That setup is part of v0, not a follow-up. Five layers, hardest-to-fake first.

**1 — Pure functions get ordinary tests.** Chunk boundary logic, section nesting, hashing, transitive reduction, Tarjan cycle-breaking, the stage-prerequisite derivation, greedy set cover. These are the parts most likely to be subtly wrong and they are fully deterministic — graph algorithms with known-correct answers.

**2 — Golden fixtures.** One small public-domain EPUB and one small PDF committed to the repo, with a hard invariant: **concatenating all chunks reproduces the source text**, modulo whitespace. Silent text loss during parsing is the bug class that poisons everything downstream while looking completely fine.

**3 — Record/replay for LLM stages.** Capture real responses once, replay in tests. Extraction and card generation become deterministic and free to test.

**4 — Invariants asserted against real output.** The graph is acyclic. Every concept traces to at least one `raw_concept`. Chunk ordinals are contiguous per document. `stage_prereqs` is a subset of the transitive closure of `concept_edges`. Every `concept_edges` endpoint resolves. No concept has `depth` without `foundation_size`.

**5 — An eval set for the judgy parts.** ~50 hand-labelled concept pairs — "is X genuinely a prerequisite of Y?" — scored rather than passed/failed. This is the only honest way to tune the clustering threshold; without it you are adjusting a number based on vibes.

---

## 10. Decision log

| # | Decision | Rationale |
|---|---|---|
| 1 | Single player for now, built to open up later | All gamification works with one save file; no hour goes into auth plumbing |
| 2 | Campaign model — work as dungeon, chapters as stages | Deepest integration with flashcards; the shape the graph naturally renders as |
| 3 | Python ingestion pipeline is v0; game is v1 | Ingestion is the keystone — flashcards and the concept graph both depend on it |
| 4 | Postgres is the Python↔TS interface, not HTTP | Contract is a schema; no CORS, auth, versioning or deploy coupling; either side rewritable |
| 5 | Python from the start for the pipeline | Better tool for chunking, embeddings and graph work; zero integration cost given #4; avoids writing it twice |
| 6 | Three entity layers: works → documents → chunks | Handles papers with no book, works in two formats, and catalogue entries not yet ingested (36 of 39) |
| 7 | Global concepts + `domain` disambiguator + review queue | Full cross-book credit with a human gate on exactly the merges that could corrupt the graph |
| 8 | `raw_concepts` separate and never mutated | Retuning the clustering threshold re-runs one stage over data already paid for |
| 9 | Concept-level mastery in the v0 schema | Cross-book credit is the payoff; retrofitting means re-resolving the whole library |
| 10 | `difficulty` demoted to descriptive metadata | An authored label is relative to nothing and competes with the graph for sequencing authority |
| 11 | v0 computes `depth`, `foundation_size`, `concept_teachings` | Makes v0 verifiable in isolation — run a set cover by hand and see a real curriculum |
| 12 | Position measured in chunks, not pages | EPUBs have no pages; also resolves the duplicate-truth problem between `Book.pagesRead` and `userLogs.pagesRead` |
| 13 | Accommodations stored, diagnoses never | Actionable for every consumer; works undiagnosed; avoids GDPR Article 9 scope |
| 14 | v0 computes chunk traits | Nearly free alongside extraction; keeps the Python/TS boundary clean; avoids re-reading the library later |
| 15 | Python + PydanticAI for the pipeline | Best ecosystem for the graph and clustering work in stages 5–7, and for local embeddings; typed outputs with validation built in |
| 16 | OpenRouter as the single generation provider | One OpenAI-compatible endpoint, one key, model swappable by slug |
| 17 | GLM 5.2 for *all* v0 generation | Native schema support, 1M context, and 3–4.7× cheaper than Sonnet 5 on the cost-dominant stages. Single-model v0 keeps it simple; escalating adjudication alone is a config change |
| 18 | Kimi K3 dropped | Same price as Sonnet 5 at standard rates, without native schema enforcement — dominated on both axes |
| 19 | Client-side validation + retry regardless of native support | Decouples model choice from schema capability; swapping models degrades retry rate, not correctness |
| 20 | Embeddings run locally (BGE-M3, 1024d) | Not for cost (~$0.22/library hosted) but for one-provider simplicity and free unlimited re-embedding while tuning the resolution threshold |
| 21 | Cost model assumes no prompt caching | Caching through OpenRouter is provider-dependent and unverified; better to over-estimate spend |

---

## 11. Deferred to v1 and beyond

**v1 (the game):** campaign UI, XP, levels, streaks, note grading, spaced-repetition scheduling, route selection against a learner's mastery, populating the learner profile tables, personalised cost weighting.

**Later:** OCR for scanned sources, self-serve upload, accounts and auth, multi-user features, a local grading model.

---

## 12. Open items to confirm before implementation

1. **Exact local embedding model** — BGE-M3 is the working assumption at 1024 dimensions. Confirm the specific model and its output dimension before running the first migration, since that fixes the `vector(N)` column width.
2. **Extraction quality of GLM 5.2 against a stronger model** — ingest one book with GLM 5.2 and score the extracted concepts and inferred edges against the ~50-pair eval set. Extraction quality determines graph quality, and a weak graph is expensive to discover after 39 books. One book on Sonnet 5 costs ~$6 to compare. Do this before scaling the library.
3. **Merge review threshold** — the cluster size above which a merge queues for approval rather than applying automatically. Start conservative, tune against the eval set.
4. **Target chunk size** — affects extraction cost, concept granularity and card quality. Start at ~800 tokens with overlap at paragraph boundaries; tune on the golden fixtures.
5. **Whether OpenRouter passes prompt caching through for GLM 5.2** — worth one measured test on the first book. If it works, extraction cost drops materially below the §6 estimate; the cost model deliberately does not assume it.
6. **Whether model slugs should be pinned or floating** — the verified slugs are date-suffixed (`z-ai/glm-5.2-20260616`). Pinning gives reproducible extraction across the library; floating picks up improvements but means two books ingested months apart were read by different models. Recommendation: pin, and record the slug in `pipeline_runs.model` (already in the schema).
7. **Note-grading model (v1)** — deferred with the rest of v1. Sonnet 5 and GLM 5.2 are both viable; decide when the grading rubric exists.
