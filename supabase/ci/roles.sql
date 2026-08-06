-- Supabase platform roles, for environments that are plain Postgres.
--
-- CI runs the migrations against `pgvector/pgvector:pg17` rather than the full
-- Supabase stack, deliberately -- see the comment on the `pipeline` job. That
-- image is stock Postgres, so it has none of the roles the Supabase platform
-- creates for the Data API. The first migration that says `grant ... to
-- service_role` therefore fails with 42704, role does not exist.
--
-- This file is applied BEFORE the migrations in CI only. It is deliberately
-- NOT in supabase/migrations/:
--
--   * Supabase owns these roles. A migration creating them would be claiming
--     ownership of something the platform provisions, and would run against
--     hosted projects where they already exist.
--   * The migrations must keep failing loudly if `service_role` is genuinely
--     absent from a real environment. Guarding the grants themselves with
--     `if exists` would turn a broken deployment into a silent no-op, and the
--     app would then get 42501 at runtime instead of an error at deploy time
--     -- which is exactly how the missing grants in 20260806000002 went
--     unnoticed in the first place.
--
-- Kept minimal: enough for the GRANT statements to resolve, matching how
-- Supabase provisions the role rather than inventing a different one.
-- NOLOGIN because nothing connects as it directly (PostgREST connects as
-- `authenticator` and switches roles); BYPASSRLS because that is the property
-- the app depends on and 20260806000002 reasons about at length.

do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin noinherit bypassrls;
    end if;
end $$;
