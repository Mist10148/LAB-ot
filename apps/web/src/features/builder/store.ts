/**
 * Loads custom lessons (P7-16) into the content registry. Kept apart from the builder's
 * schema validator so app start-up does not download it: lessons are validated when they
 * are saved, and only a cheap shape check runs here.
 */
import { registerCustomLessons } from '@/content'
import type { Lesson } from '@/content/types'
import { db } from '@/lib/db'

const looksLikeLesson = (l: unknown): l is Lesson =>
  !!l &&
  typeof l === 'object' &&
  typeof (l as Lesson).id === 'string' &&
  (l as Lesson).id.startsWith('custom-') &&
  Array.isArray((l as Lesson).stages) &&
  !!(l as Lesson).title?.en

export async function loadCustomLessons(): Promise<Lesson[]> {
  const rows = await db.lessons.orderBy('updatedAt').toArray()
  const valid = rows.map((r) => r.lesson).filter(looksLikeLesson)
  registerCustomLessons(valid)
  return valid
}
