/**
 * Local-first storage (IndexedDB via Dexie). Every write lands here first and is
 * queued in `outbox` for Supabase sync. Spec: docs/DATA-MODEL.md §6–7
 */
import { Dexie, type EntityTable } from 'dexie'
import { currentOwner } from './owner'
import type { Lesson, Mode } from '@/content/types'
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
  /** Server class id once the group has joined a class (P6-04). */
  classId?: string | null
  /** Teacher assignment this session belongs to (P6-05). */
  assignmentId?: string | null
  status: SessionStatus
  currentStepId: string | null
  flag: SessionFlag
  startedAt: number
  updatedAt: number
  completedAt: number | null
  /** Serialized player state for pause/resume. */
  state: unknown
  score: ScoreResult | null
  /** Who computed the score on the server (P6-08); absent for local-only sessions. */
  scoreSource?: 'client' | 'server' | 'teacher' | null
  /** True for generated demo sessions (teacher dashboard). */
  demo?: boolean
  /**
   * The learner account this session belongs to (P8-105): set while a learner is signed
   * in, or when they save the phone's earlier progress. Not indexed (no Dexie version).
   */
  ownerId?: string | null
}

export interface OutboxItem {
  id: string
  table: 'sessions' | 'events'
  payload: unknown
  /** First time this row was queued. Kept across re-saves so ordering stays stable. */
  createdAt: number
  attempts: number
  /** Bumped on every re-save of the same row; guards against deleting an unsent update. */
  rev?: number
  /** Earliest time the next upload may be tried (exponential backoff). */
  nextAttemptAt?: number
  /** Session the row belongs to (indexed, so sync never scans the whole outbox). */
  sessionId?: string
  /** The learner who queued it (P8-105): a learner's sync sends only its own rows. */
  owner?: string | null
}

/** A lesson made or imported with the lesson builder (P7-16). Local to this device. */
export interface CustomLessonRecord {
  id: string
  lesson: Lesson
  /** Bundled lesson it was duplicated from, if any. */
  baseId: string | null
  updatedAt: number
}

/**
 * A correction of the scan (P8-136): which label the group fixed and how. Labels only: no
 * image, box or frame, no names. Kept on this phone and never queued for sync; it tells
 * the team which items to photograph and retrain first.
 */
export interface CorrectionRecord {
  id?: number
  at: number
  source: 'finder' | 'lesson' | 'sandbox'
  /** What was corrected: a removed or wrong item, a count one less or more, an answered
   *  "beaker or cup?" question, or "Neither". */
  kind: 'not_right' | 'remove' | 'minus' | 'plus' | 'ask' | 'neither'
  /** The detector class or material the scan had. */
  from: string
  /** What the group chose instead (an answered question). */
  to?: string
}

export const db = new Dexie('sinag-lab') as Dexie & {
  sessions: EntityTable<SessionRecord, 'id'>
  events: EntityTable<LabEvent, 'id'>
  outbox: EntityTable<OutboxItem, 'id'>
  /** Outbox rows that failed too many times; kept for manual retry, never lost. */
  deadletter: EntityTable<OutboxItem, 'id'>
  lessons: EntityTable<CustomLessonRecord, 'id'>
  /** The group's corrections of the scan, labels only, never synced (P8-136). */
  corrections: EntityTable<CorrectionRecord, 'id'>
}

db.version(1).stores({
  sessions: 'id, lessonId, status, updatedAt',
  events: 'id, sessionId, type, clientTs',
  outbox: 'id, table, createdAt',
})

db.version(2).stores({
  outbox: 'id, table, createdAt',
  deadletter: 'id, table, createdAt',
})

db.version(3).stores({
  lessons: 'id, updatedAt',
})

// v4 indexes rows by session/class so the 30 s sync loop reads only what it needs.
db.version(4)
  .stores({
    sessions: 'id, lessonId, status, updatedAt, classId',
    outbox: 'id, table, createdAt, sessionId',
    deadletter: 'id, table, createdAt, sessionId',
  })
  .upgrade(async (tx) => {
    const fill = (i: OutboxItem) => {
      i.sessionId =
        i.table === 'sessions' ? (i.payload as SessionRecord).id : (i.payload as LabEvent).sessionId
    }
    await tx.table<OutboxItem>('outbox').toCollection().modify(fill)
    await tx.table<OutboxItem>('deadletter').toCollection().modify(fill)
  })

// v5: corrections of the scan, local only (P8-136).
db.version(5).stores({
  corrections: '++id, at, from',
})

/**
 * Sessions started on a lesson's demo path (P8-212) carry this id prefix. They and their
 * events stay on the phone: nothing about a stage demo is queued for sync.
 */
export const DEMO_SESSION_PREFIX = 'demo-'
export const isDemoSessionId = (id: string | null | undefined) =>
  !!id && id.startsWith(DEMO_SESSION_PREFIX)

/** Save an event locally and queue it for sync, atomically. */
export async function recordEvent(event: LabEvent): Promise<void> {
  const owner = currentOwner()
  if (isDemoSessionId(event.sessionId)) {
    await db.events.put(event)
    return
  }
  await db.transaction('rw', db.events, db.outbox, async () => {
    await db.events.put(event)
    await db.outbox.put({
      id: event.id,
      table: 'events',
      payload: event,
      sessionId: event.sessionId,
      createdAt: Date.now(),
      attempts: 0,
      rev: 1,
      owner,
    })
  })
}

/** Save (upsert) a session locally and queue it for sync. */
export async function saveSession(session: SessionRecord): Promise<void> {
  // A session started or continued while a learner is signed in is theirs.
  const owner = currentOwner()
  if (owner && !session.ownerId) session = { ...session, ownerId: owner }
  if (isDemoSessionId(session.id)) {
    await db.sessions.put(session)
    return
  }
  await db.transaction('rw', db.sessions, db.outbox, async () => {
    await db.sessions.put(session)
    const id = `session:${session.id}`
    const prev = await db.outbox.get(id)
    await db.outbox.put({
      id,
      table: 'sessions',
      payload: session,
      sessionId: session.id,
      // Keep the original queue time so the session row is always sent before its events.
      createdAt: prev?.createdAt ?? Date.now(),
      attempts: 0,
      rev: (prev?.rev ?? 0) + 1,
      owner: session.ownerId ?? null,
    })
  })
}
