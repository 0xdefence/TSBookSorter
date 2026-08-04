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
