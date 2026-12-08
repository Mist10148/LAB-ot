/**
 * Synthetic hand poses for the Hand mode tests (P8-178). These are NOT recorded from a
 * camera: they are 21 landmarks laid out like MediaPipe's hand model (a right hand, palm
 * to the camera, image coordinates 0–1), then pinched, curled, rolled and moved. They test
 * the logic in hand.ts; how real hands and real cameras behave is checked on phones
 * (docs/plans/bench-ux-research.md, Manual QA).
 */
import type { Pt } from './hand'

/** An open right hand, wrist at the origin, about 0.19 tall. */
const OPEN: readonly [number, number][] = [
  [0, 0], // 0 wrist
  [-0.03, -0.02],
  [-0.05, -0.04],
  [-0.065, -0.06],
  [-0.075, -0.08], // 1–4 thumb
  [-0.025, -0.09],
  [-0.027, -0.13],
  [-0.028, -0.155],
  [-0.029, -0.175], // 5–8 index
  [0, -0.095],
  [0, -0.14],
  [0, -0.165],
  [0, -0.185], // 9–12 middle
  [0.02, -0.09],
  [0.022, -0.13],
  [0.023, -0.15],
  [0.024, -0.17], // 13–16 ring
  [0.04, -0.08],
  [0.045, -0.11],
  [0.047, -0.125],
  [0.05, -0.14], // 17–20 pinky
]

export interface PoseOptions {
  /** Thumb tip on the index tip. */
  pinch?: boolean
  /** Four fingers curled into the palm. */
  fist?: boolean
  /** Turn the whole hand about the wrist, degrees. */
  roll?: number
  /** Where the wrist is in the picture. */
  at?: Pt
  /** Deterministic jitter, image units (a seed picks the pattern). */
  jitter?: { size: number; seed: number }
}

export function pose(o: PoseOptions = {}): Pt[] {
  const pts = OPEN.map(([x, y]) => ({ x, y }))
  if (o.pinch) pts[4] = { x: pts[8].x - 0.004, y: pts[8].y + 0.004 }
  if (o.fist)
    for (const tip of [8, 12, 16, 20])
      pts[tip] = { x: pts[tip - 2].x * 0.4, y: pts[tip - 2].y * 0.4 }
  const a = ((o.roll ?? 0) * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const at = o.at ?? { x: 0.5, y: 0.7 }
  let seed = o.jitter?.seed ?? 1
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return (seed / 2147483647 - 0.5) * 2 * (o.jitter?.size ?? 0)
  }
  return pts.map((p) => ({
    x: at.x + p.x * c - p.y * s + rnd(),
    y: at.y + p.x * s + p.y * c + rnd(),
  }))
}
