/**
 * Safety levels in the sandbox (docs/plans/sandbox-mode.md §1, PRIVACY-AND-SAFETY §2.5).
 * Free play has no lesson, so the adult rule moves to the materials: a material needs an
 * adult when an S2 lesson handles it in a step with a teacher-only safety note (the
 * cabbage extract made with hot water, the iodine an adult dilutes). Containers and tools
 * never do. S3 does not exist anywhere in LAB-ot. Pure.
 */
import type { CatalogEntry, Lesson, Material, SafetyLevel } from '@/content/types'
import { lessonSafety, type AdultAnswer } from '@/features/lesson/adult'

const NEVER_ADULT_CATEGORIES = new Set(['container', 'tool'])

/** Material ids that need an adult in the sandbox, from the lesson data. */
export function adultMaterials(
  lessons: readonly Lesson[],
  catalog: readonly CatalogEntry[],
  materials: ReadonlyMap<string, Pick<Material, 'category'>>,
): Set<string> {
  const out = new Set<string>()
  for (const lesson of lessons) {
    const level: SafetyLevel = lessonSafety(lesson, catalog)
    if (level !== 'S2') continue
    const teacherOnly = new Set(
      Object.entries(lesson.safety.notes)
        .filter(([, n]) => n.teacherOnly)
        .map(([id]) => id),
    )
    for (const stage of lesson.stages)
      for (const step of stage.steps) {
        if (!(step.safetyNotes ?? []).some((n) => teacherOnly.has(n))) continue
        for (const lm of step.materials ?? []) {
          const mat = lesson.materials.find((m) => m.id === lm)
          for (const id of mat?.materialIds ?? [])
            if (!NEVER_ADULT_CATEGORIES.has(materials.get(id)?.category ?? '')) out.add(id)
        }
      }
  }
  return out
}

/** What the sandbox does with materials that need an adult. */
export type AdultAccess = 'allowed' | 'ask' | 'blocked'

/**
 * In a class, the teacher's supervision setting decides (as in the Finder). A student
 * alone is asked once, "Is an adult with you?"; No keeps those materials greyed out.
 */
export function adultAccess(p: {
  inClass: boolean
  teacherSupervision: boolean
  answer: AdultAnswer | null
}): AdultAccess {
  if (p.inClass) return p.teacherSupervision ? 'allowed' : 'blocked'
  if (p.answer === 'yes') return 'allowed'
  return p.answer === 'no' ? 'blocked' : 'ask'
}

/** The key the sandbox's adult answer is saved under (with the lessons' answers). */
export const SANDBOX_ADULT_KEY = 'sandbox'
