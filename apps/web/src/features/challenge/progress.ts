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

export type SkillId =
  | 'safety'
  | 'predictor'
  | 'observer'
  | 'fixer'
  | 'independent'
  | 'explainer'
  | 'steward'
  | 'curious'
export type Tier = 'bronze' | 'silver' | 'gold'

export const SKILLS: readonly SkillId[] = [
  'safety',
  'predictor',
  'observer',
  'fixer',
  'independent',
  'explainer',
  'steward',
]
/** Sandbox medals (P8-75): shown only while the sandbox is on. */
export const SANDBOX_SKILLS: readonly SkillId[] = ['curious']
/** The medals to show: the sandbox's join when its flag is on. */
export const skillsShown = (sandbox: boolean): readonly SkillId[] =>
  sandbox ? [...SKILLS, ...SANDBOX_SKILLS] : SKILLS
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
  minigame_played: 10,
  kit_challenge_solved: 20,
  // Sandbox (P8-75): exploring and recognising, never right or wrong answers.
  sandbox_explored: 2,
  sandbox_found: 15,
}

/** Mastery levels: names follow the sun rising. Thresholds in LAB-ot points. */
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
  /**
   * Only this group's progress (several groups can share a phone). Sessions match on
   * the group name (and class, when both are known); bug hunts and mini-games carry the
   * group name in their payload.
   */
  group?: { name: string; classId?: string | null }
}

/**
 * The key that makes an event worth points only once. Repeating an action (tapping the
 * same prediction, reading the same cup again, replaying a solved bug hunt) never adds
 * points, so points measure good process, not clicking.
 */
export function pointsKey(e: LabEvent): string | null {
  const p = e.payload
  switch (e.type) {
    case 'safety_ack':
      return `${e.sessionId}|ack|${String(p.noteId)}`
    case 'prediction_made':
      return `${e.sessionId}|pred|${String(p.predictionId)}`
    case 'observation_recorded':
      return `${e.sessionId}|obs|${String(p.region)}`
    case 'self_correction':
      return `${e.sessionId}|fix|${String(p.stepId ?? e.stepId)}`
    case 'reflection_answered':
      return `${e.sessionId}|refl|${String(p.reflectionId)}`
    case 'step_completed':
      return `${e.sessionId}|step|${String(p.stepId ?? e.stepId)}`
    case 'session_completed':
      return `${e.sessionId}|done`
    case 'challenge_fixed':
      // A bug hunt counts once ever, however often it is replayed.
      return `bug|${String(p.lessonId)}:${String(p.challengeId)}`
    case 'minigame_played':
      // Mini-challenges count once per game per day.
      return `game|${String(p.game)}|${dayKey(e.clientTs)}`
    case 'kit_challenge_solved':
      // The weekly kit counts once per week, however often it is retried.
      return `kit|${String(p.week)}`
    case 'sandbox_explored':
      // Each material once ever, however many sandboxes it is used in.
      return `sandbox|explored|${String(p.materialId)}`
    case 'sandbox_found':
      // Each experiment recognised once ever.
      return `sandbox|found|${String(p.experimentId)}`
    default:
      return null
  }
}

const sameName = (a?: string | null, b?: string | null) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** Does a session belong to the group? */
export function sessionInGroup(s: SessionRecord, group?: ProgressOptions['group']): boolean {
  if (!group) return true
  if (!sameName(s.groupName, group.name)) return false
  return !group.classId || !s.classId || s.classId === group.classId
}

/** Does a session-less event (bug hunt, mini-game) belong to the group? */
function looseEventInGroup(e: LabEvent, group?: ProgressOptions['group']): boolean {
  if (!group) return true
  const g = e.payload.group
  // Events from before groups were recorded count for everyone on this device.
  return typeof g !== 'string' || sameName(g, group.name)
}

export const isLooseEvent = (e: LabEvent) =>
  e.sessionId.startsWith('challenge:') ||
  e.sessionId.startsWith('game:') ||
  e.sessionId.startsWith('kit:')

export function computeProgress(
  allSessions: readonly SessionRecord[],
  allEvents: readonly LabEvent[],
  opts: ProgressOptions = {},
): ChallengeProgress {
  const now = opts.now ?? Date.now()
  const sessions = allSessions.filter(
    (s) => !s.demo && s.id !== opts.excludeSessionId && sessionInGroup(s, opts.group),
  )
  const ids = new Set(sessions.map((s) => s.id))
  // Bug hunts and mini-games use synthetic session ids ("challenge:…", "game:…").
  const events = allEvents.filter(
    (e) =>
      e.sessionId !== opts.excludeSessionId &&
      (ids.has(e.sessionId) || (isLooseEvent(e) && looseEventInGroup(e, opts.group))),
  )

  let points = 0
  const counted = new Set<string>()
  const days = new Set<string>()
  const weekDays = new Set<string>()
  const ws = weekStart(now)
  const colors: string[] = []
  const fixedChallenges = new Set<string>()
  const reflectionsBySession = new Map<string, Set<string>>()
  // Safety Steward: a Never Mix round with no mistakes (once a day) and a weekly kit
  // whose hazard was spotted (once a week).
  const stewardMoments = new Set<string>()
  // Curious scientist: different experiments the sandbox guide recognised.
  const sandboxFound = new Set<string>()

  for (const e of [...events].sort((a, b) => a.clientTs - b.clientTs)) {
    const key = pointsKey(e)
    if (key && !counted.has(key)) {
      counted.add(key)
      points += POINTS[e.type] ?? 0
    }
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
    if (
      e.type === 'minigame_played' &&
      e.payload.game === 'never-mix' &&
      typeof e.payload.total === 'number' &&
      e.payload.total > 0 &&
      e.payload.correct === e.payload.total
    )
      stewardMoments.add(`mix|${k}`)
    if (e.type === 'sandbox_found' && typeof e.payload.experimentId === 'string')
      sandboxFound.add(e.payload.experimentId)
    if (e.type === 'kit_challenge_solved' && e.payload.hazardSpotted === true)
      stewardMoments.add(`kit|${String(e.payload.week)}`)
    if (e.type === 'reflection_answered' && typeof e.payload.reflectionId === 'string') {
      const set = reflectionsBySession.get(e.sessionId) ?? new Set<string>()
      set.add(e.payload.reflectionId)
      reflectionsBySession.set(e.sessionId, set)
    }
  }

  // Medals count different lessons, not repeats of the same lesson.
  const lessonsBySkill: Record<SkillId, Set<string>> = {
    safety: new Set(),
    predictor: new Set(),
    observer: new Set(),
    fixer: new Set(),
    independent: new Set(),
    explainer: new Set(),
    steward: new Set(),
    curious: new Set(),
  }
  const completedLessons = new Set<string>()
  for (const s of sessions) {
    if (s.status !== 'completed') continue
    completedLessons.add(s.lessonId)
    for (const star of s.score?.stars ?? []) lessonsBySkill[STAR_SKILL[star]].add(s.lessonId)
    const wanted = opts.getLesson?.(s.lessonId)?.reflections.length ?? 1
    if (wanted > 0 && (reflectionsBySession.get(s.id)?.size ?? 0) >= wanted)
      lessonsBySkill.explainer.add(s.lessonId)
  }
  const counts: Record<SkillId, number> = {
    safety: lessonsBySkill.safety.size,
    predictor: lessonsBySkill.predictor.size,
    observer: lessonsBySkill.observer.size,
    // The Fixer counts lessons fixed on their own plus different bug hunts solved.
    fixer: lessonsBySkill.fixer.size + fixedChallenges.size,
    independent: lessonsBySkill.independent.size,
    explainer: lessonsBySkill.explainer.size,
    steward: stewardMoments.size,
    curious: sandboxFound.size,
  }

  const skills = Object.fromEntries(
    [...SKILLS, ...SANDBOX_SKILLS].map((id) => [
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
