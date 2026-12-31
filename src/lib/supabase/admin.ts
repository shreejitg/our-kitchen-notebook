import { createClient } from '@supabase/supabase-js';

/**
 * Server-only Supabase client using the Service Role key.
 * ONLY use after verifying caller authorization (SYNC_API_KEY or allowlisted session).
 */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Supabase admin environment variables are not configured.');
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
