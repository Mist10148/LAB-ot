import { Planck2D } from './planck2d'
import { bottle, cup, pickUpInside, settle, sweep, tipped, TRAY } from './physics-cases.test-utils'

/** A 2D world with one cup at x = 0 and a held bottle with `bottleMl` in it. */
function bench(cupMl: number, bottleMl: number) {
  const b = new Planck2D(TRAY)
  b.sync([cup('A', 0, cupMl), bottle(bottleMl)])
  settle(b)
  return b
}

describe('planck 2D physics (P8-52)', () => {
  it('stands a cup on the tray at rest, and sleeps', () => {
    const b = new Planck2D(TRAY)
    b.sync([cup('A', -100), cup('B', 100, 200)])
    settle(b)
    expect(b.awake()).toBe(false)
    for (const id of ['A', 'B']) {
      const p = b.pose(id)!
      expect(p.tilt).toBeLessThan(0.5)
      expect(p.y).toBeLessThan(0.5)
    }
  })

  it('moves a leaning full cup’s centre of mass with its liquid, never a sleeping one (P8-83)', () => {
    const b = bench(250, 20)
    // Settled and asleep: stepping on changes nothing.
    const asleep = b.leanUpdates
    settle(b, 120)
    expect(b.leanUpdates).toBe(asleep)
    // A nudge rocks it: its liquid runs to the low side, degree by degree.
    sweep(b, -170, -60, 300)
    expect(b.leanUpdates).toBeGreaterThan(asleep)
  })

  it('a light nudge rocks a full cup, which stays up', () => {
    const b = bench(250, 20)
    const ev = sweep(b, -170, -60, 300)
    expect(ev.some((e) => e.type === 'wobble' && e.id === 'A')).toBe(true)
    expect(tipped(ev)).toEqual([])
  })

  it('a hard flick tips an empty cup, and the fall goes the way of the hit', () => {
    const b = bench(0, 20)
    const ev = sweep(b, -170, -60, 1000)
    const tip = ev.find((e) => e.type === 'tipped')
    expect(tip).toMatchObject({ id: 'A' })
    if (tip?.type === 'tipped') expect(tip.dir.x).toBeGreaterThan(0)
    expect(ev.at(-1)).toMatchObject({ type: 'landed', id: 'A' })
  })

  it('a full cup survives a push that tips an empty one', () => {
    expect(tipped(sweep(bench(0, 400), -170, -60, 100))).toEqual(['A'])
    expect(tipped(sweep(bench(250, 400), -170, -60, 100))).toEqual([])
  })

  it('a 6 m/s flick never passes through the cup', () => {
    const b = bench(0, 20)
    const ev = sweep(b, -170, 150, 6000)
    const p = b.pose('A')!
    expect(tipped(ev).length > 0 || Math.abs(p.x) > 20).toBe(true)
  })

  it('settles and sleeps after a hit', () => {
    const b = bench(0, 20)
    sweep(b, -170, -60, 1000)
    expect(b.awake()).toBe(false)
  })

  it('gives the same result every time (deterministic)', () => {
    const run = () => {
      const b = bench(0, 250)
      sweep(b, -170, 40, 1500)
      return b.pose('A')
    }
    expect(run()).toEqual(run())
  })

  it('stands a tipped cup back in its place, and the rules engine can do it too', () => {
    const b = bench(0, 20)
    sweep(b, -170, -60, 1000)
    b.standUp('A')
    expect(b.step(1000 / 60)).toContainEqual({ type: 'stoodUp', id: 'A' })
    settle(b)
    expect(b.pose('A')!.tilt).toBeLessThan(0.5)
    expect(b.pose('A')!.x).toBeCloseTo(0, 0)
  })

  it('lays a cup down that a saved session has tipped, and keeps it through a switch', () => {
    const b = new Planck2D(TRAY)
    b.sync([{ ...cup('A', 0), tipped: { x: -1, z: 0 } }])
    expect(b.pose('A')!.tilt).toBeGreaterThan(60)
    expect(b.pose('A')!.dir.x).toBeLessThan(0)
    const snap = b.snapshot()
    expect(snap.bodies.A.tipped).toEqual({ x: -1, z: 0 })
    const c = new Planck2D(TRAY)
    c.sync([cup('A', 0)])
    c.restore(snap)
    expect(c.pose('A')!.tilt).toBeGreaterThan(60)
  })

  it('keeps a toward-the-viewer tip through 2D, so 3D lays it the same way again (B-164)', () => {
    const b = new Planck2D(TRAY)
    b.sync([{ ...cup('A', 0), tipped: { x: 0.2, z: 0.98 } }])
    expect(b.pose('A')!.tilt).toBeGreaterThan(60)
    expect(b.snapshot().bodies.A.tipped).toEqual({ x: 0.2, z: 0.98 })
  })

  it('a source picked up where it overlaps a cup passes through it until clear', () => {
    const b = bench(0, 250)
    pickUpInside(b)
    const p = b.pose('A')!
    expect(Math.abs(p.x)).toBeLessThan(5)
    expect(p.tilt).toBeLessThan(1)
    expect(p.y).toBeLessThan(5)
  })
})
