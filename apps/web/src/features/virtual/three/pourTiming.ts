/** Visual timing for a completed, engine-accepted transfer (milliseconds). */
export const POUR_LIFT_MS = 450
export const POUR_FLOW_MS = 700
export const POUR_RETURN_MS = 500

export function transferProgress(elapsed: number) {
  return Math.max(0, Math.min(1, (elapsed - POUR_LIFT_MS) / POUR_FLOW_MS))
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
