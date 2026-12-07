import { createRapier3D, type Rapier3D } from './rapier3d'
import { bottle, cup, pickUpInside, settle, sweep, tipped, TRAY } from './physics-cases.test-utils'

/** A 3D world with one cup at x = 0 and a held bottle with `bottleMl` in it. */
async function bench(cupMl: number, bottleMl: number) {
  const b = await createRapier3D(TRAY)
  b.sync([cup('A', 0, cupMl), bottle(bottleMl)])
  settle(b)
  return b
}

const worlds: Rapier3D[] = []
const track = async (p: Promise<Rapier3D>) => {
  const b = await p
  worlds.push(b)
  return b
}
afterEach(() => {
  for (const b of worlds.splice(0)) b.dispose()
})

describe('Rapier 3D physics (P8-54)', () => {
  it('stands cups square on the tray at rest, and sleeps', async () => {
    const b = await track(createRapier3D(TRAY))
    b.sync([cup('A', -100), cup('B', 100, 200)])
    settle(b)
    expect(b.awake()).toBe(false)
    for (const id of ['A', 'B']) {
      expect(b.pose(id)!.tilt).toBeLessThan(0.1)
      expect(Math.abs(b.pose(id)!.y)).toBeLessThan(0.2)
    }
  })

  it('moves a leaning full cup’s centre of mass with its liquid, never a sleeping one (P8-83)', async () => {
    const b = await track(bench(250, 20))
    // Settled and asleep: stepping on changes nothing.
    const asleep = b.leanUpdates
    settle(b, 120)
    expect(b.leanUpdates).toBe(asleep)
    // A nudge rocks it: its liquid runs to the low side, degree by degree.
    sweep(b, -170, -60, 300)
    expect(b.leanUpdates).toBeGreaterThan(asleep)
  })

  it('a light nudge rocks a full cup, which stays up', async () => {
    const b = await track(bench(250, 20))
    const ev = sweep(b, -170, -60, 300)
    expect(ev.some((e) => e.type === 'wobble' && e.id === 'A')).toBe(true)
    expect(tipped(ev)).toEqual([])
  })

  it('a hard flick tips an empty cup, and the fall goes the way of the hit', async () => {
    const b = await track(bench(0, 20))
    const ev = sweep(b, -170, -60, 1000)
    const tip = ev.find((e) => e.type === 'tipped')
    expect(tip).toMatchObject({ id: 'A' })
    if (tip?.type === 'tipped') expect(tip.dir.x).toBeGreaterThan(0.7)
  })

  it('a full cup survives a hit that tips an empty one', async () => {
    expect(tipped(sweep(await track(bench(0, 20)), -170, 150, 6000))).toEqual(['A'])
    expect(tipped(sweep(await track(bench(250, 20)), -170, 150, 6000))).toEqual([])
  })

  it('a 6 m/s flick never passes through the cup', async () => {
    const b = await track(bench(0, 400))
    const ev = sweep(b, -170, 150, 6000)
    expect(tipped(ev).length > 0 || Math.abs(b.pose('A')!.x) > 20).toBe(true)
  })

  it('settles and sleeps after a hit', async () => {
    const b = await track(bench(0, 20))
    sweep(b, -170, -60, 1000)
    expect(b.awake()).toBe(false)
  })

  it('gives the same result every time (deterministic)', async () => {
    const run = async () => {
      const b = await track(bench(0, 250))
      sweep(b, -170, 40, 1500)
      return b.pose('A')
    }
    expect(await run()).toEqual(await run())
  })

  it('stands a tipped cup back in its place', async () => {
    const b = await track(bench(0, 20))
    sweep(b, -170, -60, 1000)
    b.standUp('A')
    expect(b.step(1000 / 60)).toContainEqual({ type: 'stoodUp', id: 'A' })
    settle(b)
    expect(b.pose('A')!.tilt).toBeLessThan(0.5)
    expect(b.pose('A')!.x).toBeCloseTo(0, 0)
    expect(b.pose('A')!.z).toBeCloseTo(-30, 0)
  })

  it('lays a cup down that a saved session has tipped, and keeps it through a switch', async () => {
    const b = await track(createRapier3D(TRAY))
    b.sync([{ ...cup('A', 0), tipped: { x: 0, z: 1 } }])
    expect(b.pose('A')!.tilt).toBeGreaterThan(60)
    expect(b.pose('A')!.dir.z).toBeGreaterThan(0.9)
    const snap = b.snapshot()
    const c = await track(createRapier3D(TRAY))
    c.sync([cup('A', 0)])
    c.restore(snap)
    expect(c.pose('A')!.tilt).toBeGreaterThan(60)
  })

  it('a source picked up where it overlaps a cup passes through it until clear', async () => {
    const b = await track(bench(0, 250))
    pickUpInside(b)
    const p = b.pose('A')!
    expect(Math.abs(p.x)).toBeLessThan(5)
    expect(p.tilt).toBeLessThan(1)
    expect(p.y).toBeLessThan(5)
  })
})
