import { Slosh, SLOSH_MAX } from './slosh'

const DT = 1 / 60

/** Run `s` along x for `ms` with position `at(t)`; returns the slopes seen. */
function run(s: Slosh, ms: number, at: (t: number) => number, t0 = 0) {
  const out: number[] = []
  for (let t = t0; t < t0 + ms / 1000; t += DT) {
    s.step(at(t), 0, DT)
    out.push(s.x)
  }
  return out
}

describe('slosh (P8-200)', () => {
  it('a vessel standing still stays level', () => {
    const s = new Slosh()
    run(s, 1000, () => 0.1)
    expect(s.x).toBe(0)
    expect(s.moving()).toBe(false)
  })

  it('leans against a push, stays bounded, and settles in about a second', () => {
    const s = new Slosh()
    // Carried 20 cm to the right in a quarter second (eased), then held still.
    const ease = (t: number) => (t >= 0.25 ? 0.2 : 0.2 * (1 - Math.cos((t / 0.25) * Math.PI)) * 0.5)
    const push = run(s, 250, ease)
    expect(Math.min(...push)).toBeLessThan(0) // speeding up to the right: piles up on the left
    expect(Math.max(...push.map(Math.abs))).toBeLessThanOrEqual(SLOSH_MAX + 1e-9)
    // One second after it stops moving the surface is level again.
    const after = run(s, 1000, () => 0.2, 0.25)
    expect(Math.max(...after.map(Math.abs))).toBeLessThanOrEqual(SLOSH_MAX + 1e-9)
    expect(Math.abs(after.at(-1)!)).toBeLessThan(0.005)
  })

  it('never rises past the room left under the rim', () => {
    const s = new Slosh()
    for (let i = 0; i < 30; i++) s.step(i * i * 0.002, 0, DT, 0.03)
    expect(Math.abs(s.x)).toBeLessThanOrEqual(0.03)
  })

  it('stays bounded on a slow frame and is level again after reset', () => {
    const s = new Slosh()
    s.step(0, 0, DT)
    s.step(0.5, 0, 0.3)
    s.step(-0.5, 0, 0.3)
    expect(Math.abs(s.x)).toBeLessThanOrEqual(SLOSH_MAX)
    s.reset()
    expect(s.x).toBe(0)
    expect(s.moving()).toBe(false)
  })
})
