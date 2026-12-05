/**
 * Pointer gesture maths shared by the 2D bench, the 3D bench, the camera overlay and AR
 * (P8-14, P8-21). Pure functions, so they are unit-tested without a browser.
 * Spec: docs/plans/bench-modes-graphics-ar.md
 */

/** A press that moved less than this (CSS px) is a tap, not a drag. */
export const TAP_SLOP_PX = 6
/** Tray scale limits for pinch-to-resize. */
export const MIN_SCALE = 0.5
export const MAX_SCALE = 2
/** A bottle tilted at least this far (degrees from upright) over a cup pours. */
export const POUR_TILT_DEG = 70

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** True when a press that moved (dx, dy) still counts as a tap. */
export function isTap(dx: number, dy: number, slop = TAP_SLOP_PX): boolean {
  return Math.hypot(dx, dy) <= slop
}

export interface Point {
  x: number
  y: number
}

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x)

/** Scale factor of a pinch: current finger distance over the starting distance. */
export function pinchScale(start: [Point, Point], now: [Point, Point]): number {
  const d0 = dist(start[0], start[1])
  return d0 > 0 ? dist(now[0], now[1]) / d0 : 1
}

/**
 * Twist of two fingers in radians (positive = clockwise on screen), wrapped to (-π, π]
 * so crossing the ±180° line doesn't make the tray spin a full turn.
 */
export function twistAngle(start: [Point, Point], now: [Point, Point]): number {
  let a = angle(now[0], now[1]) - angle(start[0], start[1])
  while (a > Math.PI) a -= 2 * Math.PI
  while (a <= -Math.PI) a += 2 * Math.PI
  return a
}

/** Midpoint of two fingers (for a two-finger drag). */
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** New tray scale after a pinch, clamped to 0.5×–2×. */
export function applyPinch(baseScale: number, factor: number): number {
  return clamp(baseScale * factor, MIN_SCALE, MAX_SCALE)
}

/**
 * How far a dragged bottle tilts (degrees) from how close it is to the nearest cup:
 * upright far away, fully tilted (`maxTilt`) right above it. `distance` and `reach` are
 * in the same units (metres in 3D).
 */
export function tiltFor(distance: number, reach: number, maxTilt = 110): number {
  if (distance >= reach) return 0
  return maxTilt * (1 - distance / reach)
}

/** Whether a bottle tilted `tilt` degrees over a target pours now. */
export const pours = (tilt: number) => tilt >= POUR_TILT_DEG
