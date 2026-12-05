import {
  applyPinch,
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
