/**
 * Whether a Supabase project is configured, without loading the Supabase client: pages
 * that load at start-up (Settings) ask this, and the client stays out of the app's
 * start-up chunk (P8-113).
 */
export const isSupabaseConfigured = !!(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
)
