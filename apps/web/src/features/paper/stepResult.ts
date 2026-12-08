/**
 * Paper Mode inside a lesson step (P7-21, P7-25): how the group does a supported setup
 * step (drawn on paper, or on the on-screen bench) and the setup its last check was for.
 * Saved in the session's progress per step id, so leaving, refreshing or retrying never
 * restarts anything, and a result can only count for the step it was checked for.
 *
 * The saved pass/fail is never trusted on its own: whether the step's drawing passes is
 * worked out again from the saved setup with the current rules, so a stale, edited or
 * hand-changed result cannot open the step.
 */
import type { Lesson, Step } from '@/content/types'
import type { PlayerProgress } from '@/features/lesson/session'
import {
  stepSpec,
  validateSetup,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import { paperStageForStep } from './lessons'
import { checkSetup } from './setupCheck'

export type PaperUse = 'paper' | 'bench'

export interface PaperStepState {
  /** How the group does this step's setup. */
  use: PaperUse
  /** The setup the last check was for: always the step's own stage. */
  stage?: string
  /** Whether that check passed when it ran (for display; never trusted for progress). */
  passed?: boolean
  /**
   * The checked setup (P7-25), with labels replaced by the item type so no typed text is
   * kept. Paused player state stays on the device (it is not synced). Absent in sessions
   * saved before P7-25, which then check again.
   */
  setup?: PaperSetup
}

/** Drawing on paper is the guided way at a supported step until the group picks the bench. */
export const paperUse = (p: Pick<PlayerProgress, 'paper'>, stepId: string): PaperUse =>
  p.paper?.[stepId]?.use ?? 'paper'

/**
 * True only when this step's saved setup passes the step's rules now: the stage matches the
 * step, the setup is valid for the step, nothing is unreviewed and every required rule
 * passes. A filtering result never counts for evaporating.
 */
export function paperPassed(
  p: Pick<PlayerProgress, 'paper'>,
  lessonId: string,
  stepId: string,
): boolean {
  const st = p.paper?.[stepId]
  const stage = paperStageForStep(lessonId, stepId)
  const spec = stepSpec(lessonId, stepId)
  if (!stage || !spec || !st || st.stage !== stage || !st.setup) return false
  const valid = validateSetup(st.setup, spec)
  return valid.ok && checkSetup(lessonId, stepId, valid.setup).passed
}

export function withPaperUse(p: PlayerProgress, stepId: string, use: PaperUse): PlayerProgress {
  const was = p.paper?.[stepId]
  return { ...p, paper: { ...p.paper, [stepId]: { ...was, use } } }
}

/** The setup as saved: the same items and relations, with each label set to its type. */
const withoutLabels = (s: PaperSetup): PaperSetup => ({
  ...s,
  apparatus: s.apparatus.map((a) => ({ ...a, label: a.type })),
})

/**
 * Save the setup the students just checked for the current step, with its result worked
 * out here (never taken from the caller). Refused (null) at a step without a drawable
 * setup. The step's own checks then use it: see `usePlayer`.
 */
export function withPaperCheck(
  p: PlayerProgress,
  lesson: Pick<Lesson, 'id'>,
  step: Pick<Step, 'id'>,
  setup: PaperSetup,
): PlayerProgress | null {
  const stage = paperStageForStep(lesson.id, step.id)
  if (!stage) return null
  const saved = withoutLabels(setup)
  const passed = checkSetup(lesson.id, step.id, saved).passed
  return {
    ...p,
    paper: { ...p.paper, [step.id]: { use: 'paper', stage, passed, setup: saved } },
  }
}

/**
 * Forget the step's last setup check: the students edited the setup, started a new one or
 * scanned a new page, so the old result no longer describes their drawing.
 */
export function withoutPaperCheck(p: PlayerProgress, stepId: string): PlayerProgress {
  const was = p.paper?.[stepId]
  if (!was || (was.stage === undefined && was.setup === undefined && was.passed === undefined))
    return p
  return { ...p, paper: { ...p.paper, [stepId]: { use: was.use } } }
}

/** The step's self-report check ids: on the paper path the setup check answers them. */
export const selfReportIds = (step: Pick<Step, 'checks'>): string[] =>
  step.checks.flatMap((c) => (c.type === 'self_report' ? [c.id] : []))
