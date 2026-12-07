/**
 * Synthetic training scenes (P8-141, docs/plans/detection-data.md §3): a seeded random
 * table, light, camera and set of bench items, so the same seed always draws the same
 * picture. Pure (no three.js), so the scene and its boxes can be tested.
 */
import { CATALOG, type ItemId } from '@/features/bench/catalog'

/** The items the detector should learn from the bench (they map in ml/label_map.yaml). */
export const SYNTH_ITEMS: ItemId[] = [
  'cup',
  'beaker',
  'flask',
  'bottle',
  'jar',
  'spoon',
  'testTube',
  'dropper',
]

export interface SynthItem {
  item: ItemId
  /** Place on the table, mm. */
  x: number
  z: number
  /** Turn about its axis, radians. */
  turn: number
  liquid: [number, number, number] | null
  fill: number
}

export interface SynthScene {
  seed: number
  items: SynthItem[]
  table: [number, number, number]
  background: [number, number, number]
  light: number
  /** Camera: distance (mm), height angle and side angle (radians). */
  camera: { dist: number; elev: number; azim: number }
}

/** mulberry32: a small seeded random generator. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Look-alike pairs drawn more often: they are what the detector confuses. */
const PAIRS: ItemId[][] = [
  ['cup', 'beaker'],
  ['bottle', 'flask'],
]

export function makeScene(seed: number): SynthScene {
  const r = rng(seed)
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
  const n = 1 + Math.floor(r() * 6)
  const kinds: ItemId[] = r() < 0.4 ? [...pick(PAIRS)] : []
  while (kinds.length < n) kinds.push(pick(SYNTH_ITEMS))
  // Places on a 520 × 300 mm area, apart by their footprints (a few overlap from the camera).
  const items: SynthItem[] = []
  for (const item of kinds) {
    const rr = Math.max(CATALOG[item].footprint, 20)
    for (let tries = 0; tries < 30; tries++) {
      const x = (r() - 0.5) * 520
      const z = (r() - 0.5) * 300
      if (
        items.every(
          (o) => Math.hypot(o.x - x, o.z - z) > rr + Math.max(CATALOG[o.item].footprint, 20) + 4,
        )
      ) {
        const holds = CATALOG[item].capacityMl > 0
        items.push({
          item,
          x,
          z,
          turn: r() * Math.PI * 2,
          liquid:
            holds && r() < 0.6
              ? [Math.floor(r() * 255), Math.floor(r() * 255), Math.floor(r() * 255)]
              : null,
          fill: 0.15 + r() * 0.75,
        })
        break
      }
    }
  }
  const grey = 90 + Math.floor(r() * 150)
  const wood: [number, number, number] = [
    150 + Math.floor(r() * 80),
    110 + Math.floor(r() * 60),
    70 + Math.floor(r() * 50),
  ]
  return {
    seed,
    items,
    table: r() < 0.5 ? [grey, grey, grey] : wood,
    background: [Math.floor(r() * 255), Math.floor(r() * 255), Math.floor(r() * 255)],
    light: 0.35 + r() * 1.3,
    camera: { dist: 550 + r() * 450, elev: 0.25 + r() * 0.75, azim: (r() - 0.5) * 1.2 },
  }
}

/** A box from projected points (pixels), clipped to the image; null when off-screen. */
export function boxFromPoints(
  pts: readonly { x: number; y: number }[],
  w: number,
  h: number,
): { x1: number; y1: number; x2: number; y2: number } | null {
  if (!pts.length) return null
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  for (const p of pts) {
    x1 = Math.min(x1, p.x)
    y1 = Math.min(y1, p.y)
    x2 = Math.max(x2, p.x)
    y2 = Math.max(y2, p.y)
  }
  x1 = Math.max(0, x1)
  y1 = Math.max(0, y1)
  x2 = Math.min(w, x2)
  y2 = Math.min(h, y2)
  return x2 - x1 >= 4 && y2 - y1 >= 4 ? { x1, y1, x2, y2 } : null
}
