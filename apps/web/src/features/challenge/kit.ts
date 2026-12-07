/**
 * Limited Kit Challenge (ASSESSMENT §7.8): a weekly puzzle built from the Experiment
 * Finder. Every phone in the class gets the same kit for the same week, like the weekly
 * quests. The group answers three questions about it:
 *   1. which experiment can we do with only this kit? (the Finder's "ready" tier)
 *   2. which item must stay out of the lab? (a hazard from lessons/hazards.json)
 *   3. one material ran out: which item could replace it? (a good substitute)
 * Pure functions: the page only renders what `dealKit` returns.
 */
import { makeEvent } from '@/features/assessment/events'
import { findExperiments } from '@/features/finder/score'
import { checkCombos } from '@/features/rules/hazards'
import type { CatalogEntry, Hazard, HazardsFile, LStr, Material } from '@/content/types'
import { recordEvent } from '@/lib/db'
import { rng } from './games'
import { weekKey } from './quests'

export const KIT_SIZE = 6
const OPTIONS = 4
/** A substitute at least this good counts as a right answer (Finder's GOOD_SUBSTITUTE). */
export const KIT_SUBSTITUTE_MIN = 0.7
/** Not useful as kit items: everyone has them, or they are not for students. */
const NOT_IN_KIT = new Set(['phone', 'timer', 'reference_card', 'scissors'])

export interface KitItem {
  id: string
  icon: string
  name: LStr
  hazard?: boolean
}

export interface KitQuestion {
  id: 'experiment' | 'hazard' | 'substitute'
  options: KitItem[]
  answer: string
  /** For the substitute question: the material that ran out. */
  missing?: KitItem
  why?: LStr
}

export interface KitDeal {
  week: string
  /** The kit as dealt: safe materials plus one hazard to spot. */
  items: KitItem[]
  /** Every experiment the safe part of the kit allows (for the answer reveal). */
  feasible: string[]
  questions: KitQuestion[]
}

/** A stable 32-bit seed from a string (FNV-1a). */
export function seedOf(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function shuffle<T>(items: readonly T[], r: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const materialItem = (m: Material): KitItem => ({ id: m.id, icon: m.icon ?? '🧪', name: m.name })
const hazardItem = (h: Hazard): KitItem => ({ id: h.id, icon: h.icon, name: h.name, hazard: true })
const entryItem = (e: CatalogEntry): KitItem => ({ id: e.id, icon: '🔬', name: e.title })

export interface KitSources {
  catalog: readonly CatalogEntry[]
  materials: ReadonlyMap<string, Material>
  hazards: HazardsFile
}

/**
 * Deal the kit for the week of `ts`. The same week always gives the same kit, so a
 * class can solve it together on several phones.
 */
export function dealKit(ts: number, src: KitSources): KitDeal | null {
  const week = weekKey(ts)
  const r = rng(seedOf(`kit|${week}`))
  const inLibrary = (id: string) => src.materials.has(id) && !NOT_IN_KIT.has(id)

  // Anchor: a group-safe experiment that fits in the kit with room for a distractor.
  const anchors = src.catalog.filter(
    (e) => e.safety === 'S1' && e.required.length < KIT_SIZE && e.required.every(inLibrary),
  )
  if (!anchors.length) return null
  const anchor = anchors[Math.floor(r() * anchors.length)]

  const kitIds = [...new Set(anchor.required)]
  const extras = shuffle(
    [...src.materials.keys()].filter((id) => inLibrary(id) && !kitIds.includes(id)),
    r,
  )
  while (kitIds.length < KIT_SIZE && extras.length) kitIds.push(extras.shift()!)

  // Plenty of each item: the puzzle is about which items, not how many.
  const have = new Map(kitIds.map((id) => [id, 99]))
  const ranked = findExperiments(src.catalog, have, src.materials, { maxSafety: 'S1' })
  const feasible = ranked.filter((s) => s.tier === 'ready').map((s) => s.entry.id)
  const notFeasible = ranked.filter((s) => s.tier !== 'ready').map((s) => s.entry)

  // Prefer a hazard that makes a dangerous pair with the kit (bleach next to vinegar).
  const hazards = shuffle(src.hazards.hazards, r)
  const hazard =
    hazards.find(
      (h) => checkCombos([...kitIds, h.id], src.hazards, src.materials).pairs.length > 0,
    ) ?? hazards[0]

  const items = shuffle(
    [...kitIds.map((id) => materialItem(src.materials.get(id)!)), hazardItem(hazard)],
    r,
  )

  const questions: KitQuestion[] = []

  // 1. One experiment that works, three that need something the kit lacks.
  const wrong = shuffle(notFeasible, r).slice(0, OPTIONS - 1)
  if (wrong.length === OPTIONS - 1)
    questions.push({
      id: 'experiment',
      options: shuffle([anchor, ...wrong], r).map(entryItem),
      answer: anchor.id,
      why: anchor.summary,
    })

  // 2. Spot the item that is never part of an experiment.
  const pair = checkCombos([...kitIds, hazard.id], src.hazards, src.materials).pairs[0]
  questions.push({
    id: 'hazard',
    options: shuffle(
      [
        hazardItem(hazard),
        ...shuffle(kitIds, r)
          .slice(0, OPTIONS - 1)
          .map((id) => materialItem(src.materials.get(id)!)),
      ],
      r,
    ),
    answer: hazard.id,
    why: pair?.pair.why ?? hazard.why,
  })

  // 3. One of the anchor's materials runs out: pick a good substitute.
  for (const id of shuffle(anchor.required, r)) {
    const subs = (anchor.substitutes?.[id] ?? src.materials.get(id)?.substitutes ?? []).filter(
      (s) => s.quality >= KIT_SUBSTITUTE_MIN && inLibrary(s.id),
    )
    if (!subs.length) continue
    const right = subs[Math.floor(r() * subs.length)]
    const anySub = new Set((src.materials.get(id)?.substitutes ?? []).map((s) => s.id))
    for (const s of anchor.substitutes?.[id] ?? []) anySub.add(s.id)
    const decoys = shuffle(
      [...src.materials.keys()].filter(
        (m) => inLibrary(m) && m !== id && m !== right.id && !anySub.has(m),
      ),
      r,
    ).slice(0, OPTIONS - 1)
    if (decoys.length < OPTIONS - 1) continue
    questions.push({
      id: 'substitute',
      missing: materialItem(src.materials.get(id)!),
      options: shuffle([right.id, ...decoys], r).map((m) => materialItem(src.materials.get(m)!)),
      answer: right.id,
    })
    break
  }

  return { week, items, feasible, questions }
}

/** Points come once per week (see pointsKey). The hazard answer feeds the Safety Steward medal. */
export async function logKit(
  week: string,
  correct: number,
  total: number,
  hazardSpotted: boolean,
  group: string,
) {
  try {
    await recordEvent(
      makeEvent(`kit:${week}`, 'kit_challenge_solved', {
        week,
        correct,
        total,
        hazardSpotted,
        group,
      }),
    )
  } catch (err) {
    console.error('Sinag: could not save the kit challenge', err)
  }
}
