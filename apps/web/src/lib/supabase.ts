/**
 * Supabase client. Sinag Lab is local-first: when the env vars are missing the app
 * runs fully offline/on-device and this returns null.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

export const isSupabaseConfigured = supabase !== null

export function functionsUrl(name: string): string | null {
  return url ? `${url.replace(/\/$/, '')}/functions/v1/${name}` : null
}

/** Ensure there is a session (anonymous sign-in for groups). Returns the access token. */
export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  if (data.session) return data.session.access_token
  const { data: anon, error } = await supabase.auth.signInAnonymously()
  // Never fall back to the public anon key as a bearer: it only produces 401s and RLS denials.
  if (error) return null
  return anon.session?.access_token ?? null
}
