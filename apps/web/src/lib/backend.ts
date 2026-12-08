import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Whether a Supabase project is configured, without loading the Supabase client: pages
 * that load at start-up (Settings) ask this, and the client stays out of the app's
 * start-up chunk (P8-113).
 */
export const isSupabaseConfigured = !!(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
)

/** URL of a Supabase Edge Function, or null without a project. Needs no client. */
export function functionsUrl(name: string): string | null {
  const url = import.meta.env.VITE_SUPABASE_URL
  return url ? `${url.replace(/\/$/, '')}/functions/v1/${name}` : null
}

/**
 * The Supabase client, loaded on first use (P8-228): supabase-js is ~56 KB gzipped and
 * stays out of the start-up chunks. Resolves to null when no project is configured,
 * without downloading anything.
 */
export function loadSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return Promise.resolve(null)
  return import('./supabase').then((m) => m.supabase)
}
