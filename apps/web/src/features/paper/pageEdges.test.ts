// P7-22: plain notebook or scratch paper, found by its edges or by the corners the
// students tap, straightened on the device from one still photo.
import { describe, expect, it } from 'vitest'
import type { Point } from '../markers/homography'
import { detectPageEdges, orderCorners, quadProblem, type Quad } from './pageEdges'
import { scanPhoto, straightenPage, type PixelImage } from './scan'
import { plainPagePhoto, syntheticPhoto } from './synthetic'

const slow = { timeout: 30000 }
const quad = (...p: [number, number][]) => p.map(([x, y]) => ({ x, y })) as Quad

const size = { width: 600, height: 800 }
const tilted = quad([90, 70], [520, 110], [545, 740], [60, 700])
/** Strong perspective: the phone held low, looking up the page. */
const keystone = quad([170, 90], [440, 90], [580, 760], [20, 760])
/** Turned about 35° on the table. */
const turned = quad([200, 60], [560, 300], [380, 760], [30, 500])

function near(found: readonly Point[], want: readonly Point[], px: number) {
  found.forEach((p, i) => expect(Math.hypot(p.x - want[i].x, p.y - want[i].y)).toBeLessThan(px))
}

/** Grey level of the straightened page at a point in mm (A4 frame, 3 px/mm). */
const shadeAt = (img: PixelImage, x: number, y: number) =>
  img.data[(Math.floor(y * 3) * img.width + Math.floor(x * 3)) * 4]

/** A notebook page (148 × 210 mm) is stretched onto the A4 frame (210 × 297 mm). */
const toFrame = (x: number, y: number) => [(x * 210) / 148, (y * 297) / 210] as const

describe('orderCorners and quadProblem', () => {
  it('puts taps in page order, whatever order they came in', () => {
    const shuffled = [tilted[2], tilted[0], tilted[3], tilted[1]]
    expect(orderCorners(shuffled)).toEqual(tilted)
    // Two taps swapped never make a crossed outline.
    expect(quadProblem([tilted[0], tilted[2], tilted[1], tilted[3]], size)).toBeNull()
  })

  it('names what is wrong with an invalid selection', () => {
    expect(quadProblem(tilted.slice(0, 3), size)).toBe('too_few')
    expect(quadProblem([tilted[0], tilted[1], tilted[2], { x: 92, y: 72 }], size)).toBe('too_close')
    // One corner inside the triangle of the other three: not a page shape.
    expect(quadProblem([tilted[0], tilted[1], tilted[2], { x: 400, y: 300 }], size)).toBe(
      'not_convex',
    )
    expect(quadProblem(quad([100, 100], [200, 100], [200, 220], [100, 220]), size)).toBe(
      'too_small',
    )
    expect(quadProblem(tilted, size)).toBeNull()
  })
})

describe('detectPageEdges with synthetic photos', () => {
  it('finds a tilted, ruled notebook page on a darker table', slow, () => {
    const guess = detectPageEdges(plainPagePhoto({ ...size, pageCorners: tilted, ruled: true }))
    expect(guess?.confident).toBe(true)
    near(guess!.corners, tilted, 6)
  })

  it('handles strong perspective and a page turned on the table', slow, () => {
    for (const pageCorners of [keystone, turned]) {
      const guess = detectPageEdges(plainPagePhoto({ ...size, pageCorners }))
      expect(guess?.confident).toBe(true)
      near(guess!.corners, pageCorners, 6)
    }
  })

  it('is unsure when the page barely stands out from the table', slow, () => {
    const guess = detectPageEdges(plainPagePhoto({ ...size, pageCorners: tilted, background: 225 }))
    expect(guess?.confident).toBe(false)
  })

  it('is unsure when the page runs off the photo', slow, () => {
    const pageCorners = quad([-30, -20], [640, -10], [620, 830], [-20, 820])
    expect(detectPageEdges(plainPagePhoto({ ...size, pageCorners }))?.confident).toBe(false)
  })

  it('finds nothing in a blank photo', () => {
    const data = new Uint8ClampedArray(320 * 240 * 4).fill(180)
    expect(detectPageEdges({ width: 320, height: 240, data })).toBeNull()
  })
})

describe('straightenPage', () => {
  it('undoes perspective: the drawing lands where it is on the page', slow, () => {
    const photo = plainPagePhoto({ ...size, pageCorners: keystone })
    const out = straightenPage(photo, keystone, 'corners')
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out).toMatchObject({ method: 'corners', pxPerMm: 3 })
    expect([out.page.width, out.page.height]).toEqual([630, 891])
    // The cup's left wall (x = 40 mm, y 100 to 150 mm on the page) is dark; beside it is paper.
    const [x, y] = toFrame(40, 125)
    expect(shadeAt(out.page, x, y)).toBeLessThan(150)
    expect(shadeAt(out.page, x + 6, y)).toBeGreaterThan(200)
    // The table never shows inside the page.
    const [cx, cy] = toFrame(120, 190)
    expect(shadeAt(out.page, cx, cy)).toBeGreaterThan(200)
  })

  it('accepts corners tapped in any order', slow, () => {
    const photo = plainPagePhoto({ ...size, pageCorners: tilted })
    const out = straightenPage(photo, [tilted[3], tilted[1], tilted[0], tilted[2]], 'corners')
    expect(out.ok && out.corners).toEqual(tilted)
  })

  it('refuses an invalid selection and says why', () => {
    const photo = { ...size, data: new Uint8ClampedArray(size.width * size.height * 4) }
    expect(straightenPage(photo, tilted.slice(0, 2), 'corners')).toEqual({
      ok: false,
      problem: 'too_few',
    })
    expect(
      straightenPage(photo, [tilted[0], tilted[1], tilted[2], { x: 400, y: 300 }], 'corners'),
    ).toEqual({ ok: false, problem: 'not_convex' })
  })
})

describe('scanPhoto: printed sheet first, then plain paper', () => {
  it('uses the markers of a printed sheet', slow, () => {
    const out = scanPhoto(syntheticPhoto({ width: 700, height: 900, pageCorners: tilted }))
    expect(out.kind).toBe('page')
    if (out.kind === 'page') expect(out.result.method).toBe('markers')
  })

  it('keeps a partly covered printed sheet as a failure, never a guess', slow, () => {
    const out = scanPhoto(
      syntheticPhoto({ width: 700, height: 900, pageCorners: tilted, cover: ['br'] }),
    )
    expect(out).toMatchObject({ kind: 'failed', failure: { reason: 'missing_markers' } })
  })

  it('straightens a clear plain page from its edges', slow, () => {
    const out = scanPhoto(plainPagePhoto({ ...size, pageCorners: turned, ruled: true }))
    expect(out.kind).toBe('page')
    if (out.kind === 'page') {
      expect(out.result.method).toBe('edges')
      near(out.result.corners, turned, 6)
    }
  })

  it('asks for the corners when the edges are unclear, with its best guess', slow, () => {
    const out = scanPhoto(plainPagePhoto({ ...size, pageCorners: tilted, background: 225 }))
    expect(out.kind).toBe('corners')
    if (out.kind === 'corners') expect(out.guess).toHaveLength(4)
  })

  it('refuses a photo too small to read', () => {
    const out = scanPhoto({ width: 150, height: 120, data: new Uint8ClampedArray(150 * 120 * 4) })
    expect(out).toEqual({ kind: 'failed', failure: { ok: false, reason: 'photo_small' } })
  })
})
