/**
 * Optional learner accounts (docs/plans/student-accounts.md, P8-104, P8-107, P8-108).
 * A learner upgrades the phone's anonymous user in place (its id stays, so its history and
 * AI usage stay attached), confirms the email, sets a password, and from then on owns and
 * uploads its own progress. On another phone it signs in and its progress is restored.
 * The password is never stored. Everything here is a no-op without Supabase.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { fail, refresh, stateFromSession, useAuth, type AuthResult } from './auth'
import { db, type OutboxItem, type SessionRecord } from './db'
import { restoreLearner } from './restore'
import { functionsUrl, getAccessToken, supabase } from './supabase'
import { flushOutbox, isLocalSessionId } from './sync'

/** Waiting for the email link (the email is kept only to show "sent to …"). */
interface Pending {
  email: string | null
  displayName: string
  set: (email: string | null, displayName?: string) => void
}
export const useLearnerPending = create<Pending>()(
  persist(
    (set) => ({
      email: null,
      displayName: '',
      set: (email, displayName = '') => set({ email, displayName }),
    }),
    { name: 'sinag-learner-pending', storage: createJSONStorage(() => localStorage) },
  ),
)

/** Messages the UI translates (`account.err_*`). */
export const LEARNER_ERRORS = {
  offline: 'offline',
  teacher: 'teacher-account',
  confirm: 'confirm-email',
  unsynced: 'unsynced-class',
} as const

const err = (message: string): AuthResult => ({ ok: false, message })

/** Gives this learner its row (with an optional display name) and the learner role. */
async function becomeLearner(displayName: string): Promise<AuthResult> {
  if (!supabase) return err(LEARNER_ERRORS.offline)
  const uid = useAuth.getState().userId
  if (!uid) return err(LEARNER_ERRORS.confirm)
  const name = displayName.trim().slice(0, 30)
  const { error } = await supabase
    .from('learners')
    .upsert({ id: uid, display_name: name || null }, { onConflict: 'id', ignoreDuplicates: true })
  if (error) return fail(error)
  await refresh()
  return { ok: true }
}

/**
 * Create an account: the phone's anonymous user (made now if there is none) gets the
 * email. With confirmation off it is done at once; with it on, `pending` is true and the
 * password is set after the email link (`learnerSetPassword`).
 */
export async function learnerSignUp(
  email: string,
  password: string,
  displayName: string,
): Promise<AuthResult & { pending?: boolean }> {
  if (!supabase || !(await getAccessToken())) return err(LEARNER_ERRORS.offline)
  const { data: s } = await supabase.auth.getSession()
  const me = stateFromSession(s.session)
  if (me.role === 'teacher') return err(LEARNER_ERRORS.teacher)
  const { data, error } = await supabase.auth.updateUser({ email: email.trim() })
  if (error) return fail(error)
  if (data.user && !data.user.is_anonymous) {
    const set = await learnerSetPassword(password, displayName)
    return set.ok ? { ok: true, pending: false } : set
  }
  useLearnerPending.getState().set(email.trim(), displayName)
  return { ok: true, pending: true }
}

/** After the email is confirmed: set the password and become a learner. */
export async function learnerSetPassword(
  password: string,
  displayName?: string,
): Promise<AuthResult> {
  if (!supabase) return err(LEARNER_ERRORS.offline)
  // The user object knows at once that the email is confirmed; the token only after a refresh.
  const { data: s } = await supabase.auth.getSession()
  if (!s.session || s.session.user.is_anonymous) return err(LEARNER_ERRORS.confirm)
  const { data, error } = await supabase.auth.updateUser({ password })
  if (error) return fail(error)
  if (data.user) useAuth.setState(stateFromSession((await supabase.auth.getSession()).data.session))
  const name = displayName ?? useLearnerPending.getState().displayName
  const r = await becomeLearner(name)
  if (r.ok) useLearnerPending.getState().set(null)
  return r
}

/** Class rows on this phone that have not uploaded yet (they belong to a class group). */
export async function unsyncedClassRows(): Promise<number> {
  const inClass = new Set(
    (await db.sessions.filter((x) => !!x.classId && !x.ownerId).toArray()).map((x) => x.id),
  )
  return db.outbox
    .filter((i) =>
      inClass.has(i.table === 'sessions' ? (i.payload as SessionRecord).id : (i.sessionId ?? '')),
    )
    .count()
}

/**
 * Sign in on this (or another) phone and bring the learner's progress back. Refused while
 * a class group on this phone still has work waiting to upload (it would never upload
 * once another user is signed in), and for a teacher's account.
 */
export async function learnerSignIn(
  email: string,
  password: string,
): Promise<AuthResult & { restored?: number }> {
  if (!supabase) return err(LEARNER_ERRORS.offline)
  if (await unsyncedClassRows()) return err(LEARNER_ERRORS.unsynced)
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) return fail(error)
  const me = stateFromSession(data.session)
  if (me.role === 'teacher') {
    await supabase.auth.signOut()
    return err(LEARNER_ERRORS.teacher)
  }
  useAuth.setState(me)
  if (me.role !== 'learner') {
    // Confirmed but never finished: finish now.
    const r = await becomeLearner(useLearnerPending.getState().displayName)
    if (!r.ok) return r
  }
  useLearnerPending.getState().set(null)
  const uid = useAuth.getState().userId!
  const { sessions } = await restoreLearner(uid)
  void flushOutbox()
  return { ok: true, restored: sessions }
}

/** Sign out on this phone. Everything stays here; queued rows wait for their owner. */
export async function learnerSignOut(): Promise<void> {
  if (!supabase) return
  await supabase.auth.signOut()
  useAuth.setState({ ...stateFromSession(null) })
}

/** Lessons on this phone that belong to nobody yet (offered when an account is made). */
export async function unownedSessions(): Promise<number> {
  return db.sessions.filter((s) => !s.ownerId && !s.demo && s.status === 'completed').count()
}

/**
 * "Also save the progress already on this phone" (P8-108): the learner takes the sessions
 * that belong to nobody, and those and every event on the phone that belongs to no lesson
 * of someone else are queued again under this learner (rows pruned from the queue come
 * back this way).
 */
export async function adoptLocalProgress(uid: string): Promise<number> {
  return db.transaction('rw', db.sessions, db.events, db.outbox, async () => {
    const mine = await db.sessions.filter((s) => !s.ownerId && !s.demo).toArray()
    const ids = new Set(mine.map((s) => s.id))
    const now = Date.now()
    const rows: OutboxItem[] = []
    for (const s of mine) {
      const owned = { ...s, ownerId: uid }
      await db.sessions.put(owned)
      rows.push({
        id: `session:${s.id}`,
        table: 'sessions',
        payload: owned,
        sessionId: s.id,
        createdAt: now,
        attempts: 0,
        rev: 1,
        owner: uid,
      })
    }
    const events = await db.events
      .filter((e) => ids.has(e.sessionId) || isLocalSessionId(e.sessionId))
      .toArray()
    for (const e of events)
      rows.push({
        id: e.id,
        table: 'events',
        payload: e,
        sessionId: e.sessionId,
        createdAt: now + 1,
        attempts: 0,
        rev: 1,
        owner: uid,
      })
    await db.outbox.bulkPut(rows)
    return mine.length
  })
}

/**
 * Delete my account (P8-103): the server deletes the user and everything that cascades
 * from it. `clearPhone` also removes this learner's lessons and their events here.
 */
export async function deleteMyAccount(clearPhone: boolean): Promise<AuthResult> {
  if (!supabase) return err(LEARNER_ERRORS.offline)
  const url = functionsUrl('delete-account')
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const uid = useAuth.getState().userId
  if (!url || !token || !uid) return err(LEARNER_ERRORS.offline)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{}',
    })
    if (!res.ok) return err(`delete-${res.status}`)
  } catch (e) {
    return fail(e)
  }
  await db.transaction('rw', db.sessions, db.events, db.outbox, async () => {
    // The account is gone: nothing of it may try to upload again.
    await db.outbox.filter((i) => i.owner === uid).delete()
    if (!clearPhone) {
      await db.sessions.filter((s) => s.ownerId === uid).modify({ ownerId: null })
      return
    }
    const ids = (await db.sessions.filter((s) => s.ownerId === uid).toArray()).map((s) => s.id)
    await db.events.where('sessionId').anyOf(ids).delete()
    await db.sessions.bulkDelete(ids)
  })
  await learnerSignOut()
  return { ok: true }
}

/**
 * Forgot password (P8-315): Supabase emails a link back to `/welcome?reset=1`, where the
 * new password is set with `setNewPassword`. That URL must be in Supabase Auth → URL
 * Configuration (the owner's step).
 */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  if (!supabase) return err(LEARNER_ERRORS.offline)
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${location.origin}/welcome?reset=1`,
  })
  return error ? fail(error) : { ok: true }
}

/** The new password after a reset link (the link signed this browser in). */
export async function setNewPassword(password: string): Promise<AuthResult> {
  if (!supabase) return err(LEARNER_ERRORS.offline)
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return fail(error)
  await refresh()
  return { ok: true }
}
