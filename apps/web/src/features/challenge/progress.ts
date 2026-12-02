/**
 * Challenge Mode progress (P7-11/P7-13). Pure functions over the group's local
 * sessions and process events. Spec: docs/ASSESSMENT.md §7.
 *
 * Design rules (see docs/ASSESSMENT.md §7.1):
 *  - reward process skills, never speed; points are never taken away
 *  - no leaderboards: progress is private to the group, the class shares one goal
 *  - no streak loss: science days count up per week and simply pause
 */
import type { Lesson } from '@/content/types'
import type { LabEvent } from '@/features/assessment/events'
import type { Star } from '@/features/assessment/scoring'
import type { SessionRecord } from '@/lib/db'

export type SkillId = 'safety' | 'predictor' | 'observer' | 'fixer' | 'independent' | 'explainer'
export type Tier = 'bronze' | 'silver' | 'gold'

export const SKILLS: readonly SkillId[] = [
  'safety',
  'predictor',
  'observer',
  'fixer',
  'independent',
  'explainer',
]
export const TIERS: readonly Tier[] = ['bronze', 'silver', 'gold']
/** Lessons (or fixed bugs, for the Fixer) needed for each tier. */
export const TIER_AT: Record<Tier, number> = { bronze: 1, silver: 3, gold: 5 }

/** Points per process event. Nothing is ever deducted. */
export const POINTS: Partial<Record<LabEvent['type'], number>> = {
  safety_ack: 5,
  prediction_made: 10,
  observation_recorded: 5,
  self_correction: 15,
  reflection_answered: 10,
  step_completed: 2,
  session_completed: 25,
  challenge_fixed: 20,
}

/** Mastery levels: names follow the sun rising. Thresholds in Sinag points. */
export const LEVELS = [
  { id: 'spark', min: 0 },
  { id: 'glow', min: 100 },
  { id: 'beam', min: 300 },
  { id: 'ray', min: 600 },
  { id: 'sunrise', min: 1000 },
  { id: 'daylight', min: 1600 },
] as const
export type LevelId = (typeof LEVELS)[number]['id']

const STAR_SKILL: Record<Star, SkillId> = {
  safety: 'safety',
  scientist: 'predictor',
  sharp_eye: 'observer',
  fixer: 'fixer',
  independent: 'independent',
}

export interface SkillProgress {
  count: number
  tier: Tier | null
  /** Count needed for the next tier, or null at gold. */
  next: number | null
}

export interface ChallengeProgress {
  points: number
  level: { id: LevelId; min: number; next: number | null; pct: number }
  skills: Record<SkillId, SkillProgress>
  /** Distinct days with lab activity: this week (Mon–Sun) and ever. */
  days: { thisWeek: number; total: number }
  /** Indicator colour labels the group has observed, in first-seen order. */
  colors: string[]
  completedLessons: Set<string>
  fixedChallenges: Set<string>
}

export function tierFor(count: number): Tier | null {
  let t: Tier | null = null
  for (const tier of TIERS) if (count >= TIER_AT[tier]) t = tier
  return t
}

function nextFor(count: number): number | null {
  for (const tier of TIERS) if (count < TIER_AT[tier]) return TIER_AT[tier]
  return null
}

function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function weekStart(now: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  const dow = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - dow)
  return d.getTime()
}

export function levelFor(points: number): ChallengeProgress['level'] {
  let i = 0
  for (let k = 0; k < LEVELS.length; k++) if (points >= LEVELS[k].min) i = k
  const cur = LEVELS[i]
  const nxt = LEVELS[i + 1]
  const pct = nxt ? Math.round(((points - cur.min) / (nxt.min - cur.min)) * 100) : 100
  return { id: cur.id, min: cur.min, next: nxt?.min ?? null, pct }
}

export interface ProgressOptions {
  now?: number
  /** Leave one session out (to compute "before this lesson" on the summary). */
  excludeSessionId?: string
  getLesson?: (id: string) => Lesson | undefined
}

export function computeProgress(
  allSessions: readonly SessionRecord[],
  allEvents: readonly LabEvent[],
  opts: ProgressOptions = {},
): ChallengeProgress {
  const now = opts.now ?? Date.now()
  const sessions = allSessions.filter((s) => !s.demo && s.id !== opts.excludeSessionId)
  const ids = new Set(sessions.map((s) => s.id))
  // Bug-hunt events use a synthetic session id ("challenge:<lesson>:<id>") and always count.
  const events = allEvents.filter(
    (e) =>
      e.sessionId !== opts.excludeSessionId &&
      (ids.has(e.sessionId) || e.sessionId.startsWith('challenge:')),
  )

  let points = 0
  const days = new Set<string>()
  const weekDays = new Set<string>()
  const ws = weekStart(now)
  const colors: string[] = []
  const fixedChallenges = new Set<string>()
  const reflectionsBySession = new Map<string, Set<string>>()

  for (const e of events) {
    points += POINTS[e.type] ?? 0
    const k = dayKey(e.clientTs)
    days.add(k)
    if (e.clientTs >= ws) weekDays.add(k)
    if (
      e.type === 'observation_recorded' &&
      typeof e.payload.label === 'string' &&
      !colors.includes(e.payload.label)
    )
      colors.push(e.payload.label)
    if (e.type === 'challenge_fixed' && typeof e.payload.challengeId === 'string')
      fixedChallenges.add(`${e.payload.lessonId}:${e.payload.challengeId}`)
    if (e.type === 'reflection_answered' && typeof e.payload.reflectionId === 'string') {
      const set = reflectionsBySession.get(e.sessionId) ?? new Set<string>()
      set.add(e.payload.reflectionId)
      reflectionsBySession.set(e.sessionId, set)
    }
  }

  const counts: Record<SkillId, number> = {
    safety: 0,
    predictor: 0,
    observer: 0,
    fixer: fixedChallenges.size,
    independent: 0,
    explainer: 0,
  }
  const completedLessons = new Set<string>()
  for (const s of sessions) {
    if (s.status !== 'completed') continue
    completedLessons.add(s.lessonId)
    for (const star of s.score?.stars ?? []) counts[STAR_SKILL[star]]++
    const wanted = opts.getLesson?.(s.lessonId)?.reflections.length ?? 1
    if (wanted > 0 && (reflectionsBySession.get(s.id)?.size ?? 0) >= wanted) counts.explainer++
  }

  const skills = Object.fromEntries(
    SKILLS.map((id) => [
      id,
      { count: counts[id], tier: tierFor(counts[id]), next: nextFor(counts[id]) },
    ]),
  ) as Record<SkillId, SkillProgress>

  return {
    points,
    level: levelFor(points),
    skills,
    days: { thisWeek: weekDays.size, total: days.size },
    colors,
    completedLessons,
    fixedChallenges,
  }
}

export interface ProgressGain {
  points: number
  tiers: { skill: SkillId; tier: Tier }[]
  colors: string[]
  levelUp: LevelId | null
}

/** What changed between two snapshots (for celebrations). */
export function diffProgress(before: ChallengeProgress, after: ChallengeProgress): ProgressGain {
  const tiers: ProgressGain['tiers'] = []
  for (const skill of SKILLS) {
    const a = before.skills[skill].tier
    const b = after.skills[skill].tier
    if (b && (!a || TIERS.indexOf(b) > TIERS.indexOf(a))) tiers.push({ skill, tier: b })
  }
  return {
    points: Math.max(0, after.points - before.points),
    tiers,
    colors: after.colors.filter((c) => !before.colors.includes(c)),
    levelUp: after.level.id !== before.level.id ? after.level.id : null,
  }
}
