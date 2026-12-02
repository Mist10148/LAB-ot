/**
 * Catalog entries for lessons that are not in lessons/catalog.json: the teacher's custom
 * (builder) lessons on this device, so the Finder can suggest them too.
 */
import type { CatalogEntry, Lesson } from '@/content/types'
import { CUSTOM_PREFIX } from '@/features/builder/custom'

/** A lesson as a Finder entry. A copy of a built-in lesson keeps its base's safety level. */
export function lessonToEntry(lesson: Lesson, catalog: readonly CatalogEntry[]): CatalogEntry {
  const baseId = lesson.id.startsWith(CUSTOM_PREFIX)
    ? lesson.id.slice(CUSTOM_PREFIX.length).replace(/-\d+$/, '')
    : lesson.id
  const base = catalog.find((e) => e.id === baseId)
  const teacherNotes = Object.values(lesson.safety.notes).some((n) => n.teacherOnly)
  const primary = (required: boolean) => [
    ...new Set(
      lesson.materials.filter((m) => m.required === required).map((m) => m.materialIds[0]),
    ),
  ]
  const required = primary(true)
  const quantities = Object.fromEntries(
    lesson.materials
      .filter((m) => m.required && m.quantity > 1)
      .map((m) => [m.materialIds[0], m.quantity]),
  )
  return {
    id: lesson.id,
    title: lesson.title,
    subject: lesson.subject,
    grades: lesson.gradeLevels,
    safety: base?.safety ?? (teacherNotes ? 'S2' : 'S1'),
    durationMinutes: lesson.durationMinutes,
    required,
    optional: primary(false).filter((id) => !required.includes(id)),
    ...(Object.keys(quantities).length ? { quantities } : {}),
    competency: lesson.competencies[0]?.text ?? { en: '' },
    summary: lesson.summary,
    hasLesson: true,
  }
}

/** The catalog plus entries for lessons it does not list (custom lessons). */
export function finderCatalog(
  catalog: readonly CatalogEntry[],
  lessons: readonly Lesson[],
): CatalogEntry[] {
  const known = new Set(catalog.map((e) => e.id))
  return [
    ...catalog,
    ...lessons.filter((l) => !known.has(l.id)).map((l) => lessonToEntry(l, catalog)),
  ]
}
