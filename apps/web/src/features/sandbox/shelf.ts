/**
 * The sandbox shelf (P8-66, docs/plans/sandbox-mode.md §2): every liquid the lessons
 * pour, the bench's containers, the other virtual materials (to look at, with a card),
 * and the household chemicals that must never be mixed. Search covers English and
 * Filipino names, aliases and categories. Pure.
 */
import type { Hazard, LStr, Material } from '@/content/types'
import { CATALOG, MATERIAL_ITEMS, type ItemId } from '@/features/bench/catalog'
import type { SandboxTable } from './table'

export type ShelfGroup = 'liquids' | 'containers' | 'materials' | 'household'

interface Base {
  /** Unique on the shelf. */
  key: string
  name: LStr
  icon: string
  group: ShelfGroup
  /** Lower-case words the search matches. */
  words: string[]
}

export type ShelfEntry =
  /** Pours onto the bench: `liquid` is its source id. */
  | (Base & { kind: 'liquid'; liquid: string; materialId?: string; hazardId?: string })
  /** A container to pour into. */
  | (Base & { kind: 'vessel'; item: ItemId; balloon?: boolean })
  /** A material with no bench liquid: shown with its card only. */
  | (Base & { kind: 'look'; materialId: string })

/** Containers the student can put on the bench, in shelf order. */
export const SANDBOX_VESSELS: readonly {
  key: string
  item: ItemId
  balloon?: boolean
  icon: string
}[] = [
  { key: 'cup', item: 'cup', icon: '🥤' },
  { key: 'beaker', item: 'beaker', icon: '🧪' },
  { key: 'jar', item: 'jar', icon: '🫙' },
  { key: 'testTube', item: 'testTube', icon: '🧪' },
  { key: 'flask', item: 'flask', icon: '⚗️' },
  { key: 'bottle', item: 'bottle', icon: '🍼' },
  { key: 'bottleBalloon', item: 'bottle', balloon: true, icon: '🎈' },
]

const words = (...names: (LStr | undefined)[]) =>
  names
    .flatMap((n) => (n ? [n.en, n.fil ?? ''] : []))
    .filter(Boolean)
    .map((s) => s.toLowerCase())

export function buildShelf(
  table: SandboxTable,
  materials: readonly Material[],
  hazards: readonly Hazard[],
  balloonName: LStr,
): ShelfEntry[] {
  const out: ShelfEntry[] = []
  const byId = new Map(materials.map((m) => [m.id, m]))
  const poured = new Set<string>()
  for (const s of Object.values(table.sources)) {
    if (s.hazardId) continue
    const liquid = table.liquids.get(s.liquid)
    const mat = s.materialId ? byId.get(s.materialId) : undefined
    if (s.materialId) poured.add(s.materialId)
    out.push({
      kind: 'liquid',
      key: `liquid:${s.liquid}`,
      liquid: s.liquid,
      materialId: s.materialId,
      name: liquid?.name ?? { en: s.liquid },
      icon: mat?.icon ?? '💧',
      group: 'liquids',
      words: [...words(liquid?.name, mat?.name, mat?.roleLabel), mat?.category ?? ''],
    })
  }
  for (const v of SANDBOX_VESSELS) {
    const spec = CATALOG[v.item]
    const name: LStr = v.balloon
      ? {
          en: `${spec.name.en} + ${balloonName.en}`,
          fil: `${spec.name.fil} + ${balloonName.fil ?? balloonName.en}`,
        }
      : spec.name
    out.push({
      kind: 'vessel',
      key: `vessel:${v.key}`,
      item: v.item,
      balloon: v.balloon,
      name,
      icon: v.icon,
      group: 'containers',
      words: [...words(name), 'container', 'lalagyan'],
    })
  }
  for (const m of materials) {
    if (!m.virtual || poured.has(m.id) || MATERIAL_ITEMS[m.id]) continue
    out.push({
      kind: 'look',
      key: `look:${m.id}`,
      materialId: m.id,
      name: m.name,
      icon: m.icon ?? '🔹',
      group: 'materials',
      words: [...words(m.name, m.roleLabel), m.category],
    })
  }
  for (const h of hazards) {
    const id = `hazard_${h.id}`
    if (!table.sources[id]) continue
    out.push({
      kind: 'liquid',
      key: `liquid:${id}`,
      liquid: id,
      hazardId: h.id,
      name: h.name,
      icon: h.icon ?? '⚠️',
      group: 'household',
      words: [...words(h.name), ...h.aliases.map((a) => a.toLowerCase())],
    })
  }
  return out
}

/** Entries whose names, aliases or category contain every word of the query. */
export function searchShelf(entries: readonly ShelfEntry[], query: string): ShelfEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return [...entries]
  return entries.filter((e) => terms.every((t) => e.words.some((w) => w.includes(t))))
}
