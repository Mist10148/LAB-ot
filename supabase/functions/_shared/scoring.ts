/**
 * Process-based rubric scoring and stars. Spec: docs/ASSESSMENT.md §4 and §7
 *
 * Shared, dependency-free module: the web app re-exports it
 * (apps/web/src/features/assessment/scoring.ts) and the score-session Edge Function
 * runs the same code on the server (P6-08). Keep it free of imports.
 */

/** The parts of a lesson that scoring reads (a structural subset of the app's Lesson). */
export interface ScoringLesson {
  stages: {
    stage: string
    steps: {
      id: string
      checks: { type: string; safetyNote?: string }[]
      safetyNotes?: string[]
      observe?: string[]
    }[]
  }[]
  predictions: { id: string }[]
  reflections: { id: string; type: string }[]
  safety: { notes: Record<string, { teacherOnly?: boolean } | undefined> }
}

/** A process event as scoring needs it (the app's LabEvent fits). */
export interface ScoringEvent {
  type: string
  stepId?: string | null
  payload: Record<string, unknown>
  /** Device time, ms since epoch. */
  clientTs: number
}

export type Criterion =
  'safety' | 'procedure' | 'prediction' | 'observation' | 'independence' | 'explanation'

export const CRITERIA: { id: Criterion; max: number }[] = [
  { id: 'safety', max: 25 },
  { id: 'procedure', max: 25 },
  { id: 'prediction', max: 15 },
  { id: 'observation', max: 15 },
  { id: 'independence', max: 10 },
  { id: 'explanation', max: 10 },
]

export type Star = 'safety' | 'scientist' | 'sharp_eye' | 'fixer' | 'independent'

export type Level =
  'outstanding' | 'very_satisfactory' | 'satisfactory' | 'fairly_satisfactory' | 'did_not_meet'

export interface ScoreResult {
  criteria: Record<Criterion, number>
  total: number
  level: Level
  stars: Star[]
  stats: {
    safetyRequired: number
    safetyAcked: number
    violations: number
    predictionsOffered: number
    predictionsMade: number
    predictionsCorrect: number
    observationsExpected: number
    observationsRecorded: number
    hintsL1: number
    hintsL2: number
    selfCorrections: number
    completed: boolean
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const round1 = (v: number) => Math.round(v * 10) / 10

export function levelFor(total: number): Level {
  if (total >= 90) return 'outstanding'
  if (total >= 85) return 'very_satisfactory'
  if (total >= 80) return 'satisfactory'
  if (total >= 75) return 'fairly_satisfactory'
  return 'did_not_meet'
}

/** Attempt-based value for one step: 1st try 1.0, 2nd 0.8, 3rd 0.6, later 0.5, never 0. */
export function attemptValue(attemptsUntilCorrect: number | null): number {
  if (attemptsUntilCorrect === null) return 0
  if (attemptsUntilCorrect <= 1) return 1
  if (attemptsUntilCorrect === 2) return 0.8
  if (attemptsUntilCorrect === 3) return 0.6
  return 0.5
}

export function scoreSession(lesson: ScoringLesson, events: readonly ScoringEvent[]): ScoreResult {
  const steps = lesson.stages.flatMap((s) => s.steps)
  const observeStage = new Set(
    lesson.stages.filter((s) => s.stage === 'observe').flatMap((s) => s.steps.map((x) => x.id)),
  )
  const of = (type: string) => events.filter((e) => e.type === type)

  // A. Safety. Only notes the group is actually asked to acknowledge (an `ack` check)
  // count: a note shown as information only must not silently cost points.
  const gated = new Set(
    steps
      .flatMap((s) => s.checks)
      .flatMap((c) => (c.type === 'ack' && c.safetyNote ? [c.safetyNote] : [])),
  )
  const requiredNotes = new Set(
    steps
      .flatMap((s) => s.safetyNotes ?? [])
      .filter((n) => gated.has(n) && !lesson.safety.notes[n]?.teacherOnly),
  )
  const acked = new Set(of('safety_ack').map((e) => String(e.payload.noteId)))
  const safetyAcked = [...requiredNotes].filter((n) => acked.has(n)).length
  const violations = of('safety_violation').length
  const safety = requiredNotes.size
    ? clamp(25 * (safetyAcked / requiredNotes.size) - 10 * violations, 0, 25)
    : clamp(25 - 10 * violations, 0, 25)

  // B. Procedure
  const checkedSteps = steps.filter((s) => s.checks.length > 0)
  const values = checkedSteps.map((s) => {
    // "I can't see clearly" is the camera's problem, not the group's: it never costs an attempt.
    const attempts = events.filter(
      (e) => e.type === 'check_attempt' && e.stepId === s.id && e.payload.result !== 'uncertain',
    )
    const idx = attempts.findIndex((e) => e.payload.result === 'correct')
    return attemptValue(idx === -1 ? null : idx + 1)
  })
  const procedure = values.length ? (25 * values.reduce((a, b) => a + b, 0)) / values.length : 25

  // C. Prediction
  const offered = lesson.predictions.length
  // Changes made after the prediction's step was completed (i.e. after seeing results) don't count.
  const stepDoneAt = new Map<string, number>()
  for (const e of of('step_completed'))
    if (e.stepId && !stepDoneAt.has(e.stepId)) stepDoneAt.set(e.stepId, e.clientTs)
  const made = new Map<string, boolean>()
  for (const e of of('prediction_made')) {
    const doneAt = e.stepId ? stepDoneAt.get(e.stepId) : undefined
    if (doneAt !== undefined && e.clientTs > doneAt) continue
    made.set(String(e.payload.predictionId), Boolean(e.payload.correct))
  }
  const correct = [...made.values()].filter(Boolean).length
  const prediction = offered ? (10 * made.size) / offered + (5 * correct) / offered : 15

  // D. Observation
  const expectedRegions = new Set(steps.flatMap((s) => s.observe ?? []))
  const observeSteps = steps.filter((s) => observeStage.has(s.id) && !s.observe?.length)
  const recordedRegions = new Set(of('observation_recorded').map((e) => String(e.payload.region)))
  const completedSteps = new Set(of('step_completed').map((e) => e.stepId))
  const expected = expectedRegions.size + observeSteps.length
  const recorded =
    [...expectedRegions].filter((r) => recordedRegions.has(r)).length +
    observeSteps.filter((s) => completedSteps.has(s.id)).length
  const observation = expected ? (15 * recorded) / expected : 15

  // E. Self-correction & independence
  const hints = of('hint_used')
  const hintsL1 = hints.filter((e) => e.payload.level === 1).length
  const hintsL2 = hints.filter((e) => e.payload.level === 2).length
  const selfCorrections = of('self_correction').length
  const independence = clamp(10 - hintsL2 - 0.5 * hintsL1 + selfCorrections, 0, 10)

  // F. Explanation
  const answers = new Map<string, ScoringEvent>()
  for (const e of of('reflection_answered')) answers.set(String(e.payload.reflectionId), e)
  const reflPoints = lesson.reflections.map((r) => {
    const a = answers.get(r.id)
    if (!a) return 0
    if (r.type === 'short') return String(a.payload.answer ?? '').trim().length > 0 ? 1 : 0
    return a.payload.correct ? 1 : 0
  })
  const explanation = lesson.reflections.length
    ? (10 * reflPoints.reduce<number>((x, y) => x + y, 0)) / lesson.reflections.length
    : 10

  const criteria: Record<Criterion, number> = {
    safety: round1(safety),
    procedure: round1(procedure),
    prediction: round1(prediction),
    observation: round1(observation),
    independence: round1(independence),
    explanation: round1(explanation),
  }
  const total = round1(Object.values(criteria).reduce((a, b) => a + b, 0))
  const completed = of('session_completed').length > 0

  const stars: Star[] = []
  if (requiredNotes.size > 0 && safetyAcked === requiredNotes.size && violations === 0)
    stars.push('safety')
  if (offered > 0 && made.size === offered) stars.push('scientist')
  if (expected > 0 && recorded === expected) stars.push('sharp_eye')
  if (selfCorrections > 0) stars.push('fixer')
  if (completed && hintsL2 === 0) stars.push('independent')

  return {
    criteria,
    total,
    level: levelFor(total),
    stars,
    stats: {
      safetyRequired: requiredNotes.size,
      safetyAcked,
      violations,
      predictionsOffered: offered,
      predictionsMade: made.size,
      predictionsCorrect: correct,
      observationsExpected: expected,
      observationsRecorded: recorded,
      hintsL1,
      hintsL2,
      selfCorrections,
      completed,
    },
  }
}
