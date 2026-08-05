-- Grant service_role the privileges PostgREST needs.
--
-- Discovered while implementing the Log and library (v0 Plan "erin", Task 7)
-- -- the first code in the whole project that reads a table through
-- PostgREST with the service-role key rather than through `postgres`
-- (migrations, the ingestion pipeline) or a Python test fixture. Every one
-- of those bypasses grants entirely, so nothing before this task ever
-- noticed they were missing.
--
-- `enable_rls.sql` documents "the service_role / secret API key also
-- bypasses RLS" -- true, but bypassing *row-level* security is not the same
-- as holding *table-level* privileges (BYPASSRLS does not confer them), and
-- this Supabase CLI's current default (`auto_expose_new_tables` unset,
-- matching the new cloud default -- see supabase/config.toml) does not grant
-- SELECT/INSERT/UPDATE/DELETE to any Data API role on a newly created table.
-- Only TRUNCATE/REFERENCES/TRIGGER arrive for free. Nothing in
-- supabase/migrations/ ever granted the rest, so every table -- including
-- `works`, present since the first migration -- silently returned 42501 to
-- service_role until now.
--
-- Scoped to service_role only. anon/authenticated stay at deny-all: RLS is
-- enabled with no policies for them by design (see enable_rls.sql), and
-- granting table privileges without policies would not expose rows to them
-- anyway -- but there is no reason to grant privileges a role cannot yet
-- use, and doing so now would be an easy thing to forget to revoke later.
--
-- SELECT only, deliberately -- project-owner ruling. Plan 1 is entirely
-- read-only; the first write path is the mastery-stamping work in Plan 2.
-- Following enable_rls.sql's own convention ("access is granted
-- deliberately, per table, when a consumer actually needs it, never
-- inherited by accident"), INSERT/UPDATE/DELETE are withheld until the
-- migration that introduces that first write path grants them. An earlier
-- version of this migration granted all four -- that draft is corrected
-- here, and the INSERT/UPDATE/DELETE it had already applied are explicitly
-- revoked below, on both the existing tables AND the default-privilege
-- template for future ones. Both revokes are necessary: `GRANT`/`ALTER
-- DEFAULT PRIVILEGES ... GRANT` are additive, so re-running just the
-- narrower `GRANT SELECT` (as this migration now does) would have left the
-- earlier INSERT/UPDATE/DELETE sitting underneath it on both the existing
-- tables and, easy to miss, the *default-privilege template itself* -- the
-- next migration to create a table would have silently inherited full DML
-- again despite this file appearing to grant only SELECT. Confirmed via
-- `pg_default_acl` while writing this fix; see the fix report.
--
-- The `alter default privileges` clauses cover tables, sequences and
-- functions created by `postgres` in this schema from now on, so the next
-- migration that adds one does not need to remember this step. Sequences
-- and functions are included even though neither exists in this schema
-- today (every primary key is a UUID default, and there are no RPCs) --
-- this closes the same 42501 gap in advance for the first migration that
-- adds a `serial`/`identity` column or a `security definer` function,
-- rather than waiting to rediscover it the way this migration was
-- discovered.
--
-- Hosted stays broken until pushed. This only fixes the local database --
-- see docs/known-issues-v0-plan1.md for the hosted `tsbooksorter` project.
-- Its service_role remains unable to read any table until this migration is
-- included in a `supabase db push` to that project.

revoke insert, update, delete on all tables in schema public from service_role;

grant select on all tables in schema public to service_role;

alter default privileges in schema public
  revoke insert, update, delete on tables from service_role;

alter default privileges in schema public
  grant select on tables to service_role;

alter default privileges in schema public
  grant usage, select on sequences to service_role;

alter default privileges in schema public
  grant execute on functions to service_role;
