// Hand mode logic (P8-178), tested with synthetic poses (hand.fixture.ts), not recordings.
import { describe, expect, it } from 'vitest'
import {
  angleDiff,
  imageToStage,
  judgeSpeed,
  HandMachine,
  isFist,
  HAND_TUNING,
  PinchGate,
  pinchRatio,
  PointSmoother,
  rollDeg,
  type HandView,
  type Pt,
} from './hand'
import { MAX_TILT_DEG } from '../interaction'
import { pose, type PoseOptions } from './hand.fixture'
import { POUR_TILT_DEG, type BenchIntent } from './intents'

describe('hand measures', () => {
  it('pinch ratio: open well above the off edge, pinched well below the on edge', () => {
    expect(pinchRatio(pose())).toBeGreaterThan(0.35)
    expect(pinchRatio(pose({ pinch: true }))).toBeLessThan(0.25)
  })
  it('the pinch ratio does not change with distance from the camera', () => {
    const near = pose({ pinch: true }).map((p) => ({ x: p.x * 2, y: p.y * 2 }))
    expect(pinchRatio(near)).toBeCloseTo(pinchRatio(pose({ pinch: true })), 6)
  })
  it('measures the same hand correctly in wide and tall camera frames', () => {
    const hand = pose({ pinch: true, roll: 40 })
    for (const aspect of [16 / 9, 9 / 16]) {
      const normalized = hand.map((p) => ({ ...p, x: p.x / aspect }))
      expect(pinchRatio(normalized, aspect)).toBeCloseTo(pinchRatio(hand), 6)
      expect(rollDeg(normalized, aspect)).toBeCloseTo(rollDeg(hand), 6)
      expect(isFist(normalized, true, aspect)).toBe(isFist(hand, true))
    }
  })
  it('a fist is a fist; an open or pinching hand is not', () => {
    expect(isFist(pose({ fist: true }))).toBe(true)
    expect(isFist(pose())).toBe(false)
    expect(isFist(pose({ pinch: true }))).toBe(false)
  })
  it('roll follows the turn of the hand', () => {
    for (const r of [-70, 0, 30, 90])
      expect(angleDiff(rollDeg(pose({ roll: r })), rollDeg(pose()))).toBeCloseTo(r, 6)
  })
  it('angleDiff wraps across ±180', () => {
    expect(angleDiff(170, -170)).toBeCloseTo(-20)
    expect(angleDiff(-170, 170)).toBeCloseTo(20)
    expect(angleDiff(10, 10)).toBe(0)
  })
})

describe('PinchGate', () => {
  it('turns on and off only after two frames past the far edge', () => {
    const g = new PinchGate()
    expect(g.update(0.1)).toBe(false)
    expect(g.update(0.1)).toBe(true)
    // Between the edges keeps the state; one open frame does not drop it.
    expect(g.update(0.3)).toBe(true)
    expect(g.update(0.5)).toBe(true)
    expect(g.update(0.2)).toBe(true)
    expect(g.update(0.5)).toBe(true)
    expect(g.update(0.5)).toBe(false)
  })
})

describe('PointSmoother', () => {
  it('steadies a jittery still hand', () => {
    const s = new PointSmoother()
    const raw: Pt[] = []
    const out: Pt[] = []
    for (let i = 0; i < 60; i++) {
      const p = pose({ jitter: { size: 0.01, seed: i + 1 } })[8]
      raw.push(p)
      out.push(s.filter(p, i * 33))
    }
    const spread = (ps: Pt[]) => Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x))
    expect(spread(out.slice(10))).toBeLessThan(spread(raw.slice(10)) / 2)
  })
})

/** A bench with one source, the jar, on the left half of the picture. */
function machine() {
  return new HandMachine({
    pick: (p) => (p.x < 0.5 ? 'jar' : null),
    toBench: (p) => ({ x: Math.round(p.x * 100), z: Math.round(p.y * 100) }),
  })
}

function run(m: HandMachine, frames: (PoseOptions | null)[]) {
  const intents: BenchIntent[] = []
  let view: HandView | undefined
  for (const f of frames) {
    const r = m.step(f ? pose(f) : null, (clock += 33))
    intents.push(...r.intents)
    view = r.view
  }
  return { intents, view: view!, types: intents.map((x) => x.type) }
}
let clock = 0

const overJar: Pt = { x: 0.45, y: 0.7 }
const overCups: Pt = { x: 0.8, y: 0.7 }

describe('HandMachine (P8-178)', () => {
  it('can grab a source by moving an already closed pinch onto it when enabled', () => {
    let hit = false
    const m = new HandMachine({
      pick: () => (hit ? 'jar' : null),
      toBench: (p) => ({ x: p.x, z: p.y }),
      grabWhilePinched: true,
    })
    expect(run(m, Array(3).fill({ at: overJar, pinch: true })).view.phase).toBe('idle')
    hit = true
    const grabbed = run(m, [{ at: overJar, pinch: true }])
    expect(grabbed.intents).toMatchObject([{ type: 'carry', sourceId: 'jar' }])
    expect(grabbed.view.phase).toBe('grabbed')
  })
  it('hovers over a source, then a pinch picks it up', () => {
    const m = machine()
    expect(run(m, [{ at: overJar }]).view.phase).toBe('hover')
    const r = run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    expect(r.types).toEqual(['carry'])
    expect(r.intents[0]).toMatchObject({ type: 'carry', sourceId: 'jar' })
    expect(r.view.phase).toBe('grabbed')
  })
  it('a pinch over nothing picks nothing up', () => {
    const r = run(machine(), [
      { at: overCups, pinch: true },
      { at: overCups, pinch: true },
      { at: overCups, pinch: true },
    ])
    expect(r.types).toEqual([])
    expect(r.view.phase).toBe('idle')
  })
  it('carries, sends the wrist tilt as it changes, and lets go on an open hand', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const r = run(m, [
      { at: overCups, pinch: true },
      { at: overCups, pinch: true, roll: POUR_TILT_DEG + 10 },
      { at: overCups, pinch: true, roll: POUR_TILT_DEG + 20 },
      // The pinch must stay open for a few frames, so one flicker does not drop it (P8-281).
      ...Array<PoseOptions>(HAND_TUNING.releaseFrames).fill({ at: overCups }),
    ])
    const tilts = r.intents.flatMap((i) => (i.type === 'tilt' ? [i.deg] : []))
    expect(tilts.length).toBeGreaterThanOrEqual(2)
    // A wrist at the hand's pour angle tips the source to the bench's.
    expect(tilts[0]).toBeCloseTo(Math.min(MAX_TILT_DEG, POUR_TILT_DEG + 10))
    expect(r.types.at(-1)).toBe('release')
    expect(r.types.filter((t) => t === 'move').length).toBeGreaterThanOrEqual(3)
    expect(r.view.phase).toBe('idle')
  })
  it('counts the roll from the angle at the grab', () => {
    const m = machine()
    // Turned 40°, the pinch point sits further right: start further left over the jar.
    const left = { x: 0.3, y: 0.7 }
    run(m, [
      { at: left, pinch: true, roll: 40 },
      { at: left, pinch: true, roll: 40 },
    ])
    // Held at 40° from the start: upright, no pour.
    const still = run(m, [{ at: overCups, pinch: true, roll: 40 }])
    expect(still.types).toEqual(['move'])
    expect(still.view.tiltDeg).toBeCloseTo(0, 6)
  })
  it('rolling back tips it back, and a held wrist sends nothing new', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const r = run(m, [
      { at: overCups, pinch: true, roll: 60 },
      { at: overCups, pinch: true, roll: 60.5 },
      { at: overCups, pinch: true, roll: 0 },
      { at: overCups, pinch: true, roll: 60 },
    ])
    const tilts = r.intents.flatMap((i) => (i.type === 'tilt' ? [i.deg] : []))
    expect(tilts).toHaveLength(3)
    ;[60, 0, 60].forEach((d, i) => expect(tilts[i]).toBeCloseTo(d, 3))
  })
  it('a fist puts the bottle back without pouring', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const r = run(m, [{ at: overCups, fist: true }])
    expect(r.types).toEqual(['cancel'])
  })
  it('a lost hand puts the bottle back after a few frames, and asks for a hand', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const short = run(m, Array(HAND_TUNING.lostFrames - 2).fill(null))
    expect(short.types).toEqual([])
    const long = run(m, [null, null])
    expect(long.types).toEqual(['cancel'])
    expect(long.view).toMatchObject({
      phase: 'idle',
      cursor: null,
      coach: 'showHand',
      dropped: 'lost',
    })
  })
  it('places the cursor at the returning hand after a tracking loss', () => {
    const m = machine()
    run(m, [{ at: overJar }])
    run(m, Array(HAND_TUNING.lostFrames).fill(null))
    const returned = run(m, [{ at: overCups, pinch: true }]).view.cursor!
    const landmarks = pose({ at: overCups, pinch: true })
    expect(returned.x).toBeCloseTo((landmarks[4].x + landmarks[8].x) / 2, 6)
    expect(returned.y).toBeCloseTo((landmarks[4].y + landmarks[8].y) / 2, 6)
  })
  it('one open frame in the middle of a carry does not drop it (P8-281)', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const r = run(m, [
      { at: overCups, pinch: true },
      { at: overCups },
      { at: overCups },
      { at: overCups, pinch: true },
    ])
    expect(r.types).not.toContain('release')
    expect(r.view.phase).toBe('grabbed')
  })
  it('says why it was put down: opened, or a fist (P8-282)', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const fist = run(m, [{ at: overCups, fist: true }])
    expect(fist.view.dropped).toBe('fist')
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    const open = run(m, Array<PoseOptions>(HAND_TUNING.releaseFrames).fill({ at: overCups }))
    expect(open.view.dropped).toBe('opened')
    expect(run(m, [{ at: overCups }]).view.dropped).toBeUndefined()
  })
  it('reports how closed the pinch is, for the ring on the cursor', () => {
    const m = machine()
    expect(run(m, [{ at: overCups }]).view.pinch).toBeLessThan(0.2)
    expect(run(m, [{ at: overCups, pinch: true }]).view.pinch).toBe(1)
  })
  it('reset cancels a carry and forgets the hand', () => {
    const m = machine()
    run(m, [
      { at: overJar, pinch: true },
      { at: overJar, pinch: true },
    ])
    expect(m.reset()).toEqual([{ type: 'cancel' }])
    expect(m.reset()).toEqual([])
  })
})

describe('imageToStage', () => {
  it('mirrors the front camera and stretches the middle of the picture', () => {
    expect(imageToStage({ x: 0.5, y: 0.5 })).toEqual({ x: 0.5, y: 0.5 })
    expect(imageToStage({ x: 0.15, y: 0.15 })).toEqual({ x: 1, y: 0 })
    expect(imageToStage({ x: 0.85, y: 0.85 })).toEqual({ x: 0, y: 1 })
    expect(imageToStage({ x: 0, y: 1 })).toEqual({ x: 1, y: 1 })
    expect(imageToStage({ x: 0.15, y: 0.5 }, false).x).toBe(0)
  })
})

describe('judgeSpeed (fps watchdog)', () => {
  const frames = (fps: number, ms: number, seconds = 4) =>
    Array.from({ length: fps * seconds }, (_, i) => ({ t: (i * 1000) / fps, ms }))
  it('waits for three seconds of frames', () => {
    expect(judgeSpeed([], 0)).toBe('wait')
    expect(judgeSpeed(frames(30, 20, 2), 2000)).toBe('wait')
  })
  it('30 fps with quick frames is fine', () => {
    expect(judgeSpeed(frames(30, 20), 4000)).toBe('ok')
  })
  it('under 12 fps, or frames over 80 ms, is too slow', () => {
    expect(judgeSpeed(frames(8, 20), 4000)).toBe('slow')
    expect(judgeSpeed(frames(20, 95), 4000)).toBe('slow')
  })
})
