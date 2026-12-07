/**
 * Adult supervision for steps that use sharp items, chemicals or hot water. The kinds
 * come from the curated data only: a material's `supervision` in materials.json, or a
 * substitute's own `supervision` for its role (a bottle cut into a funnel). What counts
 * is what the group actually uses: an accepted substitute replaces the lesson's item.
 *
 * Such a step asks for an adult's confirmation before "Check my step" (or Next) works.
 * Virtual mode uses no real items, so it never asks. A step that already has its own
 * adult or teacher confirmation (a `teacherOnly` safety note it must acknowledge, or a
 * `teacherOnly` step) is not asked twice. The confirmation is logged as a `safety_ack`
 * with its own id; scoring only counts the lesson's own notes, so it never costs points.
 */
import type {
  CatalogEntry,
  HazardsFile,
  Lesson,
  Material,
  Mode,
  Step,
  SupervisionKind,
} from '@/content/types'
import { substituteOptions } from './substitutes'

const ORDER: SupervisionKind[] = ['sharp', 'chemical', 'hot']

/** The acknowledgement id for a step's adult supervision. */
export const supervisionNoteId = (stepId: string) => `supervision:${stepId}`

export function stepSupervision(
  lesson: Pick<Lesson, 'id' | 'materials' | 'safety'>,
  step: Pick<Step, 'materials' | 'checks' | 'teacherOnly'>,
  ctx: {
    mode: Mode
    substitutes?: Readonly<Record<string, string>>
    materials: ReadonlyMap<string, Material>
    catalog: ReadonlyMap<string, CatalogEntry>
    hazards: Pick<HazardsFile, 'hazards' | 'safePairs'>
  },
): SupervisionKind[] {
  if (ctx.mode === 'virtual' || step.teacherOnly) return []
  const adultAlready = step.checks.some(
    (c) => c.type === 'ack' && !!c.safetyNote && !!lesson.safety.notes[c.safetyNote]?.teacherOnly,
  )
  if (adultAlready) return []
  const kinds = new Set<SupervisionKind>()
  for (const id of step.materials ?? []) {
    const lm = lesson.materials.find((m) => m.id === id)
    if (!lm) continue
    const sub = ctx.substitutes?.[id]
    if (sub) {
      const option = substituteOptions(lesson, id, ctx).find((o) => o.id === sub)
      const own = ctx.materials.get(sub)?.supervision
      for (const k of option?.supervision ?? (own ? [own] : [])) kinds.add(k)
      continue
    }
    for (const mid of lm.materialIds) {
      const k = ctx.materials.get(mid)?.supervision
      if (k) kinds.add(k)
    }
  }
  return ORDER.filter((k) => kinds.has(k))
}
