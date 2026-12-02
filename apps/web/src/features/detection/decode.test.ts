import { decodeNms, decodeRaw, iou, letterbox, nms, rgbaToChw, type Detection } from './decode'

const labels = ['person', 'cup', 'bottle']

describe('letterbox', () => {
  it('fits a landscape frame into a square with vertical padding', () => {
    const lb = letterbox(640, 480, 320)
    expect(lb.r).toBe(0.5)
    expect(lb.nw).toBe(320)
    expect(lb.nh).toBe(240)
    expect(lb.dx).toBe(0)
    expect(lb.dy).toBe(40)
  })
})

describe('rgbaToChw', () => {
  it('splits channels into planes and normalizes', () => {
    const rgba = new Uint8ClampedArray([
      255, 0, 51, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
    ])
    const t = rgbaToChw(rgba, 2)
    expect(Array.from(t.slice(0, 4))).toEqual([1, 0, 0, 1])
    expect(Array.from(t.slice(4, 8))).toEqual([0, 1, 0, 1])
    expect(t[8]).toBeCloseTo(0.2)
  })
})

describe('decodeNms', () => {
  it('maps rows back to source pixels and filters by score', () => {
    const lb = letterbox(640, 480, 320)
    const data = new Float32Array([10, 50, 110, 150, 0.9, 1, 0, 0, 5, 5, 0.1, 2])
    const dets = decodeNms(data, 2, lb, labels)
    expect(dets).toHaveLength(1)
    expect(dets[0]).toMatchObject({ label: 'cup', x1: 20, y1: 20, x2: 220, y2: 220 })
  })
})

describe('nms / iou', () => {
  const box = (x1: number, score: number, classId = 1): Detection => ({
    x1,
    y1: 0,
    x2: x1 + 10,
    y2: 10,
    score,
    classId,
    label: labels[classId],
  })
  it('computes IoU', () => {
    expect(iou(box(0, 1), box(0, 1))).toBe(1)
    expect(iou(box(0, 1), box(20, 1))).toBe(0)
  })
  it('suppresses overlapping boxes of the same class only', () => {
    const kept = nms([box(0, 0.9), box(1, 0.8), box(1, 0.7, 2)])
    expect(kept.map((d) => [d.score, d.classId])).toEqual([
      [0.9, 1],
      [0.7, 2],
    ])
  })
})

describe('decodeRaw', () => {
  it('decodes column-major cx,cy,w,h + class scores', () => {
    const anchors = 2
    const C = 3
    const data = new Float32Array((4 + C) * anchors)
    // anchor 0: a cup at (100,100) 40x40 with score .8
    data[0] = 100
    data[anchors] = 100
    data[2 * anchors] = 40
    data[3 * anchors] = 40
    data[(4 + 1) * anchors] = 0.8
    const dets = decodeRaw(data, C, anchors, { r: 1, dx: 0, dy: 0, size: 320 }, labels)
    expect(dets).toHaveLength(1)
    expect(dets[0]).toMatchObject({ label: 'cup', x1: 80, y2: 120 })
  })
})
