import { solveHomography } from './homography'
import {
  focalFromFov,
  focalFromHomography,
  OneEuro,
  planePoint,
  poseFromHomography,
  type Vec3,
} from './pose'

/** Project plane points (mm) through a known camera: rotation about x then y, translation. */
function view(f: number, cx: number, cy: number, tiltDeg: number, yawDeg: number, t: Vec3) {
  const a = (tiltDeg * Math.PI) / 180
  const b = (yawDeg * Math.PI) / 180
  // Plane axes in the camera: tilted back about x (the far edge recedes), turned about y.
  const rx = (v: Vec3): Vec3 => [
    v[0],
    v[1] * Math.cos(a) - v[2] * Math.sin(a),
    v[1] * Math.sin(a) + v[2] * Math.cos(a),
  ]
  const ry = (v: Vec3): Vec3 => [
    v[0] * Math.cos(b) + v[2] * Math.sin(b),
    v[1],
    -v[0] * Math.sin(b) + v[2] * Math.cos(b),
  ]
  const R = (v: Vec3) => ry(rx(v))
  const r1 = R([1, 0, 0])
  const r2 = R([0, 1, 0])
  const project = (x: number, y: number) => {
    const P: Vec3 = [
      t[0] + r1[0] * x + r2[0] * y,
      t[1] + r1[1] * x + r2[1] * y,
      t[2] + r1[2] * x + r2[2] * y,
    ]
    return { x: cx + (f * P[0]) / P[2], y: cy + (f * P[1]) / P[2] }
  }
  const plane = [
    { x: 0, y: 0 },
    { x: 297, y: 0 },
    { x: 297, y: 210 },
    { x: 0, y: 210 },
    { x: 148, y: 105 },
  ]
  const H = solveHomography(
    plane,
    plane.map((p) => project(p.x, p.y)),
  )!
  return { H, r1, r2 }
}

describe('plane pose from a homography (P5-04)', () => {
  const W = 640
  const Hh = 480
  const f = focalFromFov(W, 66)

  it('recovers the focal length from a tilted view', () => {
    const { H } = view(f, W / 2, Hh / 2, -40, 15, [-150, -60, 520])
    expect(focalFromHomography(H, W / 2, Hh / 2)).toBeCloseTo(f, -1)
  })

  it('gives up on the focal length for a straight-on view', () => {
    const { H } = view(f, W / 2, Hh / 2, 0, 0, [-150, -105, 500])
    expect(focalFromHomography(H, W / 2, Hh / 2)).toBeNull()
  })

  it('recovers the plane axes and position', () => {
    const t: Vec3 = [-150, -60, 520]
    const { H, r1, r2 } = view(f, W / 2, Hh / 2, -40, 15, t)
    const pose = poseFromHomography(H, f, W / 2, Hh / 2)!
    for (let i = 0; i < 3; i++) {
      expect(pose.r1[i]).toBeCloseTo(r1[i], 3)
      expect(pose.r2[i]).toBeCloseTo(r2[i], 3)
      expect(pose.t[i]).toBeCloseTo(t[i], 0)
    }
    // The mat's centre, 520 mm or so in front of the camera.
    expect(planePoint(pose, 148.5, 105)[2]).toBeGreaterThan(400)
  })

  it('keeps the plane in front of the camera', () => {
    const { H } = view(f, W / 2, Hh / 2, -30, 0, [-150, -60, 400])
    const neg = H.map((v) => -v)
    expect(poseFromHomography(neg, f, W / 2, Hh / 2)!.t[2]).toBeGreaterThan(0)
  })
})

describe('one-euro filter', () => {
  it('smooths jitter at rest and follows a move', () => {
    const f1 = new OneEuro(1, 0.05)
    let out = 0
    for (let i = 0; i < 30; i++) out = f1.filter(100 + (i % 2 ? 2 : -2), i * 33)
    expect(Math.abs(out - 100)).toBeLessThan(1.5)
    for (let i = 30; i < 60; i++) out = f1.filter(300, i * 33)
    expect(out).toBeGreaterThan(290)
  })
})
