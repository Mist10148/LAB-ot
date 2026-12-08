/**
 * Dangerous combinations (revision 2: Safety-First Improvisation). The Experiment Finder
 * library only holds safe household materials, but cleaning products are often nearby.
 * Given what the group has (library materials plus any hazards they report), this
 * returns every pair that must never be mixed. Data: lessons/hazards.json.
 */
import { hazardsFile, materialById } from '@/content'
import type { Hazard, HazardPair, HazardsFile, Material } from '@/content/types'

export interface ComboWarning {
  pair: HazardPair
  /** The two ids (hazard or material) that matched `a` and `b`. */
  a: string
  b: string
}

export interface ComboCheck {
  /** Hazardous products the group has nearby (never part of an experiment). */
  hazards: Hazard[]
  /** Pairs present in the set that must never be mixed. */
  pairs: ComboWarning[]
}

/** The ids in `ids` that a pair side (`bleach`, `vinegar`, `category:acid`) refers to. */
export function matchSide(
  side: string,
  ids: readonly string[],
  materials: ReadonlyMap<string, Pick<Material, 'category'>> = materialById,
): string[] {
  if (side.startsWith('category:')) {
    const cat = side.slice('category:'.length)
    return ids.filter((id) => materials.get(id)?.category === cat)
  }
  return ids.includes(side) ? [side] : []
}

/** Every dangerous pair present among `ids` (material and hazard ids), each pair once. */
export function checkCombos(
  ids: Iterable<string>,
  file: HazardsFile = hazardsFile,
  materials: ReadonlyMap<string, Pick<Material, 'category'>> = materialById,
): ComboCheck {
  const list = [...new Set(ids)]
  const hazards = file.hazards.filter((h) => list.includes(h.id))
  const pairs: ComboWarning[] = []
  for (const pair of file.pairs) {
    const as = matchSide(pair.a, list, materials)
    const bs = matchSide(pair.b, list, materials)
    const a = as[0]
    const b = bs.find((x) => x !== a)
    if (a && b) pairs.push({ pair, a, b })
  }
  return { hazards, pairs }
}

/** Display name of a pair side's matched id (hazard or material). */
export function comboItemName(id: string, file: HazardsFile = hazardsFile) {
  return file.hazards.find((h) => h.id === id)?.name ?? materialById.get(id)?.name
}

/** All words that name a pair side, for spotting "mix bleach and vinegar" in text. */
export function sideWords(side: string, file: HazardsFile = hazardsFile): string[] {
  const hazard = file.hazards.find((h) => h.id === side)
  if (hazard) return hazard.aliases
  if (side.startsWith('category:')) {
    const cat = side.slice('category:'.length)
    return [...materialById.values()]
      .filter((m) => m.category === cat)
      .flatMap((m) => [m.name.en, m.name.fil].filter((x): x is string => !!x))
      .map((s) => s.toLowerCase())
      .concat(cat === 'acid' ? ['acid', 'asido', 'suka', 'vinegar', 'calamansi', 'kalamansi'] : [])
  }
  const m = materialById.get(side)
  return m
    ? [m.name.en, m.name.fil].filter((x): x is string => !!x).map((s) => s.toLowerCase())
    : []
}

/**
 * The hazard ids (hazards.json) of forbidden items the detector counted (P8-158). A seen
 * bleach bottle becomes `bleach`, so the safety card and the pair checks see it the
 * same as a hazard the group marked by hand. Neither shipped model has a bleach class
 * yet (COMPUTER-VISION §1.1), so today this path runs only once one does.
 */
export function hazardsSeen(
  counts: ReadonlyMap<string, number>,
  forbidden: readonly { detectClass: string; hazard?: string }[],
): string[] {
  const out = new Set<string>()
  for (const f of forbidden) if (f.hazard && (counts.get(f.detectClass) ?? 0) > 0) out.add(f.hazard)
  return [...out]
}
