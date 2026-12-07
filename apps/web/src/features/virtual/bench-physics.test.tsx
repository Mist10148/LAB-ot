import { act, renderHook, waitFor } from '@testing-library/react'
import { Planck2D } from '@/features/bench/physics/planck2d'
import type { BenchBackend } from '@/lib/graphics'
import type { BenchPour } from './bench-shared'
import { benchBodies, useBenchPhysics, type PhysicsHost } from './bench-physics'
import type { BodySpec } from '@/features/bench/physics/types'

const TRAY = { width: 600, depth: 300 }
const cup = (id: string, x: number, tipped: BodySpec['tipped'] = null): BodySpec => ({
  id,
  item: 'cup',
  kind: 'vessel',
  x,
  z: -30,
  volumeMl: 0,
  tipped,
})
const bottle: BodySpec = {
  id: 'vinegar',
  item: 'bottle',
  kind: 'source',
  x: 0,
  z: 70,
  volumeMl: 0,
  tipped: null,
}

function setup(kind: BenchBackend, bodies: BodySpec[]) {
  const knock = vi.fn()
  const bench = { knock } as unknown as BenchPour
  const load = vi.fn(async () => new Planck2D(TRAY))
  const hook = renderHook(
    (p: { kind: BenchBackend; bodies: BodySpec[] }) =>
      useBenchPhysics({ ...p, tray: TRAY, bench, still: false, load }),
    { initialProps: { kind, bodies } },
  )
  return { ...hook, knock, load }
}

/** Sweeps the held bottle from x = -170 to -60 at 1 m/s, at 60 frames per second. */
function flick(host: PhysicsHost) {
  const pose = (x: number) => ({ x, y: 15, z: -30, tilt: 0, dir: { x: 1, z: 0 } })
  host.hold('vinegar', pose(-170), 'bottle')
  for (let x = -170; x <= -60; x += 1000 / 60) {
    host.hold('vinegar', pose(x), 'bottle')
    host.frame(1000 / 60)
  }
  host.hold(null)
  for (let i = 0; i < 300 && host.frame(1000 / 60); i++);
}

describe('useBenchPhysics (P8-53, P8-59)', () => {
  it('starts Quirky and never loads an engine for the simple backend', () => {
    const { result, load } = setup('simple', [cup('A', 0)])
    expect(result.current.realistic).toBe(false)
    expect(load).not.toHaveBeenCalled()
  })

  it('a tip in the world goes to the bench as a knock (then the rules engine)', async () => {
    const { result, knock } = setup('planck2d', [cup('A', 0), bottle])
    await waitFor(() => expect(result.current.realistic).toBe(true))
    act(() => flick(result.current))
    expect(knock).toHaveBeenCalledWith('A', 'tip', expect.objectContaining({ z: 0 }))
    expect(knock.mock.calls.find((c) => c[1] === 'tip')![2].x).toBeGreaterThan(0)
  })

  it('stepping down to Quirky keeps a slid cup where it is and the tipped state', async () => {
    const { result, rerender } = setup('planck2d', [cup('A', -100), cup('B', 100, { x: 1, z: 0 })])
    await waitFor(() => expect(result.current.realistic).toBe(true))
    act(() => flick(result.current))
    const slid = result.current.pose('A')!.x
    rerender({ kind: 'simple', bodies: [cup('A', -100), cup('B', 100, { x: 1, z: 0 })] })
    await waitFor(() => expect(result.current.realistic).toBe(false))
    expect(-100 + result.current.offset('A').dx).toBeCloseTo(slid, 0)
    // Tipped vessels lie where motion.ts puts them, as before.
    expect(result.current.offset('B')).toEqual({ dx: 0, dz: 0 })
  })

  it('a new tray size rebuilds the engine so its walls follow (B-149)', async () => {
    const knock = vi.fn()
    const bench = { knock } as unknown as BenchPour
    const load = vi.fn(
      async (_k: BenchBackend, t: { width: number; depth: number }) => new Planck2D(t),
    )
    const bodies = [cup('A', 0)]
    const { result, rerender } = renderHook(
      (p: { tray: { width: number; depth: number } }) =>
        useBenchPhysics({ kind: 'planck2d', bodies, tray: p.tray, bench, still: false, load }),
      { initialProps: { tray: TRAY } },
    )
    await waitFor(() => expect(result.current.realistic).toBe(true))
    expect(load).toHaveBeenCalledTimes(1)
    rerender({ tray: TRAY })
    expect(load).toHaveBeenCalledTimes(1)
    const wide = { width: 900, depth: 300 }
    rerender({ tray: wide })
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
    expect(load).toHaveBeenLastCalledWith('planck2d', wide)
    await waitFor(() => expect(result.current.realistic).toBe(true))
  })
})

describe('benchBodies', () => {
  it('holds a source half full, so the hand carries its liquid (B-161)', () => {
    const place = new Map([['vinegar', { x: 0, z: 70 }]])
    const [body] = benchBodies([], [{ id: 'vinegar', label: 'Vinegar', item: 'bottle' }], place)
    expect(body.volumeMl).toBe(250)
  })
})
