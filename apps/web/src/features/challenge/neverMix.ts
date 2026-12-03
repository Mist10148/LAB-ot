/**
 * "Never Mix" mini-game (ASSESSMENT §7.7): pairs from lessons/hazards.json. Dangerous
 * pairs (bleach + vinegar) are mixed with safe pairs from the experiments (vinegar +
 * baking soda), so the group learns the difference instead of fearing every mixture.
 */
import { hazardsFile, materialById } from '@/content'
import type { HazardsFile, LStr, Material } from '@/content/types'

export interface NeverMixCard {
  id: string
  icon: string
  a: LStr
  b: LStr
  safe: boolean
  why: LStr
  /** What a dangerous pair makes (chlorine gas…). */
  produces?: LStr
}

/** A pair side as something you can picture: `category:acid` becomes a real acid. */
function sideItem(
  side: string,
  file: HazardsFile,
  materials: ReadonlyMap<string, Material>,
  pick: number,
): { icon: string; name: LStr } | null {
  if (side.startsWith('category:')) {
    const cat = side.slice('category:'.length)
    const all = [...materials.values()].filter((m) => m.category === cat)
    const m = all[pick % Math.max(1, all.length)]
    return m ? { icon: m.icon ?? '🧪', name: m.name } : null
  }
  const h = file.hazards.find((x) => x.id === side)
  if (h) return { icon: h.icon, name: h.name }
  const m = materials.get(side)
  return m ? { icon: m.icon ?? '🧪', name: m.name } : null
}

/** Every card the game can deal, dangerous pairs first. */
export function neverMixCards(
  file: HazardsFile = hazardsFile,
  materials: ReadonlyMap<string, Material> = materialById,
): NeverMixCard[] {
  const cards: NeverMixCard[] = []
  file.pairs.forEach((p, i) => {
    const a = sideItem(p.a, file, materials, i)
    const b = sideItem(p.b, file, materials, i)
    if (a && b)
      cards.push({
        id: p.id,
        icon: a.icon,
        a: a.name,
        b: b.name,
        safe: false,
        why: p.why,
        produces: p.produces,
      })
  })
  for (const p of file.safePairs) {
    const a = sideItem(p.a, file, materials, 0)
    const b = sideItem(p.b, file, materials, 0)
    if (a && b) cards.push({ id: p.id, icon: a.icon, a: a.name, b: b.name, safe: true, why: p.why })
  }
  return cards
}
