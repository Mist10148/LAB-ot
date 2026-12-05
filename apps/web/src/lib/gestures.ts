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

export type GestureEvent =
  | { type: 'tap'; at: Point }
  | { type: 'pan'; dx: number; dy: number; at: Point }
  | { type: 'transform'; scale: number; twist: number; dx: number; dy: number }
  | { type: 'end' }

/**
 * Turns raw pointers into gestures (P8-23). One finger that moves past the tap slop pans
 * (deltas since the press); two fingers pinch and twist (relative to when the second
 * finger landed). A press that never moved and lifts with no other finger down is a tap,
 * so a gesture never also counts as a tap (and never pours).
 */
export class GestureTracker {
  private pointers = new Map<number, Point>()
  private start = new Map<number, Point>()
  private moved = false
  private multi = false
  private pairStart: [Point, Point] | null = null

  constructor(private emit: (e: GestureEvent) => void) {}

  get active() {
    return this.pointers.size > 0
  }

  down(id: number, at: Point) {
    this.pointers.set(id, at)
    this.start.set(id, at)
    if (this.pointers.size >= 2) {
      this.multi = true
      this.pairStart = this.pair()
    }
  }

  move(id: number, at: Point) {
    if (!this.pointers.has(id)) return
    this.pointers.set(id, at)
    if (this.pointers.size >= 2 && this.pairStart) {
      const now = this.pair()!
      const m0 = midpoint(...this.pairStart)
      const m1 = midpoint(...now)
      this.emit({
        type: 'transform',
        scale: pinchScale(this.pairStart, now),
        twist: twistAngle(this.pairStart, now),
        dx: m1.x - m0.x,
        dy: m1.y - m0.y,
      })
      return
    }
    if (this.multi) return
    const s = this.start.get(id)!
    if (!this.moved && isTap(at.x - s.x, at.y - s.y)) return
    this.moved = true
    this.emit({ type: 'pan', dx: at.x - s.x, dy: at.y - s.y, at })
  }

  up(id: number, at?: Point) {
    if (!this.pointers.has(id)) return
    const last = at ?? this.pointers.get(id)!
    this.pointers.delete(id)
    this.start.delete(id)
    if (this.pointers.size === 0) {
      const wasTap = !this.moved && !this.multi
      this.moved = false
      this.multi = false
      this.pairStart = null
      this.emit(wasTap ? { type: 'tap', at: last } : { type: 'end' })
    } else if (this.pointers.size === 1) {
      // One finger left after a pinch: keep it from panning until all fingers lift.
      this.pairStart = null
    }
  }

  cancel() {
    const was = this.active
    this.pointers.clear()
    this.start.clear()
    this.moved = false
    this.multi = false
    this.pairStart = null
    if (was) this.emit({ type: 'end' })
  }

  private pair(): [Point, Point] | null {
    const [a, b] = [...this.pointers.values()]
    return a && b ? [a, b] : null
  }
}
