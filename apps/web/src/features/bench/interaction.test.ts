import { POUR_TILT_DEG } from '@/lib/gestures'
import { CATALOG, itemHeight } from './catalog'
import {
  heldMiddleY,
  DEG_PER_PX,
  HOLD_STILL_MS,
  TiltGesture,
  COMMIT_MS,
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

describe('PourDrag: the student tips the source (P8-197)', () => {
  const bottle = CATALOG.bottle
  const setup = (request?: (v: string) => boolean | void) => {
    const calls: [string, string, string][] = []
    const misses: [string, number, number][] = []
    const drag = new PourDrag(
      () => [A, B],
      (s, v, via) => {
        calls.push([s, v, via])
        return request?.(v)
      },
      () => bottle,
    )
    drag.onMiss = (s, ms, at) => void misses.push([s, ms, at.x])
    return { calls, drag, misses }
  }

  it('carrying over the cups never tips the source or pours', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: -250, z: 0 }, 0)
    let t = 0
    for (const x of [-200, -100, -20, 0, 20, 55, 110, 0]) {
      drag.move({ x, z: 0 }, (t += 400))
      expect(drag.tilt).toBe(0)
      expect(drag.streaming).toBe(false)
    }
    drag.tick(t + 2000)
    drag.end()
    expect(calls).toEqual([])
  })

  it('tipped past the pour angle over a mouth, it pours once after COMMIT_MS', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: -250, z: 0 }, 0)
    drag.move({ x: 0, z: 0 }, 100)
    drag.setTilt(95, 200)
    expect(drag.streaming).toBe(true)
    expect(drag.target).toBe('A')
    drag.tick(200 + COMMIT_MS - 1)
    expect(calls).toEqual([])
    drag.tick(200 + COMMIT_MS)
    expect(calls).toEqual([['vinegar', 'A', 'tilt']])
    drag.tick(5000)
    drag.end()
    expect(calls).toHaveLength(1)
  })

  it('below the pour angle nothing flows, however long it is held', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: 0, z: 0 }, 0)
    drag.setTilt(POUR_TILT_DEG - 1, 0)
    drag.tick(10_000)
    expect(drag.streaming).toBe(false)
    expect(calls).toEqual([])
  })

  it('a stream swept across a cup does not pour into it; resting in the next one does', () => {
    const { calls, drag } = setup()
    drag.begin('vinegar', { x: -60, z: 0 }, 0)
    drag.setTilt(100, 0)
    let t = 0
    // Swept briskly: under the commit time in A's (wider) zone, then rested in B's.
    for (const x of [-20, 0, 20, 55, 90, 110]) drag.move({ x, z: 0 }, (t += 50))
    drag.tick(t + COMMIT_MS)
    expect(calls.map((c) => c[1])).toEqual(['B'])
  })

  it('cancel before the commit pours nothing; after it, the pour stands (P8-153)', () => {
    const before = setup()
    before.drag.begin('vinegar', { x: 0, z: 0 }, 0)
    before.drag.setTilt(95, 0)
    before.drag.tick(COMMIT_MS - 50)
    before.drag.cancel()
    expect(before.drag.active).toBe(false)
    expect(before.calls).toEqual([])

    const after = setup()
    after.drag.begin('vinegar', { x: 0, z: 0 }, 0)
    after.drag.setTilt(95, 0)
    after.drag.tick(COMMIT_MS)
    after.drag.cancel()
    expect(after.calls).toEqual([['vinegar', 'A', 'tilt']])
  })

  it('tipping back stops the stream', () => {
    const { drag } = setup()
    drag.begin('vinegar', { x: 0, z: 0 }, 0)
    drag.setTilt(95, 0)
    expect(drag.streaming).toBe(true)
    drag.setTilt(30, 10)
    expect(drag.streaming).toBe(false)
    expect(drag.target).toBeNull()
  })

  it('a refused pour stops the stream into that mouth only', () => {
    const { drag } = setup(() => false)
    drag.begin('vinegar', { x: 0, z: 0 }, 0)
    drag.setTilt(95, 0)
    drag.tick(COMMIT_MS)
    expect(drag.streaming).toBe(false)
    drag.move({ x: -150, z: 0 }, COMMIT_MS + 10)
    expect(drag.streaming).toBe(true)
  })

  it('a stream that misses every mouth is reported when it stops', () => {
    const { calls, drag, misses } = setup()
    drag.begin('soap', { x: -200, z: 0 }, 0)
    drag.setTilt(100, 0)
    drag.tick(400)
    expect(misses).toEqual([])
    drag.setTilt(0, 400)
    // Where it fell: below the low side of the lip, not the middle of the mouth.
    const lipX = -200 + mouthRadius(bottle) * Math.abs(Math.cos((100 * Math.PI) / 180))
    expect(misses).toHaveLength(1)
    expect(misses[0][0]).toBe('soap')
    expect(misses[0][1]).toBe(400)
    expect(misses[0][2]).toBeCloseTo(lipX)
    expect(calls).toEqual([])
  })

  it('a missed stream also ends when it reaches a mouth or the hand lets go', () => {
    const { drag, misses } = setup()
    drag.begin('soap', { x: -200, z: 0 }, 0)
    drag.setTilt(100, 0)
    drag.move({ x: 0, z: 0 }, 300)
    expect(misses.map((m) => m.slice(0, 2))).toEqual([['soap', 300]])
    drag.move({ x: -200, z: 0 }, 400)
    drag.end()
    expect(misses).toHaveLength(1) // no time passed off target before the release
  })

  it('carries the source clear of every rim, upright and tipped, with the mouth on the pointer', () => {
    const { drag } = setup()
    const mid = itemHeight(bottle) / 2
    const r = Math.max(...bottle.outer.map((p) => p[0]))
    drag.begin('vinegar', { x: 0, z: 0 }, 0)
    for (const deg of [0, 45, 70, 90, 110, 120]) {
      drag.setTilt(deg, 0)
      const pose = drag.pose()!
      const a = (deg * Math.PI) / 180
      const lowest = pose.y + mid - mid * Math.abs(Math.cos(a)) - r * Math.sin(a)
      expect(lowest).toBeGreaterThanOrEqual(rimY(cup) + 8 - 1e-6)
      // The body is drawn back from the mouth, which stays on the pointer.
      expect(pose.x + pose.dir.x * Math.sin(a) * mid).toBeCloseTo(0, 6)
      expect(drag.spoutPoint().y).toBeGreaterThan(rimY(cup))
    }
  })
})

describe('TiltGesture: hold still, then pull down (P8-198)', () => {
  it('carries while moving and tips only after a rest and a downward pull', () => {
    const g = new TiltGesture()
    g.start(100, 100, 0)
    expect(g.point(140, 100, 50, 0)).toBeNull() // carrying
    expect(g.point(160, 140, 100, 0)).toBeNull() // still carrying: no rest yet
    expect(g.ready(100 + HOLD_STILL_MS - 1)).toBe(false)
    expect(g.ready(100 + HOLD_STILL_MS)).toBe(true)
    const tilt = g.point(160, 190, 100 + HOLD_STILL_MS, 0)
    expect(tilt).toBeCloseTo(50 * DEG_PER_PX)
    expect(g.tilting).toBe(true)
    // Pulling further tips further, up to the limit; pushing up tips back.
    expect(g.point(160, 600, 500, tilt!)).toBe(120)
    expect(g.point(160, 590, 520, 120)).toBeCloseTo(120 - 10 * DEG_PER_PX)
  })

  it('a sideways move after the rest carries and never tips', () => {
    const g = new TiltGesture()
    g.start(0, 0, 0)
    expect(g.point(60, 10, 1000, 0)).toBeNull()
    expect(g.tilting).toBe(false)
  })

  it('back at upright, pulling up carries again', () => {
    const g = new TiltGesture()
    g.start(0, 0, 0)
    const t = g.point(0, 20, 400, 0)!
    expect(g.point(0, -40, 450, t)).toBe(0)
    expect(g.tilting).toBe(false)
    expect(g.point(0, -80, 460, 0)).toBeNull()
  })
})

describe('a tap pour hangs the source clear of the cup (B-194)', () => {
  it('no point of the tilted bottle or jar dips below the rim', () => {
    const rim = rimY(CATALOG.cup)
    for (const item of ['bottle', 'jar'] as const) {
      const spec = CATALOG[item]
      const mid = itemHeight(spec) / 2
      const a = (105 * Math.PI) / 180
      const y = heldMiddleY(spec, 105, rim)
      // Every outline point, on both sides, turned about the middle.
      const low = Math.min(
        ...spec.outer.flatMap(([r, h]) =>
          [r, -r].map((x) => y + x * Math.sin(a) + (h - mid) * Math.cos(a)),
        ),
      )
      expect(low).toBeGreaterThanOrEqual(rim)
    }
  })
})

describe('TiltGesture: the mouth over a cup needs no rest (P8-238)', () => {
  it('tips at once on a downward pull when armed', () => {
    const g = new TiltGesture()
    g.start(100, 100, 0)
    // No rest at all: the first pull already tips.
    expect(g.point(100, 140, 20, 0, true)).toBeCloseTo(40 * DEG_PER_PX)
    expect(g.tilting).toBe(true)
  })

  it('still carries when not armed and not rested', () => {
    const g = new TiltGesture()
    g.start(100, 100, 0)
    expect(g.point(100, 140, 20, 0, false)).toBeNull()
    expect(g.tilting).toBe(false)
  })

  it('armed, a sideways move still carries and never tips', () => {
    const g = new TiltGesture()
    g.start(0, 0, 0)
    expect(g.point(60, 10, 20, 0, true)).toBeNull()
    expect(g.tilting).toBe(false)
  })

  it('is ready to tip over a cup without waiting', () => {
    const g = new TiltGesture()
    g.start(0, 0, 0)
    expect(g.ready(10)).toBe(false)
    expect(g.ready(10, true)).toBe(true)
  })
})

describe('PourDrag.mouthOver: only the mouth must be over a cup (P8-238)', () => {
  const make = () =>
    new PourDrag(
      () => [A, B],
      () => true,
      () => CATALOG.bottle,
    )

  it('is true with the mouth over a cup and false beside it', () => {
    const d = make()
    d.begin('bottle', { x: 300, z: 0 })
    expect(d.mouthOver).toBe(false)
    d.move({ x: 5, z: 0 })
    expect(d.mouthOver).toBe(true)
    d.move({ x: -(pourZone(A).radius + 120), z: 0 })
    expect(d.mouthOver).toBe(false)
  })

  it('is false when nothing is held', () => {
    expect(make().mouthOver).toBe(false)
  })
})
