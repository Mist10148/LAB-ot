/**
 * Safety when no teacher is present (solo mode, PRIVACY-AND-SAFETY §1). Pure.
 * - An S2 lesson (needs adult or teacher supervision) asks a student alone, once per
 *   lesson: "Is an adult with you?". Yes shows the lesson with the adult steps marked;
 *   No suggests fully safe (S1) lessons instead.
 * - With a class joined, the class's own rules (Teacher supervision) apply instead.
 * - S3 never exists in LAB-ot: the validator rejects it and nothing ever shows it.
 */
import type { CatalogEntry, Lesson, SafetyLevel } from '@/content/types'
import { lessonToEntry } from '@/features/finder/lessonEntries'

export type AdultAnswer = 'yes' | 'no'

export const lessonSafety = (lesson: Lesson, catalog: readonly CatalogEntry[]): SafetyLevel =>
  lessonToEntry(lesson, catalog).safety

/** Whether to ask "Is an adult with you?" before this lesson starts. */
export function needsAdultCheck(safety: SafetyLevel, inClass: boolean): boolean {
  return safety === 'S2' && !inClass
}

/** Fully safe lessons to suggest instead: S1 lessons with a guided lesson, same subject first. */
export function safeAlternatives(
  lesson: Lesson,
  catalog: readonly CatalogEntry[],
  limit = 3,
): CatalogEntry[] {
  return catalog
    .filter((e) => e.hasLesson && e.safety === 'S1' && e.id !== lesson.id)
    .sort((a, b) => Number(b.subject === lesson.subject) - Number(a.subject === lesson.subject))
    .slice(0, limit)
}

const KEY = 'sinag-adult-check'

/** The answer this device gave for a lesson, kept so the question is asked once. */
export function savedAdultAnswer(
  lessonId: string,
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined'
    ? null
    : localStorage,
): AdultAnswer | null {
  try {
    const all = JSON.parse(storage?.getItem(KEY) ?? '{}') as Record<string, AdultAnswer>
    return all[lessonId] === 'yes' || all[lessonId] === 'no' ? all[lessonId] : null
  } catch {
    return null
  }
}

export function saveAdultAnswer(
  lessonId: string,
  answer: AdultAnswer,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined'
    ? null
    : localStorage,
): void {
  try {
    const all = JSON.parse(storage?.getItem(KEY) ?? '{}') as Record<string, AdultAnswer>
    storage?.setItem(KEY, JSON.stringify({ ...all, [lessonId]: answer }))
  } catch {
    /* private mode: ask again next time */
  }
}
