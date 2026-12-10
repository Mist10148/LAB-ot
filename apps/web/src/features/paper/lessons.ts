import type { Lesson, Mode, Step } from '@/content/types'
import { flags } from '@/lib/flags'
import { PAPER_SETUPS } from '../../../../../supabase/functions/_shared/paper-setups.ts'

/**
 * Lessons that explicitly support Paper Mode (a chemistry setup the app can check). Kept
 * apart from sheet.ts so pages can check it without loading the marker detector. Paper
 * Mode is never offered for a lesson that is not listed here. The list is the lessons with
 * a setup model (`PAPER_SETUPS`), so a lesson cannot be offered without rules to check it.
 */
export const PAPER_LESSON_IDS: readonly string[] = Object.keys(PAPER_SETUPS)

export const PAPER_SHEET_PARAM = 'lab-setup'

/**
 * Whether Paper Mode is offered for a lesson (P5-14). Paper Mode is an optional pathway
 * inside Virtual mode, not a separate materials mode, so it needs all of:
 * - the Paper Mode feature flag (`VITE_FEATURE_PAPER_MODE`, on by default since P8-331);
 * - explicit Paper Mode support for the lesson (`PAPER_LESSON_IDS`);
 * - a Virtual mode in the lesson;
 * - the teacher's assignment, if any, allowing Virtual.
 * AI recognition is a further, optional step with its own server switch: without it, the
 * scan, hand entry and setup check still work.
 */
export function paperEligible(
  lesson: Pick<Lesson, 'id' | 'modes'> | undefined,
  opts: { allowed?: readonly Mode[] | null; enabled?: boolean } = {},
): boolean {
  const enabled = opts.enabled ?? flags.paperMode
  if (!enabled || !lesson || !PAPER_LESSON_IDS.includes(lesson.id)) return false
  if (!lesson.modes.includes('virtual')) return false
  return !opts.allowed || opts.allowed.includes('virtual')
}

/**
 * The setup a lesson step asks the group to draw (P7-21), from the lesson's setup model:
 * for separating-mixtures, `do-filter` is the filter setup and `do-evaporate` the
 * evaporating dish. Null for every other step and lesson.
 */
export function paperStageForStep(lessonId: string, stepId: string | undefined): string | null {
  if (!stepId || !PAPER_LESSON_IDS.includes(lessonId)) return null
  return PAPER_SETUPS[lessonId]?.stages.find((s) => s.step === stepId)?.id ?? null
}

/**
 * The setup to draw at this step of an open session, or null when the step runs as usual
 * (P7-21). Paper Mode is offered only at a supported setup step of a Virtual session, and
 * only when `paperEligible` allows it for the lesson.
 */
export function paperStageAt(
  lesson: Pick<Lesson, 'id' | 'modes'> | undefined,
  step: Pick<Step, 'id'> | undefined,
  opts: { mode: Mode | undefined; allowed?: readonly Mode[] | null; enabled?: boolean },
): string | null {
  if (opts.mode !== 'virtual' || !lesson || !paperEligible(lesson, opts)) return null
  return paperStageForStep(lesson.id, step?.id)
}

/** Where links to the old lesson-level page (`/lessons/:id/paper`) now go. */
export const legacyPaperRedirect = (lessonId: string) => `/lessons/${lessonId}?paper=1`
