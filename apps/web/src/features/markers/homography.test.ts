import { describe, expect, it } from 'vitest'
import {
  invert,
  isConvexQuad,
  polygonArea,
  project,
  reprojectionError,
  solveHomography,
} from './homography'

const square = [
  { x: 0, y: 0 },
  { x: 210, y: 0 },
  { x: 210, y: 297 },
  { x: 0, y: 297 },
]
// A strongly tilted photo of the page.
const photo = [
  { x: 120, y: 90 },
  { x: 800, y: 140 },
  { x: 860, y: 1110 },
  { x: 60, y: 1050 },
]

describe('homography (P7-03)', () => {
  it('maps four points exactly and round-trips through the inverse', () => {
    const H = solveHomography(square, photo)!
    square.forEach((p, i) => {
      const q = project(H, p)
      expect(q.x).toBeCloseTo(photo[i].x, 6)
      expect(q.y).toBeCloseTo(photo[i].y, 6)
    })
    const inv = invert(H)!
    const mid = project(inv, project(H, { x: 87, y: 140 }))
    expect(mid.x).toBeCloseTo(87, 6)
    expect(mid.y).toBeCloseTo(140, 6)
  })

  it('fits many noisy points by least squares', () => {
    const truth = solveHomography(square, photo)!
    const src = Array.from({ length: 16 }, (_, i) => ({
      x: (i % 4) * 60 + 5,
      y: Math.floor(i / 4) * 90 + 3,
    }))
    const dst = src.map((p, i) => {
      const q = project(truth, p)
      return { x: q.x + (i % 2 ? 0.4 : -0.4), y: q.y + (i % 3 ? 0.3 : -0.3) }
    })
    const H = solveHomography(src, dst)!
    expect(reprojectionError(H, src, dst)).toBeLessThan(0.6)
    const c = project(H, { x: 105, y: 148 })
    const t = project(truth, { x: 105, y: 148 })
    expect(Math.hypot(c.x - t.x, c.y - t.y)).toBeLessThan(1)
  })

  it('rejects degenerate input', () => {
    const line = [0, 1, 2, 3].map((i) => ({ x: i, y: i }))
    expect(solveHomography(line, photo)).toBeNull()
    expect(solveHomography(square.slice(0, 3), photo.slice(0, 3))).toBeNull()
    expect(invert([0, 0, 0, 0, 0, 0, 0, 0, 1])).toBeNull()
  })

  it('checks quadrilateral convexity and orientation', () => {
    expect(isConvexQuad(photo)).toBe(true)
    expect(isConvexQuad([photo[0], photo[2], photo[1], photo[3]])).toBe(false) // bow-tie
    expect(polygonArea(square)).toBeGreaterThan(0)
    expect(polygonArea([...square].reverse())).toBeLessThan(0)
  })
})
