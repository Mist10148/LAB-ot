/**
 * What the bench shows, from the rules engine's contents (P8-67): the lesson player and
 * the sandbox build their bench vessels the same way, and tip vessels the same way, so a
 * cup looks and behaves alike in both. Pure; the engine alone decides the contents.
 */
import { tr } from '@/content'
import type { Locale, LessonVirtual, LStr } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { SETTLES, type LiquidState } from '@/features/bench/liquids'
import { retainedMl, type Dir } from '@/features/bench/motion'
import { balloonOn, tip, totalMl, type BenchContents } from '@/features/rules/reactions'
import type { BenchVessel } from './bench-shared'

/** Fill line of an item, mL (0 for anything unknown, which refuses every pour). */
export const capacityOf = (item: string) => CATALOG[item as ItemId]?.capacityMl ?? 0

/**
 * Bench vessels for a setup and its contents. `labelOf` names a vessel when it has a
 * label of its own (a colour-guide region); otherwise its `label` or the item's name.
 */
export function benchVessels(
  setup: Pick<LessonVirtual, 'vessels'> & Partial<Pick<LessonVirtual, 'sources'>>,
  contents: BenchContents,
  liquids: ReadonlyMap<string, LiquidState>,
  locale: Locale,
  labelOf?: (id: string) => LStr | undefined,
  /** Whether the lesson has reached a step (a cloth goes on a cup from its step on). */
  reached: (stepId: string) => boolean = () => true,
): BenchVessel[] {
  // A vessel used up (the filled balloon, now on the bottle) leaves the table.
  return Object.entries(setup.vessels).flatMap(([id, v]) => {
    if (contents[id]?.gone) return []
    const st = contents[id]
    const state = st?.state ? (liquids.get(st.state) ?? null) : null
    const sediment = sedimentOf(st?.contents, liquids)
    // Only sand left, as after a decant: it lies as a layer, it is not a liquid to fill the cup.
    const liquid = sediment && state?.id === sediment.liquid.id ? null : state
    const item = v.item as ItemId
    return [
      {
        id,
        label: tr(labelOf?.(id) ?? v.label ?? CATALOG[item].name, locale),
        item,
        volumeMl: totalMl(st),
        capacityMl: CATALOG[item].capacityMl,
        state: st?.state ?? null,
        liquid,
        stateName: state ? tr(state.name, locale) : null,
        // The balloon shows once it is on the mouth (older saves: once it has filled).
        balloon: v.balloon && balloonOn(setup, st) ? { inflated: !!st?.inflated } : undefined,
        cover: v.cover && reached(v.cover.fromStep) ? v.cover.kind : undefined,
        sediment,
        tipped: st?.tipped
          ? {
              dir: st.tipped.dir,
              spilledMl: st.tipped.spilledMl,
              spill: st.tipped.before.state ? (liquids.get(st.tipped.before.state) ?? null) : null,
            }
          : null,
      },
    ]
  })
}

/** Sand (or another solid) lying under a liquid: shown as a layer at the bottom. */
function sedimentOf(
  contents: Record<string, number> | undefined,
  liquids: ReadonlyMap<string, LiquidState>,
): BenchVessel['sediment'] {
  if (!contents) return null
  let ml = 0
  let solid: string | null = null
  for (const [l, v] of Object.entries(contents))
    if (SETTLES.has(l) && v > 0) {
      ml += v
      solid ??= l
    }
  const liquid = solid ? liquids.get(solid) : undefined
  // Sand under water, or sand left alone in the cup after the water was poured off (a decant).
  return liquid ? { liquid, ml } : null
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
