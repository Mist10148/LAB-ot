// Hand mode in the camera overlay: screen, depth, tray and mask sums (P8-296, P8-298).
import { pose } from './hand.fixture'
import {
  depthOrder,
  focalPx,
  frameToClient,
  hull,
  palmDepthMm,
  PALM_MM,
  pickItem,
  rayToTray,
  widen,
} from './handScene'

const HAND_OPEN = pose()
const frame = { width: 640, height: 480 }

describe('frameToClient (P8-296)', () => {
  it('maps the frame centre to the view centre, unmirrored', () => {
    const rect = { left: 10, top: 20, width: 400, height: 300 }
    expect(frameToClient({ x: 0.5, y: 0.5 }, frame, rect)).toEqual({ x: 210, y: 170 })
    // Left in the frame stays left on screen (the back camera is not a mirror).
    expect(frameToClient({ x: 0.1, y: 0.5 }, frame, rect).x).toBeLessThan(210)
  })
  it('follows the cover crop on a tall view (the sides are cut off)', () => {
    const rect = { left: 0, top: 0, width: 300, height: 600 }
    // Scale 1.25: the frame is 800 px wide on screen, 250 px cut off on each side.
    expect(frameToClient({ x: 0, y: 0 }, frame, rect)).toEqual({ x: -250, y: 0 })
    expect(frameToClient({ x: 1, y: 1 }, frame, rect)).toEqual({ x: 550, y: 600 })
  })
})

describe('depth from the palm (P8-296)', () => {
  it('a palm half as wide in the frame is twice as far', () => {
    const near = palmDepthMm(HAND_OPEN, frame)!
    const far = palmDepthMm(
      HAND_OPEN.map((p) => ({ x: 0.5 + (p.x - 0.5) / 2, y: 0.5 + (p.y - 0.5) / 2 })),
      frame,
    )!
    expect(far / near).toBeCloseTo(2, 5)
  })
  it('matches the pinhole model for a palm of known width', () => {
    const f = focalPx(640)
    const px = 100
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }))
    lm[5] = { x: 0.5, y: 0.5 }
    lm[17] = { x: 0.5 + px / 640, y: 0.5 }
    expect(palmDepthMm(lm, frame)).toBeCloseTo((PALM_MM * f) / px, 5)
  })
  it('is null without the knuckles', () => {
    expect(palmDepthMm([], frame)).toBeNull()
  })
  it('says in front, behind or level, with a tolerance', () => {
    expect(depthOrder(300, 400)).toBe('front')
    expect(depthOrder(500, 400)).toBe('behind')
    expect(depthOrder(430, 400)).toBe('level')
  })
})

describe('rayToTray and pickItem (P8-296)', () => {
  it('meets the tray plane below the camera, and never behind it', () => {
    expect(rayToTray({ x: 0, y: 300, z: 0 }, { x: 0.5, y: -1, z: 0.25 })).toEqual({
      x: 150,
      y: 0,
      z: 75,
    })
    expect(rayToTray({ x: 0, y: 300, z: 0 }, { x: 0, y: 1, z: 0 })).toBeNull()
    expect(rayToTray({ x: 0, y: 300, z: 0 }, { x: 1, y: 0, z: 0 })).toBeNull()
  })
  it('picks the item whose footprint holds the point, the nearest when two overlap', () => {
    const items = [
      { id: 'a', x: 0, z: 0, r: 40 },
      { id: 'b', x: 50, z: 0, r: 40 },
    ]
    expect(pickItem({ x: 5, z: 0 }, items)?.id).toBe('a')
    expect(pickItem({ x: 30, z: 0 }, items)?.id).toBe('b')
    expect(pickItem({ x: 200, z: 0 }, items)).toBeNull()
  })
})

describe('the occlusion mask outline (P8-298)', () => {
  it('is the convex hull, and widening pushes it out from its centre', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
      { x: 1, y: 1 },
    ]
    const h = hull(square)
    expect(h).toHaveLength(4)
    expect(h).not.toContainEqual({ x: 1, y: 1 })
    const w = widen(h, 0.5)
    expect(Math.min(...w.map((p) => p.x))).toBeCloseTo(-0.5)
    expect(Math.max(...w.map((p) => p.x))).toBeCloseTo(2.5)
  })
})
