/**
 * Showing a checked drawing on the Virtual bench (P7-29).
 *
 * Once a step's drawing passes its setup check, the group can watch the same step happen
 * on the on-screen bench: the lesson's own pours, in the lesson's own order, through the
 * reaction engine. Nothing here decides chemistry, and nothing is planned for a drawing
 * that has not passed this step's check now (`paperPassed` re-checks the saved setup), so
 * an unchecked, failed, stale or other-step drawing never starts the action.
 *
 * The bench keeps its own layout, so positions the students drew are not copied onto it:
 * the drawing decides only that the step may be shown, and the bench shows the lesson's
 * set-up (the screen says so).
 */
import type { Lesson } from '@/content/types'
import type { PlayerProgress } from '@/features/lesson/session'
import { paperStageForStep } from './lessons'
import { paperPassed } from './stepResult'

/** One pour or action of the step on the bench, with the vessel it goes into. */
export interface ReplayAction {
  source: string
  vessel: string
}

export interface BenchPlan {
  stepId: string
  actions: ReplayAction[]
}

/**
 * The lesson's own virtual actions for a supported setup step, in the order the lesson
 * lists them, or null unless this step's saved drawing passes its check now.
 */
export function benchPlan(
  lesson: Pick<Lesson, 'id' | 'virtual'>,
  stepId: string,
  progress: Pick<PlayerProgress, 'paper'>,
): BenchPlan | null {
  if (!lesson.virtual || !paperStageForStep(lesson.id, stepId)) return null
  if (!paperPassed(progress, lesson.id, stepId)) return null
  const actions: ReplayAction[] = []
  for (const [source, def] of Object.entries(lesson.virtual.sources)) {
    if (!def.steps?.includes(stepId)) continue
    const vessel = def.into?.[0]
    if (vessel) actions.push({ source, vessel })
  }
  return actions.length ? { stepId, actions } : null
}
