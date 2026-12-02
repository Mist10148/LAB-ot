/**
 * Class-level aggregation for the teacher dashboard (FR-72–FR-77).
 */
import type { LabEvent } from '@/features/assessment/events'
import { CRITERIA, type Criterion } from '@/features/assessment/scoring'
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
