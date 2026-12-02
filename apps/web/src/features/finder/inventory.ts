import type { Material } from '@/content/types'

/** Where an inventory item came from. Manual entries always win over detections. */
export type InventorySource = 'detected' | 'manual'

export interface InventoryItem {
  materialId: string
  count: number
  source: InventorySource
}

export type Inventory = Map<string, InventoryItem>

export interface ManualEdits {
  /** Material ids the group says they have (camera can't see them). */
  added: Iterable<string>
  /** Material ids the group says they do NOT have (wrong detections). */
  removed: Iterable<string>
}

/**
 * Build the materials inventory from confirmed detector classes and manual edits.
 * @param detectedCounts confirmed detector class name -> count (median over recent frames)
 */
export function buildInventory(
  detectedCounts: ReadonlyMap<string, number>,
  materials: readonly Material[],
  manual: ManualEdits = { added: [], removed: [] },
): Inventory {
  const inv: Inventory = new Map()
  for (const m of materials) {
    let count = 0
    for (const cls of m.detectClasses) count += detectedCounts.get(cls) ?? 0
    if (count > 0) inv.set(m.id, { materialId: m.id, count, source: 'detected' })
  }
  for (const id of manual.removed) inv.delete(id)
  for (const id of manual.added) {
    const prev = inv.get(id)
    inv.set(id, { materialId: id, count: Math.max(prev?.count ?? 0, 1), source: 'manual' })
  }
  return inv
}

/** Map detector class name -> material ids that use it (for AR labels). */
export function materialsForClass(cls: string, materials: readonly Material[]): Material[] {
  return materials.filter((m) => m.detectClasses.includes(cls))
}
