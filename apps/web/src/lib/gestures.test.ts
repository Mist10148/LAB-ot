import {
  applyPinch,
  GestureTracker,
  type GestureEvent,
  isTap,
  MAX_SCALE,
  MIN_SCALE,
  midpoint,
  pinchScale,
  pours,
  tiltFor,
  twistAngle,
} from './gestures'

const p = (x: number, y: number) => ({ x, y })

describe('gesture maths (P8-21)', () => {
  it('tells a tap from a drag', () => {
    expect(isTap(3, 4)).toBe(true) // 5 px
    expect(isTap(6, 0)).toBe(true)
    expect(isTap(5, 5)).toBe(false) // ~7 px
  })

  it('measures pinch scale', () => {
    expect(pinchScale([p(0, 0), p(100, 0)], [p(0, 0), p(200, 0)])).toBe(2)
    expect(pinchScale([p(0, 0), p(100, 0)], [p(25, 0), p(75, 0)])).toBe(0.5)
    expect(pinchScale([p(5, 5), p(5, 5)], [p(0, 0), p(9, 9)])).toBe(1)
  })

  it('clamps the tray scale to 0.5×–2×', () => {
    expect(applyPinch(1, 3)).toBe(MAX_SCALE)
    expect(applyPinch(1, 0.1)).toBe(MIN_SCALE)
    expect(applyPinch(1.5, 1.2)).toBeCloseTo(1.8)
  })

  it('measures a two-finger twist', () => {
    expect(twistAngle([p(0, 0), p(100, 0)], [p(0, 0), p(0, 100)])).toBeCloseTo(Math.PI / 2)
    expect(twistAngle([p(0, 0), p(100, 0)], [p(0, 0), p(0, -100)])).toBeCloseTo(-Math.PI / 2)
  })

  it('wraps the twist across ±180°', () => {
    const start: [ReturnType<typeof p>, ReturnType<typeof p>] = [p(0, 0), p(-100, 1)]
    const now: [ReturnType<typeof p>, ReturnType<typeof p>] = [p(0, 0), p(-100, -1)]
    expect(Math.abs(twistAngle(start, now))).toBeLessThan(0.1)
  })

  it('finds the midpoint', () => {
    expect(midpoint(p(0, 0), p(10, 20))).toEqual(p(5, 10))
  })

  it('tilts a bottle more the closer it is to a cup, and pours past the threshold', () => {
    expect(tiltFor(0.2, 0.1)).toBe(0)
    expect(tiltFor(0, 0.1)).toBe(110)
    expect(tiltFor(0.05, 0.1)).toBe(55)
    expect(pours(tiltFor(0.05, 0.1))).toBe(false)
    expect(pours(tiltFor(0.02, 0.1))).toBe(true)
  })
})

describe('GestureTracker (P8-23)', () => {
  const track = () => {
    const events: GestureEvent[] = []
    return { events, g: new GestureTracker((e) => events.push(e)) }
  }

  it('reports a still press as a tap', () => {
    const { events, g } = track()
    g.down(1, p(10, 10))
    g.move(1, p(12, 11))
    g.up(1)
    expect(events).toEqual([{ type: 'tap', at: p(12, 11) }])
  })

  it('pans with one finger past the slop and never taps after it', () => {
    const { events, g } = track()
    g.down(1, p(0, 0))
    g.move(1, p(30, 5))
    g.up(1)
    expect(events[0]).toMatchObject({ type: 'pan', dx: 30, dy: 5 })
    expect(events.at(-1)).toEqual({ type: 'end' })
    expect(events.some((e) => e.type === 'tap')).toBe(false)
  })

  it('pinches and twists with two fingers, without a tap or pan', () => {
    const { events, g } = track()
    g.down(1, p(0, 0))
    g.down(2, p(100, 0))
    g.move(2, p(0, 200))
    g.up(2)
    g.move(1, p(50, 50)) // the remaining finger must not pan
    g.up(1)
    const t = events.find((e) => e.type === 'transform')
    expect(t).toMatchObject({ type: 'transform', scale: 2 })
    expect(t && 'twist' in t && t.twist).toBeCloseTo(Math.PI / 2)
    expect(events.some((e) => e.type === 'tap' || e.type === 'pan')).toBe(false)
    expect(events.at(-1)).toEqual({ type: 'end' })
  })

  it('does not jump when a third finger lands or lifts (B-112)', () => {
    const { events, g } = track()
    g.down(1, p(0, 0))
    g.down(2, p(100, 0))
    g.move(2, p(200, 0)) // scale 2
    g.down(3, p(50, 300))
    g.move(2, p(200, 0))
    expect(events.at(-1)).toMatchObject({ type: 'transform', scale: 2 })
    g.up(1) // the pair is now fingers 2 and 3: carry on from scale 2
    g.move(3, p(50, 300))
    const t = events.at(-1)
    expect(t).toMatchObject({ type: 'transform' })
    expect(t && 'scale' in t && t.scale).toBeCloseTo(2)
    g.move(3, p(200, 300 * 2 - 0)) // pull finger 3 away: grows from 2, not from 1
    const u = events.at(-1)
    expect(u && 'scale' in u && u.scale).toBeGreaterThan(2)
  })

  it('starts a fresh pinch after one finger of the pair lifts', () => {
    const { events, g } = track()
    g.down(1, p(0, 0))
    g.down(2, p(100, 0))
    g.move(2, p(200, 0))
    g.up(2)
    expect(g.count).toBe(1)
    g.down(4, p(100, 0))
    g.move(4, p(100, 0))
    expect(events.at(-1)).toMatchObject({ type: 'transform', scale: 1 })
  })

  it('ends an interrupted gesture on cancel', () => {
    const { events, g } = track()
    g.down(1, p(0, 0))
    g.cancel()
    expect(events).toEqual([{ type: 'end' }])
    expect(g.active).toBe(false)
  })
})
