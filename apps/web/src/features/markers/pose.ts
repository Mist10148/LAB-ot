/**
 * Camera pose of a printed plane from its homography (P5-04): where the reference mat is
 * relative to the phone's camera, so the 3D tray can sit on it over the camera feed.
 *
 * The homography H maps the plane (mm) to the image (px). With the principal point at
 * the image centre and square pixels, H ~ K [r1 r2 t], K = diag(f, f, 1):
 * - the focal length f follows from r1 ⟂ r2 when the plane is seen at an angle
 *   (Zhang 2000); a phone held straight above the mat gives no information, so a
 *   typical phone field of view is assumed then;
 * - r1, r2 and t follow from K⁻¹ H, then r3 = r1 × r2, re-orthonormalised.
 * Pure maths, OpenCV camera convention (x right, y down, z forward), millimetres.
 */
import type { Homography } from './homography'

export type Vec3 = [number, number, number]
export type Mat3 = [Vec3, Vec3, Vec3] // rows

/** A typical phone rear camera's horizontal field of view, degrees. */
export const DEFAULT_HFOV_DEG = 65

/** Focal length (px) for a horizontal field of view across `width` px. */
export const focalFromFov = (width: number, hfovDeg = DEFAULT_HFOV_DEG) =>
  width / 2 / Math.tan((hfovDeg * Math.PI) / 360)

/** H with the principal point moved to the origin. */
function centred(H: Homography, cx: number, cy: number): number[] {
  const [a, b, c, d, e, f, g, h, i] = H
  return [a - cx * g, b - cx * h, c - cx * i, d - cy * g, e - cy * h, f - cy * i, g, h, i]
}

/**
 * Focal length from one view of a plane, or null when the view is too straight-on to
 * tell (or the result is implausible).
 */
export function focalFromHomography(H: Homography, cx: number, cy: number): number | null {
  const m = centred(H, cx, cy)
  // Columns h1 = (m0, m3, m6), h2 = (m1, m4, m7).
  const denom = m[6] * m[7]
  if (Math.abs(denom) < 1e-12) return null
  const f2 = -(m[0] * m[1] + m[3] * m[4]) / denom
  if (!(f2 > 0)) return null
  const f = Math.sqrt(f2)
  // Plausible phone cameras: 40°–100° horizontal field of view on this image.
  const w = cx * 2
  return f > focalFromFov(w, 100) && f < focalFromFov(w, 40) ? f : null
}

const norm = (v: Vec3) => Math.hypot(v[0], v[1], v[2])
const scale = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export interface PlanePose {
  /** Columns: the plane's x axis, y axis and normal, in camera coordinates. */
  r1: Vec3
  r2: Vec3
  r3: Vec3
  /** Where the plane's origin (its top-left corner) is, mm, camera coordinates. */
  t: Vec3
}

/** The plane's pose from its homography and the focal length. */
export function poseFromHomography(
  H: Homography,
  f: number,
  cx: number,
  cy: number,
): PlanePose | null {
  const m = centred(H, cx, cy)
  const kinv = (c: number): Vec3 => [m[c] / f, m[c + 3] / f, m[c + 6]]
  const h1 = kinv(0)
  const h2 = kinv(1)
  const h3 = kinv(2)
  const l1 = norm(h1)
  const l2 = norm(h2)
  if (!(l1 > 0 && l2 > 0)) return null
  const lambda = 2 / (l1 + l2)
  let r1 = scale(h1, lambda)
  let r2 = scale(h2, lambda)
  let t = scale(h3, lambda)
  // The plane is in front of the camera.
  if (t[2] < 0) {
    r1 = scale(r1, -1)
    r2 = scale(r2, -1)
    t = scale(t, -1)
  }
  // Re-orthonormalise (noise makes r1, r2 slightly non-perpendicular).
  r1 = scale(r1, 1 / norm(r1))
  r2 = sub(r2, scale(r1, dot(r1, r2)))
  r2 = scale(r2, 1 / norm(r2))
  const r3 = cross(r1, r2)
  return { r1, r2, r3, t }
}

/** A point of the plane (mm) in camera coordinates. */
export const planePoint = (p: PlanePose, x: number, y: number): Vec3 => [
  p.t[0] + p.r1[0] * x + p.r2[0] * y,
  p.t[1] + p.r1[1] * x + p.r2[1] * y,
  p.t[2] + p.r1[2] * x + p.r2[2] * y,
]

// ---------------------------------------------------------------- smoothing

/**
 * The one-euro filter (Casiez, Roussel & Vogel 2012): smooths jitter when the value is
 * still, follows quickly when it moves. `minCutoff` (Hz) sets the smoothing at rest,
 * `beta` how fast the cutoff rises with speed.
 */
export class OneEuro {
  private x: number | null = null
  private dx = 0
  private t = 0

  constructor(
    private minCutoff = 1.2,
    private beta = 0.02,
    private dCutoff = 1,
  ) {}

  private static alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }

  filter(value: number, timeMs: number): number {
    if (this.x === null) {
      this.x = value
      this.t = timeMs
      return value
    }
    const dt = Math.max(1e-3, (timeMs - this.t) / 1000)
    this.t = timeMs
    const dx = (value - this.x) / dt
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (dx - this.dx)
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx)
    this.x += OneEuro.alpha(cutoff, dt) * (value - this.x)
    return this.x
  }

  reset() {
    this.x = null
    this.dx = 0
  }
}
