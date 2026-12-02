/**
 * Outbox sync (P6-07). Local writes are queued in IndexedDB and pushed to Supabase
 * with idempotent upserts (client UUIDs). Runs on `online`, app focus and every 30 s.
 * Failed batches back off exponentially; rows that keep failing move to `deadletter`
 * (kept, never dropped) so they can't block newer rows.
 * No-op when Supabase is not configured (local-first demo mode).
 * Spec: docs/DATA-MODEL.md §7
 */
import type { LabEvent } from '@/features/assessment/events'
import { db, type OutboxItem, type SessionRecord } from './db'
import { getAccessToken, supabase } from './supabase'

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

let flushing = false

export async function flushOutbox(): Promise<{ sent: number; failed: number }> {
  if (!supabase || flushing || !navigator.onLine) return { sent: 0, failed: 0 }
  flushing = true
  try {
    if (!(await getAccessToken())) return { sent: 0, failed: 0 }
    const now = Date.now()
    const batch = await db.outbox
      .orderBy('createdAt')
      .filter((i) => isSendable(i, now))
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

    const { sessions, events } = toRows(ready)
    // Sessions first so events satisfy the foreign key.
    const r1 = sessions.length
      ? await supabase.from('sessions').upsert(sessions, { onConflict: 'id' })
      : { error: null }
    const r2 =
      !r1.error && events.length
        ? await supabase.from('events').upsert(events, { onConflict: 'id', ignoreDuplicates: true })
        : { error: r1.error }

    if (r1.error || r2.error) {
      await db.transaction('rw', db.outbox, db.deadletter, async () => {
        for (const i of ready) {
          const attempts = i.attempts + 1
          if (attempts >= MAX_ATTEMPTS) {
            await db.deadletter.put({ ...i, attempts })
            await db.outbox.delete(i.id)
          } else {
            await db.outbox.update(i.id, {
              attempts,
              nextAttemptAt: Date.now() + backoffMs(attempts),
            })
          }
        }
      })
      return { sent: 0, failed: ready.length }
    }

    await db.transaction('rw', db.outbox, async () => {
      const current = await db.outbox.bulkGet(ready.map((i) => i.id))
      await db.outbox.bulkDelete(deletableIds(ready, current))
    })
    return { sent: ready.length, failed: 0 }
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
  window.addEventListener('online', run)
  window.addEventListener('focus', run)
  const timer = window.setInterval(run, 30_000)
  run()
  return () => {
    window.removeEventListener('online', run)
    window.removeEventListener('focus', run)
    window.clearInterval(timer)
  }
}
