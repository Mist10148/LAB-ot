/**
 * What the bench shows, from the rules engine's contents (P8-67): the lesson player and
 * the sandbox build their bench vessels the same way, and tip vessels the same way, so a
 * cup looks and behaves alike in both. Pure; the engine alone decides the contents.
 */
import { tr } from '@/content'
import type { Locale, LessonVirtual, LStr } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import type { LiquidState } from '@/features/bench/liquids'
import { retainedMl, type Dir } from '@/features/bench/motion'
import { tip, totalMl, type BenchContents } from '@/features/rules/reactions'
import type { BenchVessel } from './bench-shared'

/** Fill line of an item, mL (0 for anything unknown, which refuses every pour). */
export const capacityOf = (item: string) => CATALOG[item as ItemId]?.capacityMl ?? 0

/**
 * Bench vessels for a setup and its contents. `labelOf` names a vessel when it has a
 * label of its own (a colour-guide region); otherwise its `label` or the item's name.
 */
export function benchVessels(
  setup: Pick<LessonVirtual, 'vessels'>,
  contents: BenchContents,
  liquids: ReadonlyMap<string, LiquidState>,
  locale: Locale,
  labelOf?: (id: string) => LStr | undefined,
): BenchVessel[] {
  return Object.entries(setup.vessels).map(([id, v]) => {
    const st = contents[id]
    const liquid = st?.state ? (liquids.get(st.state) ?? null) : null
    const item = v.item as ItemId
    return {
      id,
      label: tr(labelOf?.(id) ?? v.label ?? CATALOG[item].name, locale),
      item,
      volumeMl: totalMl(st),
      capacityMl: CATALOG[item].capacityMl,
      state: st?.state ?? null,
      liquid,
      stateName: liquid ? tr(liquid.name, locale) : null,
      balloon: v.balloon ? { inflated: !!st?.inflated } : undefined,
      tipped: st?.tipped
        ? {
            dir: st.tipped.dir,
            spilledMl: st.tipped.spilledMl,
            spill: st.tipped.before.state ? (liquids.get(st.tipped.before.state) ?? null) : null,
          }
        : null,
    }
  })
}

/**
 * A vessel knocked over: the bench says which way, the item's shape says how much it
 * keeps on its side, and the engine spills the rest. Null when nothing changed.
 */
export function knockOver(
  setup: Pick<LessonVirtual, 'vessels'>,
  contents: BenchContents,
  vesselId: string,
  dir: Dir,
) {
  const item = setup.vessels[vesselId]?.item as ItemId | undefined
  if (!item) return null
  return tip(contents, vesselId, dir, (ml) => retainedMl(item, ml))
}
