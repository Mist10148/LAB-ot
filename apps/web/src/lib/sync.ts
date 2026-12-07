/**
 * Outbox sync (P6-07). Local writes are queued in IndexedDB and pushed to Supabase
 * with idempotent upserts (client UUIDs). Runs on `online`, app focus and every 30 s.
 * Failed batches back off exponentially; rows that keep failing move to `deadletter`
 * (kept, never dropped) so they can't block newer rows.
 * No-op when Supabase is not configured (local-first demo mode).
 * Spec: docs/DATA-MODEL.md §7
 */
import type { LabEvent } from '@/features/assessment/events'
import { useAuth } from './auth'
import { db, type OutboxItem, type SessionRecord } from './db'
import { functionsUrl, supabase } from './supabase'

export const MAX_ATTEMPTS = 8
const BATCH = 100
const BASE_BACKOFF_MS = 15_000
const MAX_BACKOFF_MS = 30 * 60_000

export function sessionRow(s: SessionRecord) {
  return {
    id: s.id,
    lesson_id: s.lessonId,
    mode: s.mode,
    group_name: s.groupName,
    class_code: s.classCode,
    class_id: s.classId ?? null,
    assignment_id: s.assignmentId ?? null,
    status: s.status,
    current_step_id: s.currentStepId,
    flag: s.flag,
    started_at: new Date(s.startedAt).toISOString(),
    updated_at: new Date(s.updatedAt).toISOString(),
    completed_at: s.completedAt ? new Date(s.completedAt).toISOString() : null,
    score: s.score,
  }
}

export function eventRow(e: LabEvent) {
  return {
    id: e.id,
    session_id: e.sessionId,
    type: e.type,
    step_id: e.stepId ?? null,
    payload: e.payload,
    client_ts: new Date(e.clientTs).toISOString(),
  }
}

/** Split outbox items into rows per table. Demo sessions never leave the device. */
export function toRows(items: readonly OutboxItem[]) {
  const sessions = new Map<string, ReturnType<typeof sessionRow>>()
  const events: ReturnType<typeof eventRow>[] = []
  for (const it of items) {
    if (it.table === 'sessions') {
      const s = it.payload as SessionRecord
      if (!s.demo) sessions.set(s.id, sessionRow(s)) // last write wins
    } else {
      events.push(eventRow(it.payload as LabEvent))
    }
  }
  return { sessions: [...sessions.values()], events }
}

/** Delay before the next try after `attempts` failures: 15 s, 30 s, 60 s … capped at 30 min. */
export function backoffMs(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1))
}

/** Rows that may be sent now (not dead, backoff elapsed). */
export function isSendable(item: OutboxItem, now: number): boolean {
  return item.attempts < MAX_ATTEMPTS && (item.nextAttemptAt ?? 0) <= now
}

/**
 * Ids that are safe to delete after a successful upload: a row re-saved while the
 * upload was in flight has a newer `rev` and must stay queued.
 */
export function deletableIds(
  sent: readonly OutboxItem[],
  current: readonly (OutboxItem | undefined)[],
): string[] {
  return sent
    .filter((s, i) => current[i] !== undefined && (current[i]!.rev ?? 0) === (s.rev ?? 0))
    .map((s) => s.id)
}

/** The session id an outbox row belongs to. */
export function sessionIdOf(item: OutboxItem): string {
  return item.table === 'sessions'
    ? (item.payload as SessionRecord).id
    : (item.payload as LabEvent).sessionId
}

/** Rows of work that can never upload are dropped from the queue after this long (B-165). */
export const LOCAL_ONLY_TTL_MS = 30 * 24 * 3_600_000

/**
 * Outbox rows that only this phone will ever keep: work outside a class (solo lessons,
 * games, the weekly kit) queued over `LOCAL_ONLY_TTL_MS` ago. The sessions and events
 * themselves stay in their tables; only the queue entry goes, so the Sync card stops
 * counting them as "waiting" forever (B-165). `classOf` maps a session id to its class.
 */
export function staleLocalOnly(
  items: readonly OutboxItem[],
  classOf: ReadonlyMap<string, string | null | undefined>,
  now: number,
): string[] {
  return items
    .filter((i) => now - i.createdAt > LOCAL_ONLY_TTL_MS && !classOf.get(sessionIdOf(i)))
    .map((i) => i.id)
}

/** Drops stale local-only rows from the queue (see `staleLocalOnly`). */
export async function pruneLocalOnly(now = Date.now()): Promise<number> {
  const old = await db.outbox
    .where('createdAt')
    .below(now - LOCAL_ONLY_TTL_MS)
    .toArray()
  if (!old.length) return 0
  const ids = [...new Set(old.map(sessionIdOf))]
  const sessions = await db.sessions.bulkGet(ids)
  const classOf = new Map(ids.map((id, i) => [id, sessions[i]?.classId ?? null]))
  const drop = staleLocalOnly(old, classOf, now)
  await db.outbox.bulkDelete(drop)
  return drop.length
}

/**
 * How many queued rows can upload for whoever is signed in, or null when nothing on
 * this phone uploads (no class joined): the Sync card then says "saved on this phone".
 */
export async function uploadableCount(): Promise<number | null> {
  const { role, classId } = useAuth.getState()
  if (!supabase || role !== 'group' || !classId) return null
  const inClass = new Set(await db.sessions.where('classId').equals(classId).primaryKeys())
  return db.outbox.filter((i) => inClass.has(sessionIdOf(i))).count()
}

/**
 * Group rows by session so a failing session (bad foreign key, a class the group has
 * left) can be retried and dead-lettered on its own without blocking the others.
 */
export function groupBySession(items: readonly OutboxItem[]): OutboxItem[][] {
  const groups = new Map<string, OutboxItem[]>()
  for (const it of items) {
    const k = sessionIdOf(it)
    groups.set(k, [...(groups.get(k) ?? []), it])
  }
  return [...groups.values()]
}

type Rows = ReturnType<typeof toRows>
type UploadError = { code?: string; message?: string } | null

async function upload({ sessions, events }: Rows): Promise<UploadError> {
  if (!supabase) return { message: 'not configured' }
  // Sessions first so events satisfy the foreign key.
  if (sessions.length) {
    const { error } = await supabase.from('sessions').upsert(sessions, { onConflict: 'id' })
    if (error) return error
  }
  if (events.length) {
    const { error } = await supabase
      .from('events')
      .upsert(events, { onConflict: 'id', ignoreDuplicates: true })
    if (error) return error
  }
  return null
}

/** Upload one session's rows. A deleted assignment (FK 23503) is retried without it. */
async function uploadSession(rows: Rows): Promise<UploadError> {
  const error = await upload(rows)
  if (error?.code === '23503' && rows.sessions.some((r) => r.assignment_id)) {
    return upload({ ...rows, sessions: rows.sessions.map((r) => ({ ...r, assignment_id: null })) })
  }
  return error
}

/** Wait before retrying after a network blip or server outage (does not use up attempts). */
const TRANSIENT_RETRY_MS = 60_000

/**
 * A failure that says nothing about the rows themselves (B-93): no connection, a captive
 * portal, a timeout or a 5xx. Only real rejections (a PostgREST/Postgres error code)
 * count toward MAX_ATTEMPTS, so an hour of bad Wi-Fi can't dead-letter a class's work.
 */
export function isTransient(error: UploadError): boolean {
  if (!error) return false
  const code = error.code ?? ''
  if (!code) return true
  return /^5\d\d$/.test(code) || /fetch|network|timeout|timed out|abort/i.test(error.message ?? '')
}

async function markFailed(items: readonly OutboxItem[], error: UploadError) {
  if (isTransient(error)) {
    await db.outbox.bulkUpdate(
      items.map((i) => ({
        key: i.id,
        changes: { nextAttemptAt: Date.now() + TRANSIENT_RETRY_MS },
      })),
    )
    return
  }
  await db.transaction('rw', db.outbox, db.deadletter, async () => {
    for (const i of items) {
      const attempts = i.attempts + 1
      if (attempts >= MAX_ATTEMPTS) {
        await db.deadletter.put({ ...i, attempts })
        await db.outbox.delete(i.id)
      } else {
        await db.outbox.update(i.id, { attempts, nextAttemptAt: Date.now() + backoffMs(attempts) })
      }
    }
  })
}

async function markSent(items: readonly OutboxItem[]) {
  await db.transaction('rw', db.outbox, async () => {
    const current = await db.outbox.bulkGet(items.map((i) => i.id))
    await db.outbox.bulkDelete(deletableIds(items, current))
  })
}

/** Ask the server to recompute scores of sessions that just finished syncing (P6-08). */
async function requestServerScores(sessionIds: string[], token: string) {
  const url = functionsUrl('score-session')
  if (!url || !sessionIds.length) return
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ sessionIds: sessionIds.slice(0, 50) }),
    })
  } catch {
    // Best effort: the teacher dashboard asks again later.
  }
}

let flushing = false

export async function flushOutbox(): Promise<{ sent: number; failed: number }> {
  if (!supabase || flushing || !navigator.onLine) return { sent: 0, failed: 0 }
  flushing = true
  try {
    // Never create an account just to sync: only a group that joined a class has
    // somewhere to send its work (RLS checks the class), and only rows of that class go.
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    const { role, classId } = useAuth.getState()
    if (!token || role !== 'group' || !classId) return { sent: 0, failed: 0 }
    // Indexed: only this class's session ids, not every session with its whole state.
    const inClass = new Set(await db.sessions.where('classId').equals(classId).primaryKeys())
    const belongs = (i: OutboxItem) => inClass.has(sessionIdOf(i))

    const now = Date.now()
    const batch = await db.outbox
      .orderBy('createdAt')
      .filter((i) => isSendable(i, now) && belongs(i))
      .limit(BATCH)
      .toArray()
    if (!batch.length) return { sent: 0, failed: 0 }

    // Make sure every event's session row travels with it (FK on the server).
    const inBatch = new Set(batch.map((i) => i.id))
    const needed = [
      ...new Set(
        batch
          .filter((i) => i.table === 'events')
          .map((i) => `session:${(i.payload as LabEvent).sessionId}`),
      ),
    ].filter((id) => !inBatch.has(id))
    const extra = (await db.outbox.bulkGet(needed)).filter((x): x is OutboxItem => !!x)
    const ready = [...extra, ...batch]

    // Fast path: one request for everything. On failure, retry session by session.
    const groups = (await upload(toRows(ready))) ? groupBySession(ready) : [ready]
    let sent = 0
    let failed = 0
    const touched = new Set<string>()
    for (const g of groups) {
      const rows = toRows(g)
      const error = groups.length === 1 && g === ready ? null : await uploadSession(rows)
      if (error) {
        await markFailed(g, error)
        failed += g.length
        continue
      }
      await markSent(g)
      sent += g.length
      for (const it of g) touched.add(sessionIdOf(it))
    }
    // The server closes a session's event log once it has scored it, so only ask for a
    // score when none of the session's rows are still waiting in the outbox.
    // A session's last events may travel in a later batch than its completed row, so
    // check every session this flush touched.
    const pending = new Set(
      (
        await db.outbox
          .where('sessionId')
          .anyOf([...touched])
          .toArray()
      ).map(sessionIdOf),
    )
    const done = (await db.sessions.bulkGet([...touched])).filter(
      (x) => x?.status === 'completed' && !x.demo && !pending.has(x.id),
    )
    void requestServerScores(
      done.map((x) => x!.id),
      token,
    )
    return { sent, failed }
  } finally {
    flushing = false
  }
}

/** Move dead rows back into the outbox for another round of tries. */
export async function retryDeadLetters(): Promise<number> {
  return db.transaction('rw', db.outbox, db.deadletter, async () => {
    const dead = await db.deadletter.toArray()
    await db.outbox.bulkPut(dead.map((d) => ({ ...d, attempts: 0, nextAttemptAt: 0 })))
    await db.deadletter.clear()
    return dead.length
  })
}

/** Start background sync triggers. Returns a cleanup function. */
export function startSync(): () => void {
  if (!supabase) return () => undefined
  const run = () => void flushOutbox()
  void pruneLocalOnly().catch(() => undefined)
  // Coming back online also gives dead rows another round, in case they died offline (B-93).
  const online = () => void retryDeadLetters().then(run, run)
  window.addEventListener('online', online)
  window.addEventListener('focus', run)
  const timer = window.setInterval(run, 30_000)
  run()
  return () => {
    window.removeEventListener('online', online)
    window.removeEventListener('focus', run)
    window.clearInterval(timer)
  }
}
