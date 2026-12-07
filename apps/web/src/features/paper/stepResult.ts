/**
 * Paper Mode inside a lesson step (P7-21): how the group does a supported setup step
 * (drawn on paper, or on the on-screen bench) and the last setup check of its drawing.
 * Saved in the session's progress per step id, so leaving, coming back or retrying never
 * restarts anything, and a result can only count for the step it was checked for.
 */
import type { Lesson, Step } from '@/content/types'
import type { PlayerProgress } from '@/features/lesson/session'
import { paperStageForStep } from './lessons'

export type PaperUse = 'paper' | 'bench'

export interface PaperStepState {
  /** How the group does this step's setup. */
  use: PaperUse
  /** The setup the last check was for: always the step's own stage. */
  stage?: string
  /** Whether that check passed. */
  passed?: boolean
}

/** Drawing on paper is the guided way at a supported step until the group picks the bench. */
export const paperUse = (p: Pick<PlayerProgress, 'paper'>, stepId: string): PaperUse =>
  p.paper?.[stepId]?.use ?? 'paper'

/** True only when this step's own setup passed: a filtering result never counts for evaporating. */
export function paperPassed(
  p: Pick<PlayerProgress, 'paper'>,
  lessonId: string,
  stepId: string,
): boolean {
  const st = p.paper?.[stepId]
  const stage = paperStageForStep(lessonId, stepId)
  return !!stage && st?.stage === stage && st.passed === true
}

export function withPaperUse(p: PlayerProgress, stepId: string, use: PaperUse): PlayerProgress {
  const was = p.paper?.[stepId]
  return { ...p, paper: { ...p.paper, [stepId]: { ...was, use } } }
}

/**
 * Save a setup check for the current step. Refused (null) when `stage` is not the step's
 * own setup. A passed check does what the bench does when the step's pours are done:
 * it ticks the step's self-reports. Safety acknowledgements, order and other checks stay
 * for "Check my step". A failed check after a passed one takes back what that pass ticked
 * (P7-24), so a drawing that is now wrong never leaves the step looking done; ticks from
 * the on-screen bench stay.
 */
export function withPaperCheck(
  p: PlayerProgress,
  lesson: Pick<Lesson, 'id'>,
  step: Pick<Step, 'id' | 'checks'>,
  stage: string,
  passed: boolean,
): PlayerProgress | null {
  if (paperStageForStep(lesson.id, step.id) !== stage) return null
  const next: PlayerProgress = {
    ...p,
    paper: { ...p.paper, [step.id]: { use: 'paper', stage, passed } },
  }
  const reports = step.checks.flatMap((c) => (c.type === 'self_report' ? [c.id] : []))
  if (passed) return { ...next, selfReports: [...new Set([...p.selfReports, ...reports])] }
  if (!paperPassed(p, lesson.id, step.id)) return next
  return { ...next, selfReports: p.selfReports.filter((id) => !reports.includes(id)) }
}
