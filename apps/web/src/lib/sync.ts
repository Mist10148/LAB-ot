/**
 * Outbox sync (P6-07). Local writes are queued in IndexedDB and pushed to Supabase
 * with idempotent upserts (client UUIDs). Runs on `online`, app focus and every 30 s.
 * No-op when Supabase is not configured (local-first demo mode).
 * Spec: docs/DATA-MODEL.md §7
 */
import type { LabEvent } from '@/features/assessment/events'
import { db, type OutboxItem, type SessionRecord } from './db'
import { getAccessToken, supabase } from './supabase'

export const MAX_ATTEMPTS = 8
const BATCH = 100

export function sessionRow(s: SessionRecord) {
  return {
    id: s.id,
    lesson_id: s.lessonId,
    mode: s.mode,
    group_name: s.groupName,
    class_code: s.classCode,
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

let flushing = false

export async function flushOutbox(): Promise<{ sent: number; failed: number }> {
  if (!supabase || flushing || !navigator.onLine) return { sent: 0, failed: 0 }
  flushing = true
  try {
    if (!(await getAccessToken())) return { sent: 0, failed: 0 }
    const items = await db.outbox.orderBy('createdAt').limit(BATCH).toArray()
    const ready = items.filter((i) => i.attempts < MAX_ATTEMPTS)
    if (!ready.length) return { sent: 0, failed: 0 }
    const { sessions, events } = toRows(ready)
    // Sessions first so events satisfy the foreign key.
    const r1 = sessions.length ? await supabase.from('sessions').upsert(sessions, { onConflict: 'id' }) : { error: null }
    const r2 = !r1.error && events.length ? await supabase.from('events').upsert(events, { onConflict: 'id', ignoreDuplicates: true }) : { error: r1.error }
    if (r1.error || r2.error) {
      await db.outbox.bulkUpdate(ready.map((i) => ({ key: i.id, changes: { attempts: i.attempts + 1 } })))
      return { sent: 0, failed: ready.length }
    }
    await db.outbox.bulkDelete(ready.map((i) => i.id))
    return { sent: ready.length, failed: 0 }
  } finally {
    flushing = false
  }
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
