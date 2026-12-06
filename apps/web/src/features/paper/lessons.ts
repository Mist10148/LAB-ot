import type { Lesson, Mode } from '@/content/types'
import { flags } from '@/lib/flags'

/**
 * Lessons that explicitly support Paper Mode (a chemistry setup the app can check). Kept
 * apart from sheet.ts so pages can check it without loading the marker detector. Paper
 * Mode is never offered for a lesson that is not listed here.
 */
export const PAPER_LESSON_IDS: readonly string[] = ['separating-mixtures']

export const PAPER_SHEET_PARAM = 'lab-setup'

/**
 * Whether Paper Mode is offered for a lesson (P5-14). Paper Mode is an optional pathway
 * inside Virtual mode, not a separate materials mode, so it needs all of:
 * - the Paper Mode feature flag (`VITE_FEATURE_PAPER_MODE`, off by default);
 * - explicit Paper Mode support for the lesson (`PAPER_LESSON_IDS`);
 * - a Virtual mode in the lesson;
 * - the teacher's assignment, if any, allowing Virtual.
 * AI recognition is a further, optional step with its own server switch: without it, the
 * scan, hand entry, setup check and checklist still work.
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

/** Paper Mode inside an open Virtual session: same session, same progress. */
export const paperPath = (sessionId: string) => `/play/${sessionId}/paper`

/** Where links to the old lesson-level page (`/lessons/:id/paper`) now go. */
export const legacyPaperRedirect = (lessonId: string) => `/lessons/${lessonId}?paper=1`
