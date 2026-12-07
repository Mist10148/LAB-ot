/**
 * Improvised preparation: documented substitutes for missing lesson materials (P5-12).
 *
 * Only curated data is used, never AI suggestions: the lesson's own catalog entry list
 * (`catalog.json` → `substitutes`) when it has one for that material, otherwise the
 * material's general list in `materials.json`, as the Finder and the rule engine already
 * do. Only substitutes the data rates as good for the role (quality ≥ GOOD_SUBSTITUTE)
 * are offered, never one that is another material of the same lesson or a household
 * hazard. A substitute counts only after the group accepts it, and it stays labelled
 * as a substitute.
 */
import type {
  CatalogEntry,
  HazardsFile,
  Lesson,
  LStr,
  Material,
  SupervisionKind,
} from '@/content/types'
import { GOOD_SUBSTITUTE } from '@/features/finder/score'
import type { MaterialState } from '@/features/rules/engine'

export interface SubstituteOption {
  /** Material id of the substitute (materials.json). */
  id: string
  name: LStr
  icon?: string
  /** 1.0 exact, 0.8 good (materials.json scale). */
  quality: number
  /** Where the rule comes from: this lesson's catalog entry, or the material's general list. */
  from: 'lesson' | 'general'
  /** Safety note recorded for this substitute with one of the lesson's materials, if any. */
  safety?: LStr
  /** Why an adult must watch when the group uses it (the material itself, or this role). */
  supervision: SupervisionKind[]
}

/**
 * Documented substitutes for one lesson material, best first. An empty list means the
 * data names no approved substitute for this lesson.
 */
export function substituteOptions(
  lesson: Pick<Lesson, 'id' | 'materials'>,
  lessonMaterialId: string,
  data: {
    materials: ReadonlyMap<string, Material>
    catalog: ReadonlyMap<string, CatalogEntry>
    hazards: Pick<HazardsFile, 'hazards' | 'safePairs'>
  },
): SubstituteOption[] {
  const lm = lesson.materials.find((m) => m.id === lessonMaterialId)
  if (!lm) return []
  const entry = data.catalog.get(lesson.id)
  // A material that already has a role in this lesson can't stand in for another one.
  const inLesson = new Set(lesson.materials.flatMap((m) => m.materialIds))
  const hazards = new Set(data.hazards.hazards.map((h) => h.id))
  const seen = new Set<string>()
  const out: SubstituteOption[] = []
  for (const mid of lm.materialIds) {
    const own = entry?.substitutes?.[mid]
    const list = own ?? data.materials.get(mid)?.substitutes ?? []
    for (const s of list) {
      const sub = data.materials.get(s.id)
      if (!sub || seen.has(s.id) || s.quality < GOOD_SUBSTITUTE) continue
      if (inLesson.has(s.id) || hazards.has(s.id)) continue
      seen.add(s.id)
      const pair = data.hazards.safePairs.find(
        (p) => (p.a === s.id && inLesson.has(p.b)) || (p.b === s.id && inLesson.has(p.a)),
      )
      out.push({
        id: s.id,
        name: sub.name,
        icon: sub.icon,
        quality: s.quality,
        from: own ? 'lesson' : 'general',
        safety: pair?.why,
        supervision: [
          ...new Set([sub.supervision, s.supervision].filter((k): k is SupervisionKind => !!k)),
        ],
      })
    }
  }
  return out.sort((a, b) => b.quality - a.quality)
}

/**
 * Count the substitutes the group accepted for materials it does not have. A material
 * the group has (by hand or camera) keeps that source; an accepted substitute shows as
 * `substitute` in the lesson's quantity, never as the original.
 */
export function withAcceptedSubstitutes(
  lesson: Pick<Lesson, 'materials'>,
  states: Record<string, MaterialState>,
  accepted: Readonly<Record<string, string>> = {},
): Record<string, MaterialState> {
  const ids = Object.keys(accepted)
  if (!ids.length) return states
  const out = { ...states }
  for (const id of ids) {
    const lm = lesson.materials.find((m) => m.id === id)
    const st = out[id]
    if (!lm || (st && st.source !== 'none' && st.source !== 'virtual')) continue
    out[id] = { count: lm.quantity, source: 'substitute' }
  }
  return out
}

/** The material map without substitutes: camera suggestions name only the original items. */
export function directOnly(materials: ReadonlyMap<string, Material>): Map<string, Material> {
  return new Map([...materials].map(([id, m]) => [id, { ...m, substitutes: [] }]))
}
