import 'server-only';

import { createClient } from '@supabase/supabase-js';

import type { Database } from './types.generated';

/**
 * The only module that holds the service-role key.
 *
 * RLS is enabled with no policies, so anon and authenticated are denied
 * everything -- see supabase/migrations/20260805000004_enable_rls.sql. The
 * service-role key bypasses RLS, which is why it must never reach a browser.
 *
 * Two guards, because a convention is not a guard:
 *   1. `import 'server-only'` -- a client component importing this fails the
 *      build, not at runtime in front of a user.
 *   2. An eslint no-restricted-properties rule (see .eslintrc.json) that
 *      forbids reading `process.env` anywhere except this file, so the
 *      service-role key cannot be read into a client-reachable module even
 *      by accident.
 *
 * When auth arrives, this file switches to the anon key plus RLS policies and
 * nothing else in the app changes.
 */
let client: ReturnType<typeof createClient<Database>> | null = null;

export function getDb() {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. ' +
        'For local development, take them from `supabase status`. ' +
        'See .env.example.',
    );
  }

  client = createClient<Database>(url, key, {
    auth: { persistSession: false },
  });
  return client;
}
