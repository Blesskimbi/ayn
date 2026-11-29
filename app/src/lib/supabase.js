import { createClient } from '@supabase/supabase-js';

/**
 * Browser Supabase client.
 *
 * Only the publishable (anon) key belongs here — anything prefixed `VITE_` is
 * compiled into the bundle and shipped to every visitor. The service-role key
 * must never appear in this file or any other frontend module; row access is
 * enforced by RLS in the database, not by which key the client holds.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** True once both env vars are present, so the UI can degrade honestly. */
export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured && import.meta.env.DEV) {
  console.warn(
    '[AYN] Supabase is not configured. Copy .env.example to .env.local and ' +
      'fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );
}

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Guard for every call site. Returning a typed result rather than throwing
 * keeps the UI able to say "not configured yet" instead of crashing.
 */
export function requireClient() {
  if (!supabase) {
    return {
      ok: false,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }
  return { ok: true, client: supabase };
}
