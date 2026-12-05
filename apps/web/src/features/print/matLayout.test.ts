import { getLesson } from '@/content'
import { createDetector, findMarkers, fitPlane } from '@/features/markers/markers'
import { project } from '@/features/markers/homography'
import { markerShade, photoOfPlane } from '@/features/markers/synthetic'
import {
  MAT,
  MAT_CORNERS,
  MAT_IDS,
  MAT_OUTLINE,
  matMarkerCorners,
  matMarkerOrigin,
  matParts,
} from './matLayout'

const guide = getLesson('red-cabbage-ph')!.colorGuide!

/** The mat as a camera sees it: markers only, the rest white. */
const matShade = (p: { x: number; y: number }) => {
  for (const c of MAT_CORNERS) {
    const s = markerShade(MAT.markerIds[c], matMarkerOrigin(c), MAT.marker.size, p)
    if (s) return s
  }
  return null
}

describe('reference mat layout (P2-12)', () => {
  it('puts each guide region where the camera frame has it', () => {
    const { white, cups } = matParts(guide)
    expect(white.x).toBeCloseTo(guide.white.x * 297)
    expect(cups.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D', 'E'])
    const a = guide.regions[0]
    expect(cups[0].cx / 297).toBeCloseTo(a.x + a.w / 2)
    expect(cups[0].cy / 210).toBeCloseTo(a.y + a.h / 2)
  })

  it('keeps markers and their quiet zones clear of the strip and the cups', () => {
    const { white, cups } = matParts(guide)
    const q = MAT.marker.quiet
    for (const c of MAT_CORNERS) {
      const o = matMarkerOrigin(c)
      const box = {
        x0: o.x - q,
        y0: o.y - q,
        x1: o.x + MAT.marker.size + q,
        y1: o.y + MAT.marker.size + q,
      }
      const hits = (r: { x: number; y: number; w: number; h: number }) =>
        r.x < box.x1 && r.x + r.w > box.x0 && r.y < box.y1 && r.y + r.h > box.y0
      expect(hits(white), c).toBe(false)
      for (const cup of cups)
        expect(hits({ x: cup.cx - cup.r, y: cup.cy - cup.r, w: cup.r * 2, h: cup.r * 2 }), c).toBe(
          false,
        )
      expect(box.x0).toBeGreaterThanOrEqual(0)
      expect(box.y1).toBeLessThanOrEqual(210)
    }
    expect([...MAT_IDS].sort()).toEqual([4, 5, 6, 7])
  })

  it('is found in a tilted photo and maps the mat to the image', () => {
    const corners: [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ] = [
      { x: 70, y: 60 },
      { x: 570, y: 40 },
      { x: 600, y: 420 },
      { x: 40, y: 440 },
    ]
    const img = photoOfPlane({ width: 640, height: 480, plane: MAT.page, corners, shade: matShade })
    const found = findMarkers(createDetector(), img, MAT_IDS)
    expect([...found.keys()].sort()).toEqual([4, 5, 6, 7])
    const fit = fitPlane(found, matMarkerCorners, MAT_OUTLINE, img)!
    expect(fit).not.toBeNull()
    const tr = project(fit.homography, { x: 297, y: 0 })
    expect(tr.x).toBeCloseTo(570, -0.5)
    expect(tr.y).toBeCloseTo(40, -0.5)
  })

  it('still fits from two markers when a hand covers the others', () => {
    const corners: [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ] = [
      { x: 40, y: 40 },
      { x: 600, y: 40 },
      { x: 600, y: 440 },
      { x: 40, y: 440 },
    ]
    const img = photoOfPlane({
      width: 640,
      height: 480,
      plane: MAT.page,
      corners,
      shade: (p) => (p.y > 105 ? null : matShade(p)), // the bottom half is covered
    })
    const found = findMarkers(createDetector(), img, MAT_IDS)
    expect(found.size).toBe(2)
    expect(fitPlane(found, matMarkerCorners, MAT_OUTLINE, img)).not.toBeNull()
  })
})
