import { POUR_TILT_DEG } from '@/lib/gestures'
import { CATALOG } from './catalog'
import {
  fillState,
  inPourZone,
  leanTowards,
  PourDrag,
  pourZone,
  reachOf,
  resolvePourTarget,
  separate,
  SNAP_MM,
  type Target,
} from './interaction'
import { mouthRadius, rimY } from './profile'

const cup = CATALOG.cup
const A: Target = { id: 'A', x: 0, z: 0, spec: cup }
const B: Target = { id: 'B', x: 110, z: 0, spec: cup }
const above = rimY(cup) + 20

describe('pour zones (P8-29)', () => {
  it('is a cylinder above the rim, the mouth plus a snap', () => {
    const z = pourZone(A)
    expect(z.radius).toBeCloseTo(mouthRadius(cup) + SNAP_MM)
    expect(inPourZone({ x: z.radius - 1, y: above, z: 0 }, A)).toBe(true)
    expect(inPourZone({ x: z.radius + 1, y: above, z: 0 }, A)).toBe(false)
    expect(inPourZone({ x: 0, y: rimY(cup) - 5, z: 0 }, A)).toBe(false) // below the rim
    expect(inPourZone({ x: 0, y: z.top + 1, z: 0 }, A)).toBe(false)
  })

  it('pours only when tipped past the threshold', () => {
    const p = { x: 10, y: above, z: 0 }
    expect(resolvePourTarget(p, POUR_TILT_DEG - 1, [A, B])).toBeNull()
    expect(resolvePourTarget(p, POUR_TILT_DEG, [A, B])?.id).toBe('A')
  })

  it('snaps a near miss to the middle of the mouth, and picks the nearer of two zones', () => {
    const near = resolvePourTarget({ x: mouthRadius(cup) + 5, y: above, z: 0 }, 90, [A])
    expect(near).toEqual({ id: 'A', landing: { x: 0, y: rimY(cup), z: 0 } })
    const both = [A, { ...B, x: 100 }]
    expect(resolvePourTarget({ x: 52, y: above, z: 0 }, 90, both)?.id).toBe('B')
  })

  it('leans more the closer the spout gets, reaching the pour angle at the zone edge', () => {
    const edge = pourZone(A).radius
    expect(leanTowards({ x: reachOf(A) + 1, z: 0 }, [A]).tilt).toBe(0)
    expect(leanTowards({ x: edge, z: 0 }, [A]).tilt).toBeCloseTo(POUR_TILT_DEG, 0)
    expect(leanTowards({ x: 5, z: 0 }, [A]).tilt).toBeGreaterThan(POUR_TILT_DEG)
  })
})

describe('levels and overflow (P8-29)', () => {
  it('knows when the next pour would overflow', () => {
    expect(fillState(50, 270, 5)).toEqual({ fraction: 50 / 270, full: false })
    expect(fillState(268, 270, 5).full).toBe(true)
    expect(fillState(270, 270).full).toBe(true)
  })
})

describe('collisions (P8-29)', () => {
  const tray = { width: 600, depth: 340 }

  it('pushes overlapping items apart and keeps them on the tray', () => {
    const out = separate(
      [
        { id: 'a', x: 0, z: 0, r: 48 },
        { id: 'b', x: 10, z: 0, r: 48 },
        { id: 'c', x: 290, z: 160, r: 33 },
      ],
      tray,
    )
    const [a, b, c] = out
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(96 - 0.01)
    expect(c.x + c.r).toBeLessThanOrEqual(300 + 1e-9)
    expect(c.z + c.r).toBeLessThanOrEqual(170 + 1e-9)
  })

  it('never moves a held item; the others make room', () => {
    const out = separate(
      [
        { id: 'held', x: 0, z: 0, r: 33 },
        { id: 'cup', x: 5, z: 0, r: 48 },
      ],
      tray,
      'held',
    )
    expect(out[0]).toMatchObject({ x: 0, z: 0 })
    expect(out[1].x).toBeGreaterThan(80)
  })
})

describe('PourDrag (P8-29)', () => {
  const setup = () => {
    const calls: [string, string, string][] = []
    const drag = new PourDrag(
      () => [A, B],
      (s, v, via) => calls.push([s, v, via]),
      () => 205,
      0,
    )
    return { calls, drag }
  }

  it('a quick drag onto a cup pours into it instead of knocking it over (B-172)', () => {
    const { calls, drag } = setup()
    const knocks: string[] = []
    drag.knocks = {
      standing: () => [A, B].map((t) => ({ id: t.id, x: t.x, z: t.z, r: t.spec.footprint })),
      radius: () => 33,
      onKnock: (id, kind) => void knocks.push(`${id}:${kind}`),
    }
    drag.begin('vinegar', { x: -250, z: 0 })
    // Three big jumps, as a fast hand (or Playwright's three-step move) makes them.
    for (const [x, t] of [
      [-170, 1000],
      [-90, 1016],
      [0, 1032],
    ])
      drag.move({ x, z: 0 }, t)
    drag.end()
    expect(knocks).toEqual([])
    expect(calls.map((c) => c[1])).toContain('A')
  })

  it('a quick drag that passes on over a cup still knocks it', () => {
    const { drag } = setup()
    const knocks: string[] = []
    drag.knocks = {
      standing: () => [A, B].map((t) => ({ id: t.id, x: t.x, z: t.z, r: t.spec.footprint })),
      radius: () => 33,
      onKnock: (id, kind) => void knocks.push(`${id}:${kind}`),
    }
    drag.begin('vinegar', { x: -250, z: 0 })
    for (const [x, t] of [
      [-170, 1000],
      [-90, 1016],
      [0, 1032],
      [90, 1048],
      [250, 1064],
    ])
      drag.move({ x, z: x > 200 ? 150 : 0 }, t)
    drag.end()
    expect(knocks).toContain('A:tip')
  })

  it('cancel drops the drag with no pour, even over a cup (B-142)', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: -250, z: 100 })
    drag.move({ x: 0, z: 0 })
    drag.cancel()
    expect(drag.active).toBe(false)
    drag.end()
    expect(calls).toEqual([])
  })

  it('pours once as the spout tips into a cup, and not again for the same cup', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: -250, z: 100 })
    for (const x of [-200, -150, -100, -60, -30, 0, 10, 0]) drag.move({ x, z: 0 })
    expect(calls).toEqual([])
    drag.end()
    expect(calls).toEqual([['vinegar', 'A', 'tilt']])
  })

  it('pours into each cup it tips over in one drag', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: -200, z: 0 })
    for (const x of [-100, 0, 55, 110]) drag.move({ x, z: 0 })
    drag.end()
    expect(calls.map((c) => c[1])).toEqual(['A', 'B'])
  })

  it('pours a near miss on release, and nothing when let go far away', () => {
    const near = setup()
    near.drag.begin('soap', { x: -300, z: 0 })
    near.drag.move({ x: -(pourZone(A).radius + 4), z: 0 })
    expect(near.calls).toEqual([])
    near.drag.end()
    expect(near.calls).toEqual([['soap', 'A', 'drag']])

    const far = setup()
    far.drag.begin('soap', { x: -300, z: 0 })
    far.drag.move({ x: -260, z: 0 })
    far.drag.end()
    expect(far.calls).toEqual([])
  })

  it('draws the body back from the spout and lifts it above the rims', () => {
    const { drag } = setup()
    drag.begin('vinegar', { x: -200, z: 0 })
    drag.move({ x: -10, z: 0 })
    const pose = drag.pose()!
    expect(pose.x).toBeLessThan(-10) // the body is on the hand's side of the spout
    expect(pose.tilt).toBeGreaterThan(POUR_TILT_DEG)
    const spoutY = pose.y + 102.5 + Math.cos((pose.tilt * Math.PI) / 180) * 102.5
    expect(spoutY).toBeGreaterThan(rimY(cup))
  })

  it('pours only after the spout rests over a mouth, so passing over a cup does not pour', () => {
    vi.useFakeTimers()
    const calls: string[] = []
    const drag = new PourDrag(
      () => [A, B],
      (_s, v) => calls.push(v),
      () => 205,
    )
    drag.begin('vinegar', { x: -200, z: 0 })
    for (const x of [-100, 0, 55, 110]) drag.move({ x, z: 0 }) // passes A on the way to B
    expect(calls).toEqual([])
    vi.advanceTimersByTime(300)
    expect(calls).toEqual([])
    drag.end()
    expect(calls).toEqual(['B'])
    vi.useRealTimers()
  })

  it('cancels a completed dwell without committing a pour', () => {
    vi.useFakeTimers()
    const calls: string[] = []
    const drag = new PourDrag(
      () => [A],
      (_s, v) => calls.push(v),
      () => 205,
    )
    drag.begin('vinegar', { x: -200, z: 0 })
    drag.move({ x: 0, z: 0 })
    vi.advanceTimersByTime(300)
    drag.cancel()
    expect(calls).toEqual([])
    vi.useRealTimers()
  })
})
