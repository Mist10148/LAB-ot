/**
 * Weekly quests (Challenge Mode, ASSESSMENT §7.6). Each week the app offers three
 * process quests from a pool and the group chooses up to two (autonomy). Quests ask for
 * good science habits, never speed, and finishing one adds a small bonus. Progress is
 * computed from this week's events, so nothing has to be stored except the choice.
 */
import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'

export type QuestId =
  | 'predict'
  | 'self-fix'
  | 'safety'
  | 'observe'
  | 'explain'
  | 'bug-hunt'
  | 'new-lesson'
  | 'mini-game'
  | 'own-hands'

export interface QuestDef {
  id: QuestId
  /** How many of the counted actions finish the quest. */
  target: number
  icon: string
}

/** The pool. Titles and descriptions are i18n keys `quests.<id>` / `quests.<id>_desc`. */
export const QUESTS: readonly QuestDef[] = [
  { id: 'predict', target: 4, icon: '🔮' },
  { id: 'self-fix', target: 1, icon: '🔧' },
  { id: 'safety', target: 5, icon: '🦺' },
  { id: 'observe', target: 5, icon: '👀' },
  { id: 'explain', target: 3, icon: '💬' },
  { id: 'bug-hunt', target: 1, icon: '🐞' },
  { id: 'new-lesson', target: 1, icon: '🧪' },
  { id: 'mini-game', target: 2, icon: '🎲' },
  { id: 'own-hands', target: 3, icon: '✋' },
]

export const QUEST_BONUS = 30
export const MAX_ACCEPTED = 2
export const OFFERED = 3

/** Monday 00:00 (local) of the week containing `ts`. */
export function weekStartOf(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** A stable key for the week, e.g. "2026-11-30". */
export function weekKey(ts: number): string {
  const d = new Date(weekStartOf(ts))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The three quests offered this week: a rotation through the pool, same on every phone. */
export function offeredQuests(ts: number): QuestDef[] {
  const weeks = Math.floor(weekStartOf(ts) / (7 * 24 * 3600 * 1000))
  const start = (weeks * OFFERED) % QUESTS.length
  return Array.from({ length: OFFERED }, (_, i) => QUESTS[(start + i) % QUESTS.length])
}

/**
 * How far the group got on a quest this week. Each action counts once (the same
 * prediction twice is one prediction), like LAB-ot points. Only work done after the
 * quest was accepted (`since`) counts: choosing a quest that is already finished must
 * not pay out at once.
 */
export function questProgress(
  id: QuestId,
  sessions: readonly SessionRecord[],
  events: readonly LabEvent[],
  ts: number,
  since?: number,
): number {
  const weekFrom = weekStartOf(ts)
  const to = weekFrom + 7 * 24 * 3600 * 1000
  const from = Math.max(weekFrom, since ?? weekFrom)
  const week = events.filter((e) => e.clientTs >= from && e.clientTs < to)
  const distinct = (
    type: LabEvent['type'],
    key: (e: LabEvent) => string,
    keep: (e: LabEvent) => boolean = () => true,
  ) => new Set(week.filter((e) => e.type === type && keep(e)).map(key)).size
  switch (id) {
    case 'predict':
      return distinct('prediction_made', (e) => `${e.sessionId}|${String(e.payload.predictionId)}`)
    case 'self-fix':
      // Same key as LAB-ot points (progress.ts pointsKey), so the two always agree.
      return distinct(
        'self_correction',
        (e) => `${e.sessionId}|${String(e.payload.stepId ?? e.stepId)}`,
      )
    case 'safety':
      return distinct('safety_ack', (e) => `${e.sessionId}|${String(e.payload.noteId)}`)
    case 'observe':
      // Colour readings per cup, plus observe steps of lessons without colour cups.
      return (
        distinct('observation_recorded', (e) => `${e.sessionId}|${String(e.payload.region)}`) +
        distinct(
          'step_completed',
          (e) => `${e.sessionId}|${String(e.stepId)}`,
          (e) => String(e.stepId).startsWith('observe'),
        )
      )
    case 'explain':
      return distinct(
        'reflection_answered',
        (e) => `${e.sessionId}|${String(e.payload.reflectionId)}`,
      )
    case 'bug-hunt':
      return distinct(
        'challenge_fixed',
        (e) => `${String(e.payload.lessonId)}:${String(e.payload.challengeId)}`,
      )
    case 'mini-game':
      return distinct(
        'minigame_played',
        (e) => `${String(e.payload.game)}|${new Date(e.clientTs).toDateString()}`,
      )
    case 'new-lesson': {
      // A lesson completed (after accepting) that the group had never completed before.
      const before = new Set(
        sessions
          .filter((s) => s.status === 'completed' && (s.completedAt ?? 0) < from)
          .map((s) => s.lessonId),
      )
      return new Set(
        sessions
          .filter(
            (s) =>
              s.status === 'completed' &&
              (s.completedAt ?? 0) >= from &&
              (s.completedAt ?? 0) < to &&
              !before.has(s.lessonId),
          )
          .map((s) => s.lessonId),
      ).size
    }
    case 'own-hands':
      // Checks passed on the first try.
      return distinct(
        'check_attempt',
        (e) => `${e.sessionId}|${String(e.stepId)}`,
        (e) => e.payload.result === 'correct' && e.payload.attempt === 1,
      )
  }
}

export interface QuestState extends QuestDef {
  progress: number
  done: boolean
  accepted: boolean
}

/** When each quest was accepted (ms), per week. Missing for choices saved before v2. */
export type AcceptedAt = Readonly<Partial<Record<QuestId, number>>>

/** This week's offer, with progress since acceptance for the group's accepted quests. */
export function weekQuests(
  sessions: readonly SessionRecord[],
  events: readonly LabEvent[],
  accepted: readonly QuestId[],
  ts: number,
  acceptedAt: AcceptedAt = {},
): QuestState[] {
  return offeredQuests(ts).map((q) => {
    const on = accepted.includes(q.id)
    // A quest that is not accepted has no progress yet: it starts when chosen.
    const progress = on
      ? Math.max(0, questProgress(q.id, sessions, events, ts, acceptedAt[q.id]))
      : 0
    return {
      ...q,
      progress: Math.min(progress, q.target),
      done: progress >= q.target,
      accepted: on,
    }
  })
}

/** Bonus points: QUEST_BONUS for every accepted quest finished, over all weeks. */
export function questBonus(
  sessions: readonly SessionRecord[],
  events: readonly LabEvent[],
  acceptedByWeek: Readonly<Record<string, readonly QuestId[]>>,
  now: number,
  acceptedAtByWeek: Readonly<Record<string, AcceptedAt>> = {},
): number {
  let bonus = 0
  for (const [key, ids] of Object.entries(acceptedByWeek)) {
    const ts = new Date(`${key}T12:00:00`).getTime()
    // The week counts from its Monday 00:00, not from the noon used to name it (B-153).
    if (!Number.isFinite(ts) || weekStartOf(ts) > now) continue
    for (const id of ids.slice(0, MAX_ACCEPTED)) {
      const q = QUESTS.find((x) => x.id === id)
      const since = acceptedAtByWeek[key]?.[id]
      if (q && questProgress(id, sessions, events, ts, since) >= q.target) bonus += QUEST_BONUS
    }
  }
  return bonus
}
