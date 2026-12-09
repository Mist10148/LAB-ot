import { describe, expect, it } from 'vitest'
import { coverBox, coverTransform } from './cover'

describe('coverBox (P8-286)', () => {
  it('a 4:3 frame in a tall phone view is cropped left and right', () => {
    const frame = { width: 640, height: 480 }
    const view = { width: 360, height: 780 }
    const { scale, dx, dy } = coverTransform(frame, view)
    expect(scale).toBeCloseTo(780 / 480)
    expect(dy).toBeCloseTo(0)
    expect(dx).toBeCloseTo((360 - 640 * scale) / 2)
    // The frame's centre stays the view's centre.
    const r = coverBox({ x1: 310, y1: 230, x2: 330, y2: 250 }, frame, view)!
    expect(r.left + r.width / 2).toBeCloseTo(180)
    expect(r.top + r.height / 2).toBeCloseTo(390)
    // A box in the cropped-off left edge is not drawn.
    expect(coverBox({ x1: 0, y1: 100, x2: 40, y2: 200 }, frame, view)).toBeNull()
  })

  it('a 16:9 frame in a wide laptop view that is taller than 16:9 crops the sides', () => {
    const frame = { width: 1280, height: 720 }
    const view = { width: 1000, height: 700 }
    const r = coverBox({ x1: 0, y1: 0, x2: 1280, y2: 720 }, frame, view)!
    // The whole frame covers the whole view.
    expect(r).toEqual({ left: 0, top: 0, width: 1000, height: 700 })
  })

  it('a frame in a wider view is cropped top and bottom', () => {
    const frame = { width: 640, height: 480 }
    const view = { width: 1200, height: 500 }
    const { dx, dy } = coverTransform(frame, view)
    expect(dx).toBeCloseTo(0)
    expect(dy).toBeLessThan(0)
    const r = coverBox({ x1: 0, y1: 240, x2: 640, y2: 250 }, frame, view)!
    expect(r.left).toBe(0)
    expect(r.width).toBeCloseTo(1200)
  })

  it('a square frame in a square view maps one to one', () => {
    const r = coverBox(
      { x1: 10, y1: 20, x2: 30, y2: 40 },
      { width: 100, height: 100 },
      { width: 100, height: 100 },
    )
    expect(r).toEqual({ left: 10, top: 20, width: 20, height: 20 })
  })

  it('an unknown frame or view size draws boxes unscaled', () => {
    expect(coverTransform({ width: 0, height: 0 }, { width: 100, height: 100 })).toEqual({
      scale: 1,
      dx: 0,
      dy: 0,
    })
  })
})
