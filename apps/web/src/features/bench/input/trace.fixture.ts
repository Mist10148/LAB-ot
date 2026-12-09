/**
 * SYNTHETIC hand traces (P8-279), made in code from `hand.fixture.ts` poses, with the
 * faults the task expects real hands to have: jitter, single dropped frames, a pinch that
 * flickers open for two or three frames, fingers that curl while pinching (which the old
 * fist test read as a fist), a mirrored left hand, and a hand that leaves the picture.
 *
 * They are not recordings. Real traces from the recorder (`?handrec=1`) go in
 * `traces/*.json` once approved, and the replay test runs those too.
 */
import { pose, type PoseOptions } from './hand.fixture'
import type { Pt } from './hand'
import type { HandTrace, Scenario } from './trace'

type Frame = (PoseOptions & { gap?: number; curl?: boolean }) | null

const FRAME_MS = 33
const bottle: Pt = { x: 0.4, y: 0.72 }
const cups: Pt = { x: 0.78, y: 0.72 }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

/** A pose with the thumb tip `gap` palms from the index tip (0 = a full pinch). */
function shaped(f: Exclude<Frame, null>, left: boolean): [number, number, number][] {
  const p = pose({ ...f, fist: f.fist || f.curl })
  if (f.gap !== undefined) {
    const palm = Math.hypot(p[9].x - p[0].x, p[9].y - p[0].y)
    p[4] = { x: p[8].x - f.gap * palm * 0.7, y: p[8].y + f.gap * palm * 0.7 }
  } else if (f.curl && f.pinch) {
    // Fingers curled while pinching: the thumb stays on the curled index tip.
    p[4] = { x: p[8].x - 0.004, y: p[8].y + 0.004 }
  }
  const wrist = p[0]
  return p.map((q) => [left ? 2 * wrist.x - q.x : q.x, q.y, 0])
}

function seq(...parts: Frame[][]): Frame[] {
  return parts.flat()
}
const hold = (n: number, f: Frame) => range(n).map(() => f)
const move = (n: number, from: Pt, to: Pt, extra: PoseOptions & { gap?: number } = {}) =>
  range(n).map((i) => ({
    ...extra,
    at: { x: lerp(from.x, to.x, i / (n - 1)), y: lerp(from.y, to.y, i / (n - 1)) },
  }))
const roll = (n: number, from: number, to: number, at: Pt, sign = 1) =>
  range(n).map((i) => ({ pinch: true, at, roll: sign * lerp(from, to, i / (n - 1)) }))

/** Pick up the bottle and carry it over the cups: the start of every scenario. */
const pickUp = (extra: PoseOptions = {}) =>
  seq(
    hold(10, { at: bottle, ...extra }),
    hold(8, { at: bottle, pinch: true, ...extra }),
    move(30, bottle, cups, { pinch: true, ...extra }),
  )
const letGo = hold(15, { at: cups })

const scripts: Record<Scenario, Frame[]> = {
  'pinch-carry-release': seq(pickUp(), hold(10, { at: cups, pinch: true }), letGo),
  'slow-pour': seq(
    pickUp(),
    roll(60, 0, 100, cups),
    hold(20, { at: cups, pinch: true, roll: 100 }),
    roll(20, 100, 0, cups),
    letGo,
  ),
  // A quick pour, with the other fingers curling in as people do when they pinch hard.
  'fast-pour': seq(
    pickUp(),
    range(8).map((i) => ({ pinch: true, curl: i > 2, at: cups, roll: lerp(0, 100, i / 7) })),
    hold(15, { at: cups, pinch: true, curl: true, roll: 100 }),
    letGo,
  ),
  fist: seq(pickUp(), hold(5, { at: cups, pinch: true }), hold(10, { at: cups, fist: true })),
  'hand-leaves': seq(pickUp(), hold(5, { at: cups, pinch: true }), hold(20, null)),
  // Dim light: more jitter, single lost frames and a pinch that opens for 2–3 frames.
  'low-light': seq(
    pickUp(),
    roll(60, 0, 100, cups),
    hold(20, { at: cups, pinch: true, roll: 100 }),
    letGo,
  ),
  'left-hand': seq(
    pickUp(),
    roll(60, 0, 100, cups, -1),
    hold(20, { at: cups, pinch: true, roll: -100 }),
    letGo,
  ),
}

/** A deterministic synthetic trace for each scenario. */
export function syntheticTrace(scenario: Scenario): HandTrace {
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const dim = scenario === 'low-light'
  const left = scenario === 'left-hand'
  const script = scripts[scenario]
  const carryStart = 18
  const frames: HandTrace['frames'] = []
  let flicker = 0
  script.forEach((f, i) => {
    const t = i * FRAME_MS
    if (!f) return void frames.push({ t, lm: null })
    let frame: Exclude<Frame, null> = { ...f, jitter: { size: dim ? 0.004 : 0.0015, seed: i + 1 } }
    if (dim && i > carryStart && f.pinch) {
      if (flicker === 0 && rnd() < 0.08) flicker = 2 + Math.round(rnd())
      if (flicker > 0) {
        flicker--
        frame = { ...frame, pinch: false, gap: 0.38 + rnd() * 0.06 }
      }
      if (rnd() < 0.06) return void frames.push({ t, lm: null })
    }
    frames.push({ t, lm: shaped(frame, left) })
  })
  return {
    v: 1,
    scenario,
    hand: left ? 'Left' : 'Right',
    source: 'synthetic',
    w: 640,
    h: 480,
    note: 'synthetic, made in code (trace.fixture.ts)',
    frames,
  }
}
