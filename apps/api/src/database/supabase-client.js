import { createClient } from '@supabase/supabase-js';

let supabaseClient = null;

/**
 * Returns an authoritative Supabase HTTPS Client from environment variables.
 * Never hardcodes project URLs or exposes service-role keys to frontend bundles.
 */
export function getSupabaseClient(env = process.env) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  if (!supabaseClient) {
    supabaseClient = createClient(url, key, {
      auth: { persistSession: false }
    });
  }
  return supabaseClient;
}
