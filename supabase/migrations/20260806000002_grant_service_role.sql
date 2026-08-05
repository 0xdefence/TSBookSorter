-- Grant service_role the table privileges PostgREST needs.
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
-- as holding *table-level* privileges, and this Supabase CLI's current
-- default (`auto_expose_new_tables` unset, matching the new cloud default --
-- see supabase/config.toml) does not grant SELECT/INSERT/UPDATE/DELETE to
-- any Data API role on a newly created table. Only TRUNCATE/REFERENCES/
-- TRIGGER arrive for free. Nothing in supabase/migrations/ ever granted the
-- rest, so every table -- including `works`, present since the first
-- migration -- silently returned 42501 to service_role until now.
--
-- Scoped to service_role only. anon/authenticated stay at deny-all: RLS is
-- enabled with no policies for them by design (see enable_rls.sql), and
-- granting table privileges without policies would not expose rows to them
-- anyway -- but there is no reason to grant privileges a role cannot yet
-- use, and doing so now would be an easy thing to forget to revoke later.
--
-- The `for tables` default-privileges clause covers every table created by
-- `postgres` in this schema from now on, so the next migration that adds a
-- table does not need to remember this step.

grant select, insert, update, delete on all tables in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
