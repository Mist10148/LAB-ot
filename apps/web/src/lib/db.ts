/**
 * Local-first storage (IndexedDB via Dexie). Every write lands here first and is
 * queued in `outbox` for Supabase sync. Spec: docs/DATA-MODEL.md §6–7
 */
import { Dexie, type EntityTable } from 'dexie'
import type { Mode } from '@/content/types'
import type { LabEvent } from '@/features/assessment/events'
import type { ScoreResult } from '@/features/assessment/scoring'

export type SessionStatus = 'in_progress' | 'completed' | 'abandoned'
export type SessionFlag = 'stuck' | 'safety' | null

export interface SessionRecord {
  id: string
  lessonId: string
  mode: Mode
  groupName: string
  classCode: string | null
  status: SessionStatus
  currentStepId: string | null
  flag: SessionFlag
  startedAt: number
  updatedAt: number
  completedAt: number | null
  /** Serialized player state for pause/resume. */
  state: unknown
  score: ScoreResult | null
  /** True for generated demo sessions (teacher dashboard). */
  demo?: boolean
}

export interface OutboxItem {
  id: string
  table: 'sessions' | 'events'
  payload: unknown
  createdAt: number
  attempts: number
}

export const db = new Dexie('sinag-lab') as Dexie & {
  sessions: EntityTable<SessionRecord, 'id'>
  events: EntityTable<LabEvent, 'id'>
  outbox: EntityTable<OutboxItem, 'id'>
}

db.version(1).stores({
  sessions: 'id, lessonId, status, updatedAt',
  events: 'id, sessionId, type, clientTs',
  outbox: 'id, table, createdAt',
})

/** Save an event locally and queue it for sync, atomically. */
export async function recordEvent(event: LabEvent): Promise<void> {
  await db.transaction('rw', db.events, db.outbox, async () => {
    await db.events.put(event)
    await db.outbox.put({ id: event.id, table: 'events', payload: event, createdAt: Date.now(), attempts: 0 })
  })
}

/** Save (upsert) a session locally and queue it for sync. */
export async function saveSession(session: SessionRecord): Promise<void> {
  await db.transaction('rw', db.sessions, db.outbox, async () => {
    await db.sessions.put(session)
    await db.outbox.put({
      id: `session:${session.id}`,
      table: 'sessions',
      payload: session,
      createdAt: Date.now(),
      attempts: 0,
    })
  })
}
