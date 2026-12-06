/**
 * Class-level aggregation for the teacher dashboard (FR-72–FR-77).
 */
import type { LabEvent } from '@/features/assessment/events'
import { CRITERIA, type Criterion } from '@/features/assessment/scoring'
import type { Lesson } from '@/content/types'
import type { SessionRecord } from '@/lib/db'

export type GroupStatus = 'done' | 'safety' | 'stuck' | 'on_track'

export function groupStatus(s: Pick<SessionRecord, 'status' | 'flag'>): GroupStatus {
  if (s.status === 'completed') return 'done'
  if (s.flag === 'safety') return 'safety'
  if (s.flag === 'stuck') return 'stuck'
  return 'on_track'
}

/** Average percentage per criterion over scored sessions. */
export function classAverages(
  sessions: readonly SessionRecord[],
): { criterion: Criterion; pct: number }[] {
  const scored = sessions.filter((s) => s.score)
  return CRITERIA.map(({ id, max }) => ({
    criterion: id,
    pct: scored.length
      ? Math.round(
          (scored.reduce((a, s) => a + s.score!.criteria[id], 0) / scored.length / max) * 100,
        )
      : 0,
  }))
}

/** Most frequently failed checks across all sessions (common mistakes). */
export function mostFailedChecks(
  events: readonly LabEvent[],
  limit = 5,
): { checkId: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const e of events) {
    if (e.type !== 'check_attempt' || e.payload.result === 'correct') continue
    for (const id of (e.payload.failedRules as string[] | undefined) ?? [])
      counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([checkId, count]) => ({ checkId, count }))
    .sort((a, b) => b.count - a.count || a.checkId.localeCompare(b.checkId))
    .slice(0, limit)
}

/** Normalise a question so small wording differences group together. */
export function questionKey(q: string): string {
  return q
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\b(po|ba|ho|please|pls|naman|bala)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Most-asked AI Lab Guide questions (P7-14): groups questions by a normalised key and
 * keeps the first wording seen. Only text questions are stored (never images).
 */
export function mostAskedQuestions(
  events: readonly LabEvent[],
  limit = 5,
): { question: string; count: number; stepId?: string }[] {
  const groups = new Map<string, { question: string; count: number; stepId?: string }>()
  for (const e of events) {
    if (e.type !== 'hint_used' || e.payload.source !== 'ai') continue
    const q = typeof e.payload.question === 'string' ? e.payload.question.trim() : ''
    const key = questionKey(q)
    if (!key) continue
    const g = groups.get(key)
    if (g) g.count++
    else groups.set(key, { question: q.slice(0, 160), count: 1, stepId: e.stepId })
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || a.question.localeCompare(b.question))
    .slice(0, limit)
}

export interface CoverageRow {
  lessonId: string
  /** Competency text in the lesson (localise with tr()). */
  competency: Lesson['competencies'][number]
  started: number
  completed: number
  /** Completed sessions at Fairly Satisfactory (75) or above. */
  meeting: number
  avgTotal: number | null
}

/**
 * Competency coverage (P7-15): for every competency of every lesson the class has
 * worked on, how many groups started, completed and met the 75-point level.
 */
export function competencyCoverage(
  sessions: readonly SessionRecord[],
  lessonOf: (id: string) => Lesson | undefined,
): CoverageRow[] {
  const byLesson = new Map<string, SessionRecord[]>()
  for (const s of sessions) byLesson.set(s.lessonId, [...(byLesson.get(s.lessonId) ?? []), s])
  const rows: CoverageRow[] = []
  for (const [lessonId, list] of byLesson) {
    const lesson = lessonOf(lessonId)
    if (!lesson) continue
    const done = list.filter((s) => s.status === 'completed' && s.score)
    const avg = done.length
      ? Math.round(done.reduce((n, s) => n + (s.score?.total ?? 0), 0) / done.length)
      : null
    for (const competency of lesson.competencies)
      rows.push({
        lessonId,
        competency,
        started: list.length,
        completed: done.length,
        meeting: done.filter((s) => (s.score?.total ?? 0) >= 75).length,
        avgTotal: avg,
      })
  }
  return rows.sort((a, b) => b.started - a.started || a.lessonId.localeCompare(b.lessonId))
}

/**
 * A group's sandbox session in one line for the teacher (P8-76): "explored: vinegar,
 * baking soda, red cabbage; found: …", from the synced events of that session. Names
 * are given by the caller (materials, household chemicals, catalog experiments).
 */
export function sandboxSummary(
  sessionId: string,
  events: readonly Pick<LabEvent, 'sessionId' | 'type' | 'payload'>[],
  nameOf: { material: (id: string) => string; experiment: (id: string) => string },
): { explored: string[]; found: string[] } {
  const explored: string[] = []
  const found: string[] = []
  for (const e of events) {
    if (e.sessionId !== sessionId) continue
    const m = e.payload.materialId
    const x = e.payload.experimentId
    if (e.type === 'sandbox_explored' && typeof m === 'string') {
      const name = nameOf.material(m)
      if (!explored.includes(name)) explored.push(name)
    }
    if (e.type === 'sandbox_found' && typeof x === 'string') {
      const name = nameOf.experiment(x)
      if (!found.includes(name)) found.push(name)
    }
  }
  return { explored, found }
}

/** Event types worth showing in a group's timeline (P6-11), in display order of interest. */
export const TIMELINE_TYPES: ReadonlySet<LabEvent['type']> = new Set([
  'session_started',
  'safety_ack',
  'safety_violation',
  'prediction_made',
  'check_attempt',
  'self_correction',
  'hint_used',
  'gap_filled',
  'observation_recorded',
  'reflection_answered',
  'step_completed',
  'session_completed',
  'ai_reported',
  'sandbox_explored',
  'sandbox_found',
])

/**
 * i18n key for a timeline event. `gap_filled` is a documented substitute in Improvised
 * (P5-12); older sessions also hold virtual fills from before P5-13, shown as such.
 */
export function timelineLabelKey(e: Pick<LabEvent, 'type' | 'payload'>): string {
  if (e.type === 'gap_filled' && e.payload.how === 'substitute')
    return 'teacher.ev_gap_filled_substitute'
  return `teacher.ev_${e.type}`
}

/** A group's process events in time order, without the noisy ones. */
export function timeline(events: readonly LabEvent[]): LabEvent[] {
  return events.filter((e) => TIMELINE_TYPES.has(e.type)).sort((a, b) => a.clientTs - b.clientTs)
}
