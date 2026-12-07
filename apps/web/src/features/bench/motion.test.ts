import { CATALOG } from './catalog'
import {
  contacts,
  FALL_MS,
  isMoving,
  KNOCK_COOLDOWN_MS,
  knockKind,
  knocksAt,
  landOnTray,
  lyingSpot,
  poseAt,
  retainedMl,
  retainedShare,
  SpeedTracker,
  TIP_MM_S,
  TIPPED_DEG,
  WOBBLE_MM_S,
  WOBBLE_MS,
  wobbleAngle,
} from './motion'
import { leanLift, lowestPoint, restTilt } from './restPose'

describe('knock thresholds (Job D)', () => {
  it('does nothing below the wobble speed, wobbles between, tips at the tip speed', () => {
    expect(knockKind(0)).toBe('none')
    expect(knockKind(WOBBLE_MM_S - 1)).toBe('none')
    expect(knockKind(WOBBLE_MM_S)).toBe('wobble')
    expect(knockKind(TIP_MM_S - 1)).toBe('wobble')
    expect(knockKind(TIP_MM_S)).toBe('tip')
    expect(knockKind(Number.NaN)).toBe('none')
  })

  it('measures speed and heading from recent drag samples only', () => {
    const s = new SpeedTracker(90)
    s.add(0, 0, 0)
    s.add(50, 0, 50) // 1000 mm/s to the right
    expect(s.velocity().speed).toBeCloseTo(1000)
    expect(s.velocity().dir).toEqual({ x: 1, z: 0 })
    // A pause: the old fast samples drop out of the window.
    s.add(50, 0, 400)
    s.add(51, 0, 450)
    expect(s.velocity().speed).toBeLessThan(WOBBLE_MM_S)
  })

  it('has no speed without two samples at different times', () => {
    const s = new SpeedTracker()
    expect(s.velocity().speed).toBe(0)
    s.add(10, 10, 5)
    expect(s.velocity().speed).toBe(0)
  })

  it('only hits items the held footprint touches', () => {
    const standing = [
      { id: 'A', x: 0, z: 0, r: 40 },
      { id: 'B', x: 200, z: 0, r: 40 },
    ]
    expect(contacts({ x: 50, z: 0, r: 20 }, standing)).toEqual(['A'])
    expect(contacts({ x: 100, z: 0, r: 20 }, standing)).toEqual([])
  })

  it('tips the hit item the way the dragged item was moving, once per cool-down', () => {
    const last = new Map<string, number>()
    const standing = [{ id: 'A', x: 0, z: 0, r: 40 }]
    const fast = { speed: TIP_MM_S + 100, dir: { x: 0, z: -1 } }
    expect(knocksAt({ x: 10, z: 10, r: 20 }, fast, standing, 1000, last)).toEqual([
      { id: 'A', kind: 'tip', dir: { x: 0, z: -1 } },
    ])
    expect(knocksAt({ x: 10, z: 10, r: 20 }, fast, standing, 1100, last)).toEqual([])
    expect(
      knocksAt({ x: 10, z: 10, r: 20 }, fast, standing, 1000 + KNOCK_COOLDOWN_MS, last),
    ).toHaveLength(1)
  })

  it('a slow drag over a cup (pouring) never knocks it', () => {
    const slow = { speed: 120, dir: { x: 1, z: 0 } }
    expect(
      knocksAt({ x: 0, z: 0, r: 30 }, slow, [{ id: 'A', x: 0, z: 0, r: 48 }], 0, new Map()),
    ).toEqual([])
  })
})

describe('spill volume (Job D)', () => {
  it('a cup or beaker on its side keeps nothing', () => {
    expect(retainedShare(CATALOG.cup)).toBe(0)
    expect(retainedMl('cup', 50)).toBe(0)
    expect(retainedShare(CATALOG.beaker)).toBeLessThan(0.02)
  })

  it('a narrow-necked bottle keeps about a quarter of its capacity', () => {
    const share = retainedShare(CATALOG.bottle)
    expect(share).toBeGreaterThan(0.15)
    expect(share).toBeLessThan(0.4)
    // Never more than was in it.
    expect(retainedMl('bottle', 30)).toBe(30)
    expect(retainedMl('bottle', 400)).toBeCloseTo(share * CATALOG.bottle.capacityMl)
  })
})

describe('poses (Job D)', () => {
  it('a wobble sways and settles back upright', () => {
    expect(wobbleAngle(0)).toBe(0)
    const peak = Math.max(...Array.from({ length: 50 }, (_, i) => Math.abs(wobbleAngle(i * 18))))
    expect(peak).toBeGreaterThan(2)
    expect(wobbleAngle(WOBBLE_MS)).toBe(0)
    const s = { kind: 'wobble' as const, dir: { x: 1, z: 0 }, start: 0 }
    expect(isMoving(s, WOBBLE_MS / 2)).toBe(true)
    expect(isMoving(s, WOBBLE_MS + 1)).toBe(false)
  })

  it('a tipped item falls onto its side in the hit direction', () => {
    const s = { kind: 'tipped' as const, dir: { x: 0, z: 1 }, start: 100 }
    expect(poseAt(s, 100).tilt).toBe(0)
    expect(poseAt(s, 100 + FALL_MS / 2).tilt).toBeGreaterThan(0)
    expect(poseAt(s, 100 + FALL_MS).tilt).toBeCloseTo(TIPPED_DEG)
    expect(poseAt(s, 5000)).toMatchObject({ tilt: TIPPED_DEG, dir: { x: 0, z: 1 } })
  })

  it('with reduced motion nothing sways and every change snaps to its end pose', () => {
    const t0 = 0
    expect(poseAt({ kind: 'wobble', dir: { x: 1, z: 0 }, start: t0 }, 100, true).tilt).toBe(0)
    expect(poseAt({ kind: 'tipped', dir: { x: 1, z: 0 }, start: t0 }, 1, true).tilt).toBe(
      TIPPED_DEG,
    )
    const drop = { kind: 'drop' as const, from: { x: 400, z: 0 }, to: { x: 200, z: 0 }, start: t0 }
    expect(poseAt(drop, 1, true)).toMatchObject({ dx: 0, dz: 0, lift: 0 })
    expect(isMoving(drop, 1, true)).toBe(false)
  })

  it('a knocked vessel falls to its real resting angle, lifted onto the tray (B-170)', () => {
    const rest = restTilt('cup')
    const s = {
      kind: 'tipped' as const,
      dir: { x: 1, z: 0 },
      start: 0,
      item: 'cup' as const,
      restDeg: rest,
    }
    const end = poseAt(s, 5000)
    expect(end.tilt).toBeCloseTo(rest)
    expect(end.lift).toBeCloseTo(leanLift('cup', rest))
    // At every frame of the fall its lowest drawn point is on the tray, not under it.
    for (let t = 0; t <= FALL_MS; t += 15) {
      const p = poseAt(s, t)
      expect(lowestPoint('cup', p.tilt, 0).shell).toBeGreaterThanOrEqual(-0.5)
      expect(p.lift).toBeCloseTo(leanLift('cup', p.tilt))
    }
    // Reduced motion snaps to the same rest.
    expect(poseAt(s, 1, true).tilt).toBeCloseTo(rest)
  })

  it('a wobble swaying back leans the other way, never a negative angle (B-171)', () => {
    const s = { kind: 'wobble' as const, dir: { x: 1, z: 0 }, start: 0, item: 'beaker' as const }
    let back = false
    for (let t = 0; t < WOBBLE_MS; t += 10) {
      const p = poseAt(s, t)
      expect(p.tilt).toBeGreaterThanOrEqual(0)
      if (wobbleAngle(t) < 0) {
        back = true
        expect(p.dir.x).toBe(-1)
      }
      expect(lowestPoint('beaker', p.tilt, 0).shell).toBeGreaterThanOrEqual(-0.5)
    }
    expect(back).toBe(true)
  })

  it('standing it back up is the plain upright pose', () => {
    expect(poseAt({ kind: 'still' }, 123)).toEqual({
      tilt: 0,
      dir: { x: 1, z: 0 },
      dx: 0,
      dz: 0,
      lift: 0,
    })
  })
})

describe('on the tray (Job D)', () => {
  const tray = { width: 600, depth: 300 }

  it('an item let go off the tray edge drops back onto it', () => {
    const r = landOnTray({ x: 420, z: -10 }, 30, tray)
    expect(r.dropped).toBe(true)
    expect(r.to).toEqual({ x: 270, z: -10 })
    const drop = { kind: 'drop' as const, from: { x: 420, z: -10 }, to: r.to, start: 0 }
    expect(poseAt(drop, 0).dx).toBeCloseTo(150)
    expect(poseAt(drop, 10_000)).toMatchObject({ dx: 0, dz: 0, lift: 0 })
  })

  it('a release over the tray lands where it is', () => {
    expect(landOnTray({ x: 10, z: 20 }, 30, tray)).toEqual({ to: { x: 10, z: 20 }, dropped: false })
  })

  it('a tipped vessel lies on the tray, even when it falls towards the edge', () => {
    const spot = lyingSpot({ id: 'A', item: 'cup', x: 250, z: 0, r: 48 }, { x: 1, z: 0 }, [], tray)
    expect(spot.x + 48).toBeLessThanOrEqual(tray.width / 2 + 0.01)
  })
})

describe('lying place (Job D)', () => {
  it('shifts a vessel that would hang off the tray back onto it, and no other', async () => {
    const { lyingShift } = await import('./motion')
    const tray = { width: 600, depth: 300 }
    const edge = lyingShift({ id: 'A', item: 'cup', x: 250, z: 0, r: 48 }, { x: 1, z: 0 }, [], tray)
    expect(edge.x).toBeLessThan(0)
    const middle = lyingShift({ id: 'A', item: 'cup', x: 0, z: 0, r: 48 }, { x: 1, z: 0 }, [], tray)
    expect(Math.abs(middle.x)).toBeLessThan(0.01)
  })
})

describe('lying place clear of neighbours (B-141)', () => {
  it('pushes the lying body the whole way off a neighbour, which stays put', () => {
    const tray = { width: 600, depth: 300 }
    const b = { id: 'B', x: 80, z: 0, r: 48 }
    const spot = lyingSpot({ id: 'A', item: 'cup', x: 0, z: 0, r: 48 }, { x: 1, z: 0 }, [b], tray)
    expect(Math.hypot(spot.x - b.x, spot.z - b.z)).toBeGreaterThanOrEqual(48 + 48 + 2 - 0.01)
  })
})
