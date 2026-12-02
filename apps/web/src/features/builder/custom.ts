/**
 * Lesson builder v0 (P7-16): duplicate a lesson, edit its text and AI options, and
 * import/export it as JSON. Custom lessons live only on this device (Dexie `lessons`)
 * and are validated against lessons/schema/lesson.schema.json before they are saved.
 */
import { isBundledLesson, registerCustomLessons } from '@/content'
import type { Lesson, Locale, LStr } from '@/content/types'
import validate from '@/content/validateLesson.gen.js'
import { db } from '@/lib/db'

export const CUSTOM_PREFIX = 'custom-'
export const MAX_IMPORT_BYTES = 512 * 1024

export type CheckResult = { ok: true; lesson: Lesson } | { ok: false; errors: string[] }

/** Schema validation plus the builder's own rules. */
export function checkLesson(data: unknown): CheckResult {
  if (!validate(data)) {
    const errors = (validate.errors ?? [])
      .slice(0, 8)
      .map((e) => `${e.instancePath || '/'} ${e.message ?? 'is invalid'}`)
    return { ok: false, errors: errors.length ? errors : ['invalid lesson'] }
  }
  const lesson = data as Lesson
  const errors: string[] = []
  const ids = new Set<string>()
  for (const st of lesson.stages)
    for (const step of st.steps) {
      if (ids.has(step.id)) errors.push(`duplicate step id "${step.id}"`)
      ids.add(step.id)
    }
  if (!ids.size) errors.push('lesson has no steps')
  return errors.length ? { ok: false, errors } : { ok: true, lesson }
}

/** A free id for a custom lesson based on `base` (never a bundled id). */
export function customId(base: string, taken: ReadonlySet<string>): string {
  const stem = (base.startsWith(CUSTOM_PREFIX) ? base : `${CUSTOM_PREFIX}${base}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+$/, '')
  if (!taken.has(stem) && !isBundledLesson(stem)) return stem
  for (let n = 2; ; n++) if (!taken.has(`${stem}-${n}`)) return `${stem}-${n}`
}

const withSuffix = (s: LStr, suffix: string): LStr =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v ? `${v}${suffix}` : v])) as LStr

/** Deep copy of a lesson as a new custom lesson (version 1, " (copy)" in its title). */
export function duplicateLesson(base: Lesson, taken: ReadonlySet<string>): Lesson {
  const copy = structuredClone(base)
  copy.id = customId(base.id, taken)
  copy.version = 1
  copy.title = withSuffix(base.title, ' (copy)')
  return copy
}

/** Pretty JSON for export (the same format as lessons/<id>/lesson.json). */
export const exportJson = (lesson: Lesson) => `${JSON.stringify(lesson, null, 2)}\n`

/**
 * Parse an imported file. Bundled ids are renamed to a custom id so an import can never
 * replace a built-in lesson.
 */
export function parseImport(text: string, taken: ReadonlySet<string>): CheckResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, errors: ['file is too large'] }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['not a JSON file'] }
  }
  const r = checkLesson(data)
  if (!r.ok) return r
  if (isBundledLesson(r.lesson.id) || !r.lesson.id.startsWith(CUSTOM_PREFIX))
    r.lesson.id = customId(r.lesson.id, taken)
  return r
}

/** Set one language of a localized string (empty clears it, English is kept). */
export function setText(s: LStr, locale: Locale, value: string): LStr {
  const next = { ...s }
  if (value.trim() || locale === 'en') next[locale] = value
  else delete next[locale]
  return next
}

// ---- storage

export async function loadCustomLessons(): Promise<Lesson[]> {
  const rows = await db.lessons.orderBy('updatedAt').toArray()
  const valid = rows.map((r) => r.lesson).filter((l) => checkLesson(l).ok)
  registerCustomLessons(valid)
  return valid
}

export async function saveCustomLesson(lesson: Lesson, baseId: string | null): Promise<void> {
  const r = checkLesson(lesson)
  if (!r.ok) throw new Error(r.errors.join('; '))
  if (isBundledLesson(lesson.id)) throw new Error('cannot overwrite a built-in lesson')
  await db.lessons.put({ id: lesson.id, lesson, baseId, updatedAt: Date.now() })
  await loadCustomLessons()
}

export async function deleteCustomLesson(id: string): Promise<void> {
  await db.lessons.delete(id)
  await loadCustomLessons()
}
