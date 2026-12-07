/**
 * The bench's item catalog (P8-26): every item at its real size in millimetres, used by
 * both the 2D and the 3D bench so they show the same scene. Round items are described
 * by their outer outline (radius r and height y from the centre of the base, going up);
 * walls, the inside, the rim bead and the liquid levels are derived in `profile.ts`.
 * No three.js here: the 2D bench must not load the 3D chunk.
 * Spec: docs/BENCH-ART.md §7
 */

export type ItemId =
  | 'cup'
  | 'dish'
  | 'jar'
  | 'bottle'
  | 'spoon'
  | 'funnel'
  | 'dropper'
  | 'balloon'
  | 'beaker'
  | 'flask'
  | 'testTube'

/** What an item is made of: decides its look (BENCH-ART §8) and its meniscus. */
export type Surface = 'pet' | 'glass' | 'pp' | 'steel' | 'latex'

export type Pt = readonly [r: number, y: number]

export interface ItemSpec {
  id: ItemId
  name: { en: string; fil: string }
  /** What the size is based on (BENCH-ART §7). */
  reference: string
  surface: Surface
  /** Outer outline from the base centre (r = 0, y = 0) up to the rim, mm, y increasing. */
  outer: readonly Pt[]
  /** Wall and base thickness, mm. */
  wall: number
  base: number
  /** Radius of the rolled or fire-polished rim bead, mm (0 for none). */
  lip: number
  /** Brim-full volume the real item holds, mL (0 for tools that hold nothing). */
  nominalMl: number
  /** How much a pour may fill it to: the fill line, mL. */
  capacityMl: number
  /** Can something be poured into it (it has a pour zone)? */
  receives: boolean
  /** Can it be held and tipped to pour out? */
  pours: boolean
  /** Footprint radius on the tray, for collisions, mm. */
  footprint: number
  /** Non-round items: stretch the round outline across x (spoon bowl), with a handle. */
  stretchX?: number
  handle?: { length: number; width: number; thickness: number }
  /** Bottom is open (funnel stem): nothing collects inside. */
  openBottom?: boolean
}

/**
 * A rounded inside corner from (r0, y0) to (r1, y1): starts flat (along r) and ends
 * upright (along y), like the heel of a cup. n points, not including the start.
 */
function corner(r0: number, y0: number, r1: number, y1: number, n = 3): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = ((i + 1) / n) * (Math.PI / 2)
    return [r0 + (r1 - r0) * Math.sin(t), y0 + (y1 - y0) * (1 - Math.cos(t))] as Pt
  })
}

/**
 * A shoulder or neck: an S-curve that leaves (r0, y0) upright and arrives at (r1, y1)
 * upright (smoothstep in r, even steps in y). n points, not including the start.
 */
function shoulder(r0: number, y0: number, r1: number, y1: number, n = 6): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n
    const s = t * t * (3 - 2 * t)
    return [r0 + (r1 - r0) * s, y0 + (y1 - y0) * t] as Pt
  })
}

/** A dome that leaves (r0, y0) upright and closes on the axis at height y1. */
function dome(r0: number, y0: number, y1: number, n = 5): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + 1) / n) * (Math.PI / 2)
    return [r0 * Math.cos(a), y0 + (y1 - y0) * Math.sin(a)] as Pt
  })
}

/** A base with a small rounded heel: from the axis out to `r`, then up the wall. */
function heel(r: number, bevel: number): Pt[] {
  return [[0, 0], [r - bevel, 0], ...corner(r - bevel, 0, r, bevel)]
}

/** Points along a hemisphere of radius `r` from its bottom (y = 0) to its equator. */
function hemisphere(r: number, n = 6): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * (Math.PI / 2)
    return [r * Math.sin(a), r - r * Math.cos(a)] as Pt
  })
}

const SPECS: ItemSpec[] = [
  {
    id: 'cup',
    name: { en: 'Clear plastic cup', fil: 'Malinaw na plastik na baso' },
    reference: '9 oz PET squat cup: Ø 95.3 mm top, Ø 57.2 mm base, 73 mm high (R95)',
    surface: 'pet',
    outer: [...heel(28.6, 1.2), [47.2, 72.1]],
    wall: 0.4,
    base: 1.2,
    lip: 0.9,
    nominalMl: 320,
    capacityMl: 270,
    receives: true,
    pours: true,
    footprint: 48,
  },
  {
    id: 'dish',
    name: { en: 'Shallow dish', fil: 'Mababaw na pinggan' },
    reference: 'Small saucer or plastic lid: Ø 120 mm, 18 mm deep, Ø 70 mm foot',
    surface: 'glass',
    outer: [...heel(35, 2), ...shoulder(35, 2, 60, 18, 5)],
    wall: 2,
    base: 2,
    lip: 1,
    nominalMl: 110,
    capacityMl: 90,
    receives: true,
    pours: true,
    footprint: 60,
  },
  {
    id: 'jar',
    name: { en: 'Glass jar', fil: 'Garapon na salamin' },
    reference: 'Small jam jar: Ø 68 mm, 90 mm high, Ø 58 mm threaded mouth',
    surface: 'glass',
    outer: [
      ...heel(34, 4),
      [34, 70],
      ...shoulder(34, 70, 29, 80, 5),
      [29, 82],
      [30, 83.5],
      [29, 85],
      [30, 86.5],
      [29, 88],
    ],
    wall: 2.6,
    base: 5,
    lip: 1.4,
    nominalMl: 250,
    capacityMl: 220,
    receives: true,
    pours: true,
    footprint: 35,
  },
  {
    id: 'bottle',
    name: { en: 'Plastic bottle', fil: 'Plastik na bote' },
    reference: '500 mL PET water bottle: Ø 65 mm, 205 mm high, Ø 25 mm neck',
    surface: 'pet',
    outer: [
      ...heel(32.5, 5),
      [32.5, 60],
      [31.2, 66],
      [32.5, 72],
      [32.5, 148],
      ...shoulder(32.5, 148, 13.6, 186, 8),
      [13.6, 189],
      [16.5, 189.6],
      [16.5, 191.4],
      [13.6, 192],
      [13.6, 203.5],
    ],
    wall: 0.45,
    base: 1.6,
    lip: 0.8,
    nominalMl: 540,
    capacityMl: 500,
    receives: true,
    pours: true,
    footprint: 33,
  },
  {
    id: 'spoon',
    name: { en: 'Teaspoon', fil: 'Kutsarita' },
    reference: 'Teaspoon: 135 mm long, 40 × 28 mm bowl, about 5 mL',
    surface: 'steel',
    // The bowl: a shallow cap, stretched to an oval across x.
    outer: hemisphere(14, 6).map(([r, y]) => [r, y * 0.7] as Pt),
    wall: 0.9,
    base: 0.9,
    lip: 0.45,
    nominalMl: 5,
    capacityMl: 4.5,
    receives: false,
    pours: true,
    footprint: 21,
    stretchX: 40 / 28,
    handle: { length: 95, width: 9, thickness: 1.6 },
  },
  {
    id: 'funnel',
    name: { en: 'Funnel', fil: 'Embudo' },
    reference: 'Small kitchen funnel: Ø 75 mm mouth, 85 mm high, Ø 10 mm stem',
    surface: 'pp',
    outer: [[5, 0], [5.2, 29], ...shoulder(5.2, 29, 9, 34, 3), [37.5, 83]],
    wall: 1.2,
    base: 0,
    lip: 1,
    nominalMl: 0,
    capacityMl: 0,
    receives: true,
    pours: false,
    footprint: 38,
    openBottom: true,
  },
  {
    id: 'dropper',
    name: { en: 'Dropper', fil: 'Dropper' },
    reference: '3 mL plastic transfer pipette: 150 mm long, Ø 15 mm bulb',
    surface: 'pp',
    outer: [
      [0, 0],
      [0.9, 0],
      [2.4, 18],
      [3, 30],
      [3, 112],
      ...shoulder(3, 112, 7.5, 126, 4),
      [7.5, 141],
      ...dome(7.5, 141, 150, 5),
    ],
    wall: 0.5,
    base: 0,
    lip: 0,
    nominalMl: 3,
    capacityMl: 3,
    receives: false,
    pours: true,
    footprint: 8,
  },
  {
    id: 'balloon',
    name: { en: 'Balloon', fil: 'Lobo' },
    reference: '9 inch latex balloon, flat: Ø 24 mm body, 55 mm long',
    surface: 'latex',
    // Flat balloon: the rolled neck at the bottom, the body above. `balloonOutline`
    // in profile.ts stretches it as it fills.
    outer: [
      [6.5, 0],
      [7.5, 1.5],
      [6.5, 3],
      [5.5, 14],
      ...shoulder(5.5, 14, 12, 28, 4),
      [12, 42],
      ...dome(12, 42, 55, 5),
    ],
    wall: 0.3,
    base: 0,
    lip: 0,
    nominalMl: 0,
    // Holds the 2 teaspoons of baking soda spooned into it (P8: the balloon lesson).
    capacityMl: 15,
    receives: false,
    pours: false,
    footprint: 12,
  },
  {
    id: 'beaker',
    name: { en: 'Beaker', fil: 'Beaker' },
    reference: '250 mL low-form beaker: Ø 70 mm, 95 mm high',
    surface: 'glass',
    outer: [...heel(35, 2.5), [35, 93.5]],
    wall: 1.5,
    base: 2,
    lip: 1,
    nominalMl: 320,
    capacityMl: 250,
    receives: true,
    pours: true,
    footprint: 36,
  },
  {
    id: 'flask',
    name: { en: 'Erlenmeyer flask', fil: 'Erlenmeyer flask' },
    reference: '250 mL Erlenmeyer flask: Ø 85 mm base, Ø 34 mm neck, 140 mm high',
    surface: 'glass',
    outer: [...heel(42.5, 4), [41.5, 10], [18.6, 99], ...shoulder(18.6, 99, 17, 107, 3), [17, 138]],
    wall: 1.6,
    base: 2.2,
    lip: 1.3,
    nominalMl: 300,
    capacityMl: 250,
    receives: true,
    pours: true,
    footprint: 43,
  },
  {
    id: 'testTube',
    name: { en: 'Test tube', fil: 'Test tube' },
    reference: '16 × 150 mm test tube with a round bottom',
    surface: 'glass',
    outer: [...hemisphere(8, 6), [8, 149]],
    wall: 1,
    base: 1,
    lip: 0.8,
    nominalMl: 23,
    capacityMl: 20,
    receives: true,
    pours: true,
    footprint: 8,
  },
]

export const CATALOG: Readonly<Record<ItemId, ItemSpec>> = Object.fromEntries(
  SPECS.map((s) => [s.id, s]),
) as Record<ItemId, ItemSpec>

export const ITEM_IDS = SPECS.map((s) => s.id)

export const itemSpec = (id: ItemId): ItemSpec => CATALOG[id]

/** Height of the item, rim bead included, mm. */
export function itemHeight(spec: ItemSpec): number {
  const top = spec.outer[spec.outer.length - 1][1]
  return top + spec.lip
}

/** Material ids from `lessons/materials.json` and the catalog item that shows them. */
export const MATERIAL_ITEMS: Readonly<Record<string, ItemId>> = {
  container_clear: 'cup',
  dish: 'dish',
  saucer: 'dish',
  cup: 'cup',
  glass: 'cup',
  jar: 'jar',
  bottle: 'bottle',
  plastic_bottle: 'bottle',
  spoon: 'spoon',
  funnel: 'funnel',
  dropper: 'dropper',
  balloon: 'balloon',
  plastic_bag: 'balloon',
  beaker: 'beaker',
  flask: 'flask',
  test_tube: 'testTube',
}
