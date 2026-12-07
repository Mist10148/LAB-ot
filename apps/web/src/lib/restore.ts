/**
 * Restore a learner's progress on sign-in (docs/plans/student-accounts.md §3, P8-107):
 * their own sessions and events come down from the server and are merged into Dexie by
 * client UUID. Nothing is queued again (`bulkPut`, never `saveSession`), and no progress
 * table exists: points, medals, science days, the colour journal and quests are computed
 * from sessions and events as always.
 */
import { applyQuestChoices } from '@/features/challenge/questStore'
import type { EventType, LabEvent } from '@/features/assessment/events'
import type { ScoreResult } from '@/features/assessment/scoring'
import type { Mode } from '@/content/types'
import { db, type SessionRecord, type SessionStatus } from './db'
import { supabase } from './supabase'
import { HOLDER_PREFIX } from './sync'

export interface SessionRowIn {
  id: string
  lesson_id: string
  mode: string
  group_name: string
  class_code: string | null
  class_id: string | null
  assignment_id: string | null
  status: string
  current_step_id: string | null
  flag: string | null
  started_at: string
  updated_at: string
  completed_at: string | null
  score: unknown
  score_source?: string | null
}

export interface EventRowIn {
  id: string
  session_id: string
  type: string
  step_id: string | null
  payload: Record<string, unknown> | null
  client_ts: string
}

const ms = (t: string | null) => (t ? Date.parse(t) : null)

/**
 * A server session as this phone keeps it. The server has no paused player state, so an
 * unfinished one can't be resumed here: it comes back as `abandoned` (its progress counts;
 * the lesson can be started again).
 */
export function toLocalSession(r: SessionRowIn, ownerId: string): SessionRecord {
  const status: SessionStatus = r.status === 'completed' ? 'completed' : 'abandoned'
  return {
    id: r.id,
    lessonId: r.lesson_id,
    mode: r.mode as Mode,
    groupName: r.group_name,
    classCode: r.class_code,
    classId: r.class_id,
    assignmentId: r.assignment_id,
    status,
    currentStepId: r.current_step_id,
    flag: (r.flag as SessionRecord['flag']) ?? null,
    startedAt: ms(r.started_at) ?? 0,
    updatedAt: ms(r.updated_at) ?? 0,
    completedAt: ms(r.completed_at),
    state: null,
    score: (r.score as ScoreResult | null) ?? null,
    scoreSource: (r.score_source as SessionRecord['scoreSource']) ?? null,
    ownerId,
  }
}

/** A server event as this phone keeps it; a holder session maps back to its local id. */
export function toLocalEvent(r: EventRowIn, holders: ReadonlyMap<string, string>): LabEvent {
  return {
    id: r.id,
    sessionId: holders.get(r.session_id) ?? r.session_id,
    type: r.type as EventType,
    stepId: r.step_id ?? undefined,
    payload: r.payload ?? {},
    clientTs: ms(r.client_ts) ?? 0,
  }
}

/**
 * Merge, never overwrite: the union of local and server sessions by client UUID. Where
 * both have one, the newer `updatedAt` wins (a local in-progress session with its paused
 * state beats an older server copy). Returns the server sessions to write.
 */
export function mergeSessions(
  local: ReadonlyMap<string, Pick<SessionRecord, 'updatedAt'>>,
  remote: readonly SessionRecord[],
): SessionRecord[] {
  return remote.filter((r) => {
    const mine = local.get(r.id)
    return !mine || r.updatedAt > mine.updatedAt
  })
}

/** Events are immutable: only those this phone lacks are written. */
export function newEvents(local: ReadonlySet<string>, remote: readonly LabEvent[]): LabEvent[] {
  return remote.filter((e) => !local.has(e.id))
}

const PAGE = 500
const IDS_PER_QUERY = 100

/** Brings the signed-in learner's sessions and events down and merges them. */
export async function restoreLearner(uid: string): Promise<{ sessions: number; events: number }> {
  if (!supabase) return { sessions: 0, events: 0 }
  const rows: SessionRowIn[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('sessions')
      .select('*')
      .eq('group_id', uid)
      .order('updated_at')
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...((data ?? []) as SessionRowIn[]))
    if (!data || data.length < PAGE) break
  }
  const holders = new Map(
    rows
      .filter((r) => r.lesson_id.startsWith(HOLDER_PREFIX))
      .map((r) => [r.id, r.lesson_id.slice(HOLDER_PREFIX.length)]),
  )
  const sessions = rows.filter((r) => !holders.has(r.id)).map((r) => toLocalSession(r, uid))
  const events: LabEvent[] = []
  const ids = rows.map((r) => r.id)
  for (let i = 0; i < ids.length; i += IDS_PER_QUERY) {
    const chunk = ids.slice(i, i + IDS_PER_QUERY)
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('events')
        .select('id, session_id, type, step_id, payload, client_ts')
        .in('session_id', chunk)
        .order('client_ts')
        .range(from, from + 999)
      if (error) throw error
      events.push(...((data ?? []) as EventRowIn[]).map((e) => toLocalEvent(e, holders)))
      if (!data || data.length < 1000) break
    }
  }
  const result = await db.transaction('rw', db.sessions, db.events, async () => {
    const have = await db.sessions.bulkGet(sessions.map((s) => s.id))
    const local = new Map(
      have.filter((s): s is SessionRecord => !!s).map((s) => [s.id, s] as const),
    )
    const toPut = mergeSessions(local, sessions)
    const haveEvents = await db.events.bulkGet(events.map((e) => e.id))
    const fresh = newEvents(
      new Set(haveEvents.filter((e): e is LabEvent => !!e).map((e) => e.id)),
      events,
    )
    await db.sessions.bulkPut(toPut)
    await db.events.bulkPut(fresh)
    return { sessions: toPut.length, events: fresh.length, fresh }
  })
  applyQuestChoices(result.fresh)
  return { sessions: result.sessions, events: result.events }
}
