/**
 * Rubric scoring lives in one shared, dependency-free module so the server
 * (Edge Function score-session, P6-08) computes exactly what the app computes.
 */
export * from '../../../../../supabase/functions/_shared/scoring.ts'
