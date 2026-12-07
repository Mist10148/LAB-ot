/**
 * The label shown for the detector's runtime ("WEBGPU · 40 ms"). Each model may land on a
 * different runtime (WebGPU can refuse one model and accept the other), so the label names
 * both when they differ instead of reporting the slower one for all (B-163).
 */
export function backendLabel(perModel: readonly string[]): string {
  const kinds = [...new Set(perModel)]
  return kinds.length ? kinds.join('+') : 'none'
}
