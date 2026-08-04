create extension if not exists "uuid-ossp";
create extension if not exists vector;

do $$ begin
    create type work_kind as enum ('book','paper','course','article');
exception when duplicate_object then null; end $$;

do $$ begin
    create type source_kind as enum ('epub','pdf','markdown','html');
exception when duplicate_object then null; end $$;

do $$ begin
    create type section_origin as enum ('canonical','synthetic');
exception when duplicate_object then null; end $$;

do $$ begin
    create type chunk_strategy as enum ('canonical_section','semantic_split','fixed_window');
exception when duplicate_object then null; end $$;

do $$ begin
    create type exposition_style as enum ('formal','analogy','worked_example','visual','narrative');
exception when duplicate_object then null; end $$;

do $$ begin
    create type difficulty as enum ('beginner','intermediate','advanced','expert');
exception when duplicate_object then null; end $$;

do $$ begin
    create type pipeline_stage as enum
        ('parse','segment','traits','extract','resolve','edges','cluster','cards','assemble');
exception when duplicate_object then null; end $$;

do $$ begin
    create type run_status as enum ('running','complete','failed','partial');
exception when duplicate_object then null; end $$;
