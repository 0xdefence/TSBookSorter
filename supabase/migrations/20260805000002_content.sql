create table if not exists works (
    id                uuid primary key default gen_random_uuid(),
    kind              work_kind not null,
    title             text not null,
    authors           text[] not null default '{}',
    subjects          text[] not null default '{}',
    stated_difficulty difficulty,
    summary           text,
    page_count        int,
    created_at        timestamptz not null default now()
);

create table if not exists documents (
    id             uuid primary key default gen_random_uuid(),
    work_id        uuid references works(id) on delete cascade,
    kind           source_kind not null,
    source_uri     text not null,
    content_hash   text not null unique,
    parser_version text not null,
    parsed_at      timestamptz not null default now()
);

create table if not exists sections (
    id          uuid primary key default gen_random_uuid(),
    document_id uuid not null references documents(id) on delete cascade,
    parent_id   uuid references sections(id) on delete cascade,
    ordinal     int  not null,
    depth       int  not null default 0,
    title       text not null,
    origin      section_origin not null,
    unique (document_id, parent_id, ordinal)
);

create table if not exists chunks (
    id           uuid primary key default gen_random_uuid(),
    document_id  uuid not null references documents(id) on delete cascade,
    section_id   uuid references sections(id) on delete set null,
    ordinal      int  not null,
    text         text not null,
    content_hash text not null,
    token_count  int  not null,
    char_start   int  not null,
    char_end     int  not null,
    page_start   int,
    page_end     int,
    strategy     chunk_strategy not null,

    reading_level real,
    math_density  real,
    code_density  real,
    has_diagrams  boolean,
    language      text,
    exposition    exposition_style,

    unique (document_id, ordinal),
    unique (document_id, content_hash)
);

create index if not exists chunks_document_ordinal_idx on chunks (document_id, ordinal);
create index if not exists sections_document_idx on sections (document_id);
