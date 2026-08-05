-- Row Level Security is the standard for every table in this schema.
--
-- Enabling RLS with no policies means DENY ALL for ordinary roles. That is the
-- intended posture: access is granted deliberately, per table, when a consumer
-- actually needs it — never inherited by accident. Adding a permissive policy is
-- a visible decision in a migration; forgetting to lock a table down is not.
--
-- What this does and does not affect:
--   * `postgres` (migrations, and the ingestion pipeline's connection) BYPASSES
--     RLS, so the pipeline is unaffected.
--   * The `service_role` / secret API key also bypasses RLS. Server-side only —
--     it must never reach a browser.
--   * `anon` and `authenticated`, which the v1 Next.js app will use, ARE subject
--     to it. That is the boundary this exists to draw.
--
-- CONVENTION, enforced by tests/test_migrations.py::
-- test_row_level_security_is_enabled_on_every_table — every new table must
-- enable RLS in the same migration that creates it. That test fails on any
-- public table without RLS, so the convention cannot be forgotten rather than
-- merely documented.
--
-- This matters most for the learner_* tables arriving in Plan 2, which hold
-- accessibility accommodations. Write their policies alongside them.

alter table works         enable row level security;
alter table documents     enable row level security;
alter table sections      enable row level security;
alter table chunks        enable row level security;
alter table pipeline_runs enable row level security;
