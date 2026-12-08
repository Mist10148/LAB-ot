/**
 * From a table scan to bench items (P8-182, P8-183, P8-184): the one table that says which
 * bench container stands for what the camera found, and how many of each can go on the
 * bench now.
 *
 * - Counts come from the tracker's tally, which holds confirmed items only, each counted
 *   once (never the dashed guesses). The group's own list edits win: an item they removed
 *   is not offered, a count they set is used, an item they added by hand counts once.
 * - Only containers the sandbox bench can hold are offered; anything else the scan found
 *   is listed as "not on the bench yet".
 * - A forbidden item on the table (bleach) blocks the whole offer: the safety card shows
 *   instead, and nothing is put on the bench until it is gone.
 *
 * Pure: no React, no camera.
 */
import type { ItemId } from './catalog'
import { MATERIAL_ITEMS } from './catalog'
import { hazardsSeen } from '@/features/rules/hazards'
import { MANUAL_COUNT, type Inventory } from '@/features/finder/inventory'

/** The containers a sandbox bench can hold (sandbox/shelf.ts SANDBOX_VESSELS). */
export const BENCH_CONTAINERS = ['cup', 'beaker', 'jar', 'testTube', 'flask', 'bottle'] as const
export type BenchContainer = (typeof BENCH_CONTAINERS)[number]

/**
 * Detector class → bench container. COCO classes (household model) and the lab model's
 * classes; the scan's hand corrections use the same names. Anything not here is not a
 * container the bench can draw yet.
 */
export const CLASS_ITEMS: Readonly<Record<string, BenchContainer>> = {
  cup: 'cup',
  cup_clear: 'cup',
  'wine glass': 'cup',
  beaker: 'beaker',
  lab_beaker: 'beaker',
  jar: 'jar',
  bottle: 'bottle',
  lab_reagent_bottle: 'bottle',
  lab_wash_bottle: 'bottle',
  lab_conical_flask: 'flask',
  lab_volumetric_flask: 'flask',
  lab_round_bottom_flask_borosilicate_glass_1_neck: 'flask',
  lab_test_tube: 'testTube',
}

const isContainer = (item: ItemId | undefined): item is BenchContainer =>
  !!item && (BENCH_CONTAINERS as readonly string[]).includes(item)

export interface ScanOffer {
  item: BenchContainer
  count: number
}

export interface ScanToBench {
  /** Containers to offer, in the bench's own order, merged by kind. */
  offer: ScanOffer[]
  /** Found but not something the bench can hold (material ids, with counts). */
  notYet: { materialId: string; count: number }[]
  /** Hazard ids seen on the table; when any, `offer` is empty. */
  hazards: string[]
}

export function scanToBench(
  tally: ReadonlyMap<string, number>,
  inventory: Inventory,
  materials: readonly { id: string; detectClasses: readonly string[] }[],
  forbidden: readonly { detectClass: string; hazard?: string }[],
): ScanToBench {
  const hazards = hazardsSeen(tally, forbidden)
  const byId = new Map(materials.map((m) => [m.id, m]))
  const counts = new Map<BenchContainer, number>()
  const notYet: ScanToBench['notYet'] = []
  const add = (item: BenchContainer, n: number) => counts.set(item, (counts.get(item) ?? 0) + n)

  for (const entry of inventory.values()) {
    const classes = byId.get(entry.materialId)?.detectClasses ?? []
    const seen = classes
      .map((cls) => ({ cls, n: tally.get(cls) ?? 0 }))
      .filter((c) => c.n > 0)
      .sort((a, b) => b.n - a.n)
    if (entry.source === 'detected') {
      // Each class the camera confirmed is its own kind of container ("2 cups, 1 beaker").
      let left = 0
      for (const { cls, n } of seen) {
        const item = CLASS_ITEMS[cls]
        if (item) add(item, n)
        else left += n
      }
      if (left) notYet.push({ materialId: entry.materialId, count: left })
      continue
    }
    // Hand-added or hand-counted: the kind the camera saw most, else the material's own.
    const item =
      seen.map((c) => CLASS_ITEMS[c.cls]).find(Boolean) ?? MATERIAL_ITEMS[entry.materialId]
    const n = entry.source === 'manual' || entry.count >= MANUAL_COUNT ? 1 : entry.count
    if (isContainer(item)) add(item, n)
    else notYet.push({ materialId: entry.materialId, count: n })
  }

  const offer = hazards.length
    ? []
    : BENCH_CONTAINERS.filter((i) => counts.has(i)).map((item) => ({
        item,
        count: counts.get(item)!,
      }))
  return { offer, notYet, hazards }
}

/**
 * What fits on the bench now (P8-184): the offer in order, up to `room` items; the rest
 * waits ("add the rest later"). The bench lays its items out itself, side by side
 * (layoutBench), so what fits never overlaps.
 */
export function fitOnBench(
  offer: readonly ScanOffer[],
  room: number,
): { now: ScanOffer[]; later: ScanOffer[] } {
  const now: ScanOffer[] = []
  const later: ScanOffer[] = []
  let left = Math.max(0, room)
  for (const o of offer) {
    const take = Math.min(o.count, left)
    left -= take
    if (take) now.push({ item: o.item, count: take })
    if (o.count > take) later.push({ item: o.item, count: o.count - take })
  }
  return { now, later }
}
