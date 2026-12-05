/**
 * Lesson builder v0 (P7-16): duplicate a lesson, edit its text, materials and AI options,
 * and import/export it as JSON. Custom lessons live only on this device (Dexie `lessons`)
 * and are validated against lessons/schema/lesson.schema.json before they are saved.
 */
import { isBundledLesson, materialById, tr } from '@/content'
import type { Lesson, LessonMaterial, Locale, LStr } from '@/content/types'
import { checkCombos } from '@/features/rules/hazards'
import validate from '@/content/validateLesson.gen.js'
import { db } from '@/lib/db'
import { CUSTOM_PREFIX, loadCustomLessons } from './store'

export { loadCustomLessons }

export { CUSTOM_PREFIX }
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
  errors.push(...materialErrors(lesson))
  return errors.length ? { ok: false, errors } : { ok: true, lesson }
}

export const MAX_QUANTITY = 50

/**
 * Builder rules for materials (P7-16): unique ids, sensible amounts, real library items,
 * every step and check pointing at a material that exists, and never two materials that
 * must not be mixed (lessons/hazards.json).
 */
export function materialErrors(lesson: Lesson): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const m of lesson.materials) {
    if (ids.has(m.id)) errors.push(`duplicate material id "${m.id}"`)
    ids.add(m.id)
    if (!Number.isInteger(m.quantity) || m.quantity < 1 || m.quantity > MAX_QUANTITY)
      errors.push(`material "${m.id}" needs an amount from 1 to ${MAX_QUANTITY}`)
    for (const id of m.materialIds)
      if (!materialById.has(id)) errors.push(`material "${m.id}" uses unknown item "${id}"`)
    if (!m.name.en?.trim()) errors.push(`material "${m.id}" needs an English name`)
  }
  for (const st of lesson.stages)
    for (const step of st.steps) {
      for (const id of step.materials ?? [])
        if (!ids.has(id)) errors.push(`step "${step.id}" uses missing material "${id}"`)
      for (const c of step.checks)
        if ((c.type === 'present' || c.type === 'count') && !ids.has(c.material))
          errors.push(`check "${c.id}" uses missing material "${c.material}"`)
    }
  for (const w of checkCombos(lesson.materials.flatMap((m) => m.materialIds)).pairs)
    errors.push(
      `${tr(materialById.get(w.a)?.name, 'en') || w.a} and ${tr(materialById.get(w.b)?.name, 'en') || w.b} must never be mixed (${tr(w.pair.produces, 'en')})`,
    )
  return errors
}

/** Steps whose materials or checks use lesson material `id` (it can't be removed). */
export function materialUsedBy(lesson: Lesson, id: string): string[] {
  const out: string[] = []
  for (const st of lesson.stages)
    for (const step of st.steps)
      if (
        step.materials?.includes(id) ||
        step.checks.some((c) => (c.type === 'present' || c.type === 'count') && c.material === id)
      )
        out.push(step.id)
  return out
}

/** Add a library item as a new, optional lesson material with a free id. */
export function addMaterial(lesson: Lesson, libraryId: string): LessonMaterial | null {
  const item = materialById.get(libraryId)
  if (!item) return null
  const taken = new Set(lesson.materials.map((m) => m.id))
  let id = libraryId
  for (let n = 2; taken.has(id); n++) id = `${libraryId}-${n}`
  const m: LessonMaterial = {
    id,
    materialIds: [libraryId],
    name: structuredClone(item.name),
    quantity: 1,
    required: false,
  }
  lesson.materials.push(m)
  return m
}

/** Remove a lesson material unless a step uses it. Returns whether it was removed. */
export function removeMaterial(lesson: Lesson, id: string): boolean {
  if (materialUsedBy(lesson, id).length) return false
  const before = lesson.materials.length
  lesson.materials = lesson.materials.filter((m) => m.id !== id)
  return lesson.materials.length < before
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
  // Also rename when the id is already saved here: importing must never silently
  // overwrite a lesson the teacher already has.
  if (
    isBundledLesson(r.lesson.id) ||
    !r.lesson.id.startsWith(CUSTOM_PREFIX) ||
    taken.has(r.lesson.id)
  )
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
