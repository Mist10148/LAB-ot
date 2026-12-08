/**
 * Auth for the three kinds of users (P6-03, P6-04, P8-104). Spec: docs/DATA-MODEL.md §4
 *  - groups: anonymous Supabase users that join a class with a code (no student names)
 *  - teachers: email sign-in; a `teachers` row gives them the `teacher` role in the JWT
 *  - learners: an optional account that keeps a learner's own progress (`lib/learner.ts`);
 *    a `learners` row gives them the `learner` role
 * Everything here is a no-op when Supabase is not configured (local-first demo mode).
 */
import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { isSupabaseConfigured, loadSupabase } from './backend'
import { setOwner } from './owner'

export type Role = 'teacher' | 'group' | 'learner'

export interface AuthState {
  ready: boolean
  userId: string | null
  email: string | null
  anonymous: boolean
  role: Role | null
  /** Class from the JWT (set by join_class through the access-token hook). */
  classId: string | null
}

const SIGNED_OUT: AuthState = {
  ready: true,
  userId: null,
  email: null,
  anonymous: false,
  role: null,
  classId: null,
}

export const useAuth = create<AuthState>(() => ({ ...SIGNED_OUT, ready: !isSupabaseConfigured }))
// What is saved while a learner is signed in belongs to them (P8-105).
useAuth.subscribe((s) => setOwner(s.role === 'learner' ? s.userId : null))

/** Decode the (unverified) claims of a JWT. Only for UI decisions; the server checks the real thing. */
export function claimsOf(token: string | undefined | null): Record<string, unknown> {
  if (!token) return {}
  try {
    const part = token.split('.')[1] ?? ''
    const json = atob(
      part
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(part.length / 4) * 4, '='),
    )
    return JSON.parse(json) as Record<string, unknown>
  } catch {
    return {}
  }
}

export function stateFromSession(session: Session | null): AuthState {
  if (!session) return SIGNED_OUT
  const c = claimsOf(session.access_token)
  const role =
    c.user_role === 'teacher' || c.user_role === 'group' || c.user_role === 'learner'
      ? c.user_role
      : null
  return {
    ready: true,
    userId: session.user.id,
    email: session.user.email ?? null,
    anonymous: c.is_anonymous === true || session.user.is_anonymous === true,
    role,
    classId: typeof c.class_id === 'string' ? c.class_id : null,
  }
}

/** Keep `useAuth` in sync with Supabase. Returns an unsubscribe function. */
export function startAuth(): () => void {
  if (!isSupabaseConfigured) return () => {}
  // The client loads after start-up (P8-228); an unsubscribe before then stops it subscribing.
  let stopped = false
  let unsubscribe = () => {}
  void loadSupabase().then((supabase) => {
    if (!supabase || stopped) return
    void supabase.auth
      .getSession()
      .then(({ data }) => useAuth.setState(stateFromSession(data.session)))
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      useAuth.setState(stateFromSession(session)),
    )
    unsubscribe = () => data.subscription.unsubscribe()
  })
  return () => {
    stopped = true
    unsubscribe()
  }
}

/** Re-issue the JWT so new claims (teacher or learner role, class id) apply. */
export async function refresh(): Promise<void> {
  const supabase = await loadSupabase()
  if (!supabase) return
  const { data, error } = await supabase.auth.refreshSession()
  // Offline or a network blip: keep the current session instead of showing "signed out".
  if (error || !data.session) {
    const { data: current } = await supabase.auth.getSession()
    if (current.session) useAuth.setState(stateFromSession(current.session))
    return
  }
  useAuth.setState(stateFromSession(data.session))
}

// ---------------------------------------------------------------- teachers

export type AuthResult = { ok: true } | { ok: false; message: string }

export const fail = (e: unknown): AuthResult => ({
  ok: false,
  message:
    e instanceof Error
      ? e.message
      : typeof e === 'object' && e && 'message' in e
        ? String(e.message)
        : 'error',
})

/** Create the teacher profile if needed, then refresh so the JWT says `teacher`. */
export async function ensureTeacherProfile(displayName = ''): Promise<AuthResult> {
  const supabase = await loadSupabase()
  if (!supabase) return { ok: false, message: 'offline' }
  const uid = useAuth.getState().userId
  if (!uid) return { ok: false, message: 'not signed in' }
  const { error } = await supabase
    .from('teachers')
    .upsert(
      { id: uid, display_name: displayName.slice(0, 60) },
      { onConflict: 'id', ignoreDuplicates: true },
    )
  if (error) return fail(error)
  await refresh()
  return { ok: true }
}

export async function teacherSignIn(email: string, password: string): Promise<AuthResult> {
  const supabase = await loadSupabase()
  if (!supabase) return { ok: false, message: 'offline' }
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) return fail(error)
  // A learner's account is for their own progress, never a teacher's (P8-104; RLS refuses
  // the teacher profile too).
  if (stateFromSession(data.session).role === 'learner') {
    await supabase.auth.signOut()
    useAuth.setState(SIGNED_OUT)
    return { ok: false, message: LEARNER_ACCOUNT }
  }
  useAuth.setState(stateFromSession(data.session))
  return ensureTeacherProfile()
}

/** The message `teacherSignIn` returns for a learner's account (the UI translates it). */
export const LEARNER_ACCOUNT = 'learner-account'

export async function teacherSignUp(
  email: string,
  password: string,
  displayName: string,
): Promise<AuthResult> {
  const supabase = await loadSupabase()
  if (!supabase) return { ok: false, message: 'offline' }
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
  if (error) return fail(error)
  // With email confirmation on, there is no session until the link is clicked.
  if (!data.session) return { ok: true }
  useAuth.setState(stateFromSession(data.session))
  return ensureTeacherProfile(displayName)
}

export async function signOut(): Promise<void> {
  const supabase = await loadSupabase()
  if (!supabase) return
  await supabase.auth.signOut()
  useAuth.setState(SIGNED_OUT)
}

// ---------------------------------------------------------------- groups

export type JoinError = 'offline' | 'invalid' | 'rate' | 'name' | 'teacher' | 'error'
export type JoinResult = { ok: true; classId: string } | { ok: false; reason: JoinError }

/** Map a Postgres error code from `join_class` to a reason the UI can explain. */
export function joinErrorReason(code: string | undefined): JoinError {
  switch (code) {
    case 'P0002':
      return 'invalid'
    case '54000':
      return 'rate'
    case '22023':
      return 'name'
    case '42501':
      return 'teacher'
    case '28000': // not signed in
      return 'error'
    default:
      return 'error'
  }
}

export async function joinClass(code: string, groupName: string): Promise<JoinResult> {
  const supabase = await loadSupabase()
  if (!supabase) return { ok: false, reason: 'offline' }
  const { data: s } = await supabase.auth.getSession()
  // A teacher never joins as a group; a learner account may (P8-104).
  const me = s.session ? stateFromSession(s.session) : null
  if (me && !me.anonymous && me.role !== 'learner') return { ok: false, reason: 'teacher' }
  if (!s.session) {
    const { error } = await supabase.auth.signInAnonymously()
    if (error) return { ok: false, reason: 'error' }
  }
  const { data, error } = await supabase.rpc('join_class', {
    p_code: code,
    p_group_name: groupName,
  })
  if (error) return { ok: false, reason: joinErrorReason(error.code) }
  // A wrong or closed code returns null (raising would roll back the attempt log).
  if (!data) return { ok: false, reason: 'invalid' }
  await refresh()
  return { ok: true, classId: String(data) }
}

/**
 * Privacy nudge (PRIVACY-AND-SAFETY §2): group names should not be real names.
 * Flags names that look like "Juan Dela Cruz" — two or more capitalised words with
 * no digits — unless they start with a group word.
 */
export function looksLikeFullName(name: string): boolean {
  const n = name.trim()
  if (!n || /\d/.test(n)) return false
  if (/^(grupo|group|team|pangkat|tim|mga|section|seksyon)\b/i.test(n)) return false
  const words = n.split(/\s+/)
  if (words.length < 2) return false
  const capitalised = words.filter(
    (w) => /^[A-ZÑ][a-zñ'.-]+$/.test(w) || /^(de|dela|del|delos|ng|y)$/i.test(w),
  )
  return capitalised.length === words.length && words.some((w) => /^[A-ZÑ]/.test(w))
}
