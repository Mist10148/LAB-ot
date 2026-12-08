// P7-07: finding the printed sheet's pose in a camera frame, and keeping labels on the page.
import { describe, expect, it } from 'vitest'
import { project, type Homography, type Point } from '@/features/markers/homography'
import { CORNERS, PAPER_SHEET, markerPageCorners } from './sheet'
import {
  fitSheet,
  MIN_SHEET_MARKERS,
  SHEET_IDS,
  sheetToFrame,
  smoothHomography,
} from './sheetTrack'
import { pageToPhoto } from './synthetic'

const size = { width: 700, height: 900 }
const tilted = {
  ...size,
  pageCorners: [
    { x: 95, y: 70 },
    { x: 620, y: 105 },
    { x: 650, y: 840 },
    { x: 55, y: 800 },
  ] as [Point, Point, Point, Point],
}

/** The markers a camera would see of the sheet in this pose (corner order as the detector reports). */
function seen(h: Homography, which = CORNERS as readonly (typeof CORNERS)[number][]) {
  return new Map(
    which.map((c) => [
      PAPER_SHEET.markerIds[c],
      { corners: markerPageCorners(c).map((p) => project(h, p)) },
    ]),
  )
}

const near = (a: Point, b: Point, px = 1) => Math.hypot(a.x - b.x, a.y - b.y) < px

describe('fitSheet (P7-07)', () => {
  it('looks for this sheet’s four marker IDs only', () => {
    expect(SHEET_IDS.slice().sort()).toEqual(Object.values(PAPER_SHEET.markerIds).sort())
  })

  it('gets the page pose from the four markers of a skewed view', () => {
    const truth = pageToPhoto(tilted)
    const h = fitSheet(seen(truth), size)!
    expect(h).not.toBeNull()
    // Any point on the page lands where the true pose puts it.
    for (const p of [
      { x: 0, y: 0 },
      { x: 210, y: 297 },
      { x: 105, y: 150 },
      { x: 40, y: 200 },
    ])
      expect(near(sheetToFrame(h, p), project(truth, p))).toBe(true)
  })

  it('still fits with one marker hidden by a hand, but not with two', () => {
    const truth = pageToPhoto(tilted)
    expect(MIN_SHEET_MARKERS).toBe(3)
    const three = fitSheet(seen(truth, ['tl', 'tr', 'br']), size)
    expect(three).not.toBeNull()
    expect(
      near(sheetToFrame(three!, { x: 105, y: 150 }), project(truth, { x: 105, y: 150 }), 2),
    ).toBe(true)
    expect(fitSheet(seen(truth, ['tl', 'br']), size)).toBeNull()
    expect(fitSheet(new Map(), size)).toBeNull()
  })

  it('ignores markers that are not on this sheet (the printed mat’s)', () => {
    const truth = pageToPhoto(tilted)
    const withMat = seen(truth, ['tl', 'tr', 'br', 'bl'])
    withMat.set(5, {
      corners: [
        { x: 1, y: 1 },
        { x: 5, y: 1 },
        { x: 5, y: 5 },
        { x: 1, y: 5 },
      ],
    })
    expect(fitSheet(withMat, size)).not.toBeNull()
    const onlyMat = new Map([
      [
        4,
        {
          corners: [
            { x: 1, y: 1 },
            { x: 5, y: 1 },
            { x: 5, y: 5 },
            { x: 1, y: 5 },
          ],
        },
      ],
    ])
    expect(fitSheet(onlyMat, size)).toBeNull()
  })

  it('refuses a mirrored or inconsistent view', () => {
    const mirrored = pageToPhoto({
      ...tilted,
      pageCorners: [
        tilted.pageCorners[1],
        tilted.pageCorners[0],
        tilted.pageCorners[3],
        tilted.pageCorners[2],
      ],
    })
    expect(fitSheet(seen(mirrored), size)).toBeNull()
    const jumbled = seen(pageToPhoto(tilted))
    jumbled.set(PAPER_SHEET.markerIds.tl, {
      corners: [
        { x: 600, y: 600 },
        { x: 610, y: 600 },
        { x: 610, y: 610 },
        { x: 600, y: 610 },
      ],
    })
    expect(fitSheet(jumbled, size)).toBeNull()
  })
})

describe('smoothHomography (P7-07)', () => {
  it('starts from the first fit and settles small moves', () => {
    const a = pageToPhoto(tilted)
    expect(smoothHomography(null, a)[8]).toBeCloseTo(1)
    const b = pageToPhoto({
      ...tilted,
      pageCorners: tilted.pageCorners.map((p) => ({
        x: p.x + 4,
        y: p.y + 2,
      })) as typeof tilted.pageCorners,
    })
    const mid = smoothHomography(a, b)
    const p = { x: 105, y: 150 }
    const pa = project(a, p)
    const pb = project(b, p)
    const pm = project(mid, p)
    expect(pm.x).toBeGreaterThan(Math.min(pa.x, pb.x) - 0.5)
    expect(pm.x).toBeLessThan(Math.max(pa.x, pb.x) + 0.5)
  })

  it('follows a moved page at once instead of dragging behind it', () => {
    const a = pageToPhoto(tilted)
    const b = pageToPhoto({
      ...tilted,
      pageCorners: tilted.pageCorners.map((p) => ({
        x: p.x + 250,
        y: p.y + 10,
      })) as typeof tilted.pageCorners,
    })
    const out = smoothHomography(a, b)
    const p = { x: 105, y: 150 }
    expect(near(project(out, p), project(b, p), 0.5)).toBe(true)
  })
})
