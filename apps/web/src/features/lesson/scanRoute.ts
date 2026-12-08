/**
 * How a lesson material can be found during the preparation check (P8-208 to P8-210):
 *
 * - `camera`: one of its materials has a class the running detector really sees;
 * - `contents`: a liquid or powder. The camera can't tell water from vinegar or salt from
 *   sand, so when it confirms the cup, bowl or bottle it is in, the group is asked
 *   "What's in it?" and the answer counts as group-confirmed, never as camera-detected;
 * - `hand`: nothing can see it yet (a coin, a pencil, a cloth). The group ticks it.
 */
import type { Lesson, Material } from '@/content/types'
import { isScannable } from '@/features/detection/shippedLabels'

export type ScanRoute = 'camera' | 'contents' | 'hand'

type LessonMaterial = Lesson['materials'][number]

export function scanRoute(
  lm: Pick<LessonMaterial, 'materialIds'>,
  materials: ReadonlyMap<string, Material>,
  scannable: (classes: readonly string[]) => boolean = isScannable,
): ScanRoute {
  const ms = lm.materialIds.map((id) => materials.get(id)).filter((m): m is Material => !!m)
  if (ms.some((m) => scannable(m.detectClasses))) return 'camera'
  if (ms.some((m) => m.containedIn?.length)) return 'contents'
  return 'hand'
}

/**
 * The lesson materials a confirmed container could hold, for "What's in it?": only this
 * lesson's liquids or powders that the group has not confirmed yet, in lesson order.
 */
export function contentsOptions(
  lesson: Pick<Lesson, 'materials'>,
  container: string,
  materials: ReadonlyMap<string, Material>,
  covered: readonly string[] = [],
): LessonMaterial[] {
  return lesson.materials.filter(
    (lm) =>
      !covered.includes(lm.id) &&
      lm.materialIds.some((id) => materials.get(id)?.containedIn?.includes(container)),
  )
}

/** Container classes the camera has confirmed that a lesson liquid or powder may be in. */
export function containersSeen(
  lesson: Pick<Lesson, 'materials'>,
  confirmedLabels: Iterable<string>,
  materials: ReadonlyMap<string, Material>,
): string[] {
  const wanted = new Set(
    lesson.materials.flatMap((lm) =>
      lm.materialIds.flatMap((id) => materials.get(id)?.containedIn ?? []),
    ),
  )
  return [...new Set(confirmedLabels)].filter((l) => wanted.has(l))
}
