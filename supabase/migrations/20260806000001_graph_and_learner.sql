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
