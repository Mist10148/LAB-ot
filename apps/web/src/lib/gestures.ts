/**
 * Pointer gesture maths shared by the 2D bench, the 3D bench and AR (P8-14, P8-21).
 * Pure functions, so they are unit-tested without a browser.
 */

/** A press that moved less than this (CSS px) is a tap, not a drag. */
export const TAP_SLOP_PX = 6

/** True when a press that moved (dx, dy) still counts as a tap. */
export function isTap(dx: number, dy: number, slop = TAP_SLOP_PX): boolean {
  return Math.hypot(dx, dy) <= slop
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
