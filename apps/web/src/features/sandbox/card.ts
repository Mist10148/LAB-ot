/**
 * "What is this?" cards (P8-66, docs/plans/sandbox-mode.md §2). Every line comes from
 * data the app already has and cites: the material's name, category and role
 * (materials.json), its Almanac fact (almanac.json), the safety notes of the lesson steps
 * that handle it, the never-mix reasons from hazards.json, and the lessons and catalog
 * experiments that use it. No new claims are written here. Pure.
 */
import type {
  AlmanacFile,
  CatalogEntry,
  HazardsFile,
  Lesson,
  LStr,
  Material,
} from '@/content/types'
import { matchSide } from '@/features/rules/hazards'

export interface MaterialCard {
  id: string
  name: LStr
  icon?: string
  /** `materials.category_*` key suffix, or `hazard` for a household chemical. */
  category: string
  /** What it does in a lab (materials.json `roleLabel`). */
  role?: LStr
  /** How it is used, from the Lab Almanac. */
  fact?: LStr
  /** Safety notes from the lesson steps that handle it, and its own hazard warning. */
  handling: LStr[]
  /** Never mix it with these (hazards.json pairs that name it), with the reason. */
  neverMix: { with: LStr; why: LStr; source: string }[]
  /** Guided lessons that use it. */
  lessons: { id: string; title: LStr }[]
  /** Catalog experiments (Finder) that use it, lessons included. */
  experiments: { id: string; title: LStr }[]
  needsAdult: boolean
}

interface Data {
  materials: ReadonlyMap<string, Material>
  almanac: AlmanacFile
  lessons: readonly Lesson[]
  catalog: readonly CatalogEntry[]
  hazards: HazardsFile
  adult: ReadonlySet<string>
}

const dedupe = (list: LStr[]) => {
  const seen = new Set<string>()
  return list.filter((s) => !seen.has(s.en) && !!seen.add(s.en))
}

/** The other side of every never-mix pair that names `id`, by name. */
function pairsFor(id: string, d: Data): MaterialCard['neverMix'] {
  const out: MaterialCard['neverMix'] = []
  const nameOf = (side: string): LStr | undefined => {
    if (side.startsWith('category:')) {
      const cat = side.slice('category:'.length)
      const names = [...d.materials.values()].filter((m) => m.category === cat).map((m) => m.name)
      return names.length
        ? { en: names.map((n) => n.en).join(', '), fil: names.map((n) => n.fil ?? n.en).join(', ') }
        : undefined
    }
    return d.hazards.hazards.find((h) => h.id === side)?.name ?? d.materials.get(side)?.name
  }
  for (const pair of d.hazards.pairs) {
    const onA = matchSide(pair.a, [id], d.materials).length > 0
    const onB = matchSide(pair.b, [id], d.materials).length > 0
    if (!onA && !onB) continue
    const other = nameOf(onA ? pair.b : pair.a)
    if (other) out.push({ with: other, why: pair.why, source: pair.source })
  }
  return out
}

/** The card for a material or household-chemical id, or null when the id is unknown. */
export function buildCard(id: string, d: Data): MaterialCard | null {
  const hazard = d.hazards.hazards.find((h) => h.id === id)
  const mat = d.materials.get(id)
  if (!hazard && !mat) return null
  const handling: LStr[] = []
  const lessons: MaterialCard['lessons'] = []
  for (const lesson of d.lessons) {
    const roles = lesson.materials.filter((m) => m.materialIds.includes(id)).map((m) => m.id)
    if (!roles.length) continue
    lessons.push({ id: lesson.id, title: lesson.title })
    for (const stage of lesson.stages)
      for (const step of stage.steps) {
        if (!(step.materials ?? []).some((m) => roles.includes(m))) continue
        for (const n of step.safetyNotes ?? []) {
          const note = lesson.safety.notes[n]
          if (note) handling.push(note.text)
        }
      }
  }
  if (hazard) handling.unshift(hazard.why)
  const experiments = d.catalog
    .filter((e) => e.required.includes(id) || e.optional.includes(id))
    .map((e) => ({ id: e.id, title: e.title }))
  return {
    id,
    name: hazard?.name ?? mat!.name,
    icon: hazard?.icon ?? mat?.icon,
    category: hazard ? 'hazard' : mat!.category,
    role: mat?.roleLabel,
    fact: d.almanac.facts[id],
    handling: dedupe(handling),
    neverMix: pairsFor(id, d),
    lessons,
    experiments,
    needsAdult: d.adult.has(id),
  }
}
