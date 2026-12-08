import type { PourVia } from '@/features/bench/interaction'

/** Visual timing for a completed, engine-accepted transfer (milliseconds). */
export const POUR_LIFT_MS = 450
export const POUR_FLOW_MS = 700
export const POUR_RETURN_MS = 500

/**
 * Did the student pour this by hand? Then nothing is scripted: the stream is already
 * flowing, so the levels follow it from the event on, with no lift first (P8-198).
 */
export const byHand = (event: { via?: PourVia } | null | undefined) =>
  event?.via === 'tilt' || event?.via === 'drag'

/** How far the engine's amount has moved, 0 to 1, `elapsed` ms after its event. */
export function transferProgress(elapsed: number, event?: { via?: PourVia } | null) {
  const lift = byHand(event) ? 0 : POUR_LIFT_MS
  return Math.max(0, Math.min(1, (elapsed - lift) / POUR_FLOW_MS))
}

export function pourPoseWeight(elapsed: number) {
  const smooth = (n: number) => {
    const t = Math.max(0, Math.min(1, n))
    return t * t * (3 - 2 * t)
  }
  if (elapsed < POUR_LIFT_MS) return smooth(elapsed / POUR_LIFT_MS)
  if (elapsed < POUR_LIFT_MS + POUR_FLOW_MS) return 1
  return 1 - smooth((elapsed - POUR_LIFT_MS - POUR_FLOW_MS) / POUR_RETURN_MS)
}

/**
 * The volume a vessel draws while it eases to `target`. Progress toward one target never
 * goes back, so the pour clock restarting (another tap, another vessel's pour) before the
 * new volume arrives cannot drop the level to an older value (B-190, B-192).
 */
export function easeLevel(
  s: { ml: number; from: number; to: number; k: number },
  target: number,
  progress: number,
) {
  if (target !== s.to) {
    s.from = s.ml
    s.to = target
    s.k = 0
  }
  s.k = Math.max(s.k, progress)
  s.ml = s.from + (target - s.from) * s.k
  return s.ml
}
