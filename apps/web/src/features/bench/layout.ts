/**
 * Where everything stands on the tray (P8-31, P8-37), shared by both benches so a
 * student switching between 2D and 3D sees the same scene. Millimetres on the tray:
 * x across (0 in the middle), z towards the viewer, items at their real size.
 * Sources stand in a front row on the left; vessels in a back row to their right.
 */
import { CATALOG, itemHeight, type ItemId } from './catalog'

export interface PlacedItem {
  id: string
  kind: 'vessel' | 'source'
  item: ItemId
  x: number
  z: number
  /** Footprint radius for collisions and spacing, mm. */
  r: number
}

export interface BenchLayout {
  items: PlacedItem[]
  tray: { width: number; depth: number }
  /** Tallest item, mm (a balloon on a vessel adds its full height). */
  height: number
}

const GAP = 18
const MARGIN = 34
const BACK_Z = -30
const FRONT_Z = 70
/** A full balloon stands this tall on a bottle, mm (catalog balloon at fill 1). */
export const BALLOON_HEIGHT = 150

/** Footprint radius of an item on the tray (the spoon lies flat: its bowl). */
const footprint = (item: ItemId) => Math.max(CATALOG[item].footprint, 10)

export function layoutBench(
  vessels: readonly { id: string; item: ItemId; balloon?: unknown }[],
  sources: readonly { id: string; item?: ItemId; from?: string; action?: string }[],
): BenchLayout {
  // Only items the group picks up stand on the tray: a vessel's own contents (Cup A
  // poured into Cup B) and the sun are actions, not items (bench-shared `isHeldSource`).
  const srcItems = sources
    .filter((s) => !s.from && s.action !== 'sun' && s.action !== 'stir')
    .map((s) => ({ id: s.id, item: s.item ?? ('bottle' as ItemId) }))
  const srcWidth =
    srcItems.reduce((w, s) => w + footprint(s.item) * 2, 0) + GAP * Math.max(0, srcItems.length - 1)
  const vesWidth =
    vessels.reduce((w, v) => w + footprint(v.item) * 2, 0) + GAP * Math.max(0, vessels.length - 1)
  const between = srcItems.length && vessels.length ? GAP * 2 : 0
  const total = srcWidth + between + vesWidth
  let x = -total / 2
  const items: PlacedItem[] = []
  for (const s of srcItems) {
    const r = footprint(s.item)
    items.push({ id: s.id, kind: 'source', item: s.item, x: x + r, z: FRONT_Z, r })
    x += r * 2 + GAP
  }
  if (srcItems.length) x += between - GAP
  for (const v of vessels) {
    const r = footprint(v.item)
    items.push({ id: v.id, kind: 'vessel', item: v.item, x: x + r, z: BACK_Z, r })
    x += r * 2 + GAP
  }
  const height = Math.max(
    100,
    ...vessels.map((v) => itemHeight(CATALOG[v.item]) + (v.balloon ? BALLOON_HEIGHT : 0)),
    ...srcItems.map((s) => itemHeight(CATALOG[s.item])),
  )
  const depthItems = items.length ? Math.max(...items.map((i) => Math.abs(i.z) + i.r)) : 80
  return {
    items,
    tray: {
      width: Math.max(320, total + MARGIN * 2),
      depth: Math.max(220, depthItems * 2 + MARGIN),
    },
    height,
  }
}
