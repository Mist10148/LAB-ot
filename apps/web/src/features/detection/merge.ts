import { iou, type Detection } from './decode.ts'

/**
 * Prefer a confirmed equipment beaker over a generic cup box for the same object.
 * Kept as the evaluation baseline (scripts/eval-scan.ts compares against it); the app fuses
 * both models with fusion.ts since P8-89.
 */
export function mergeDetections(detections: Detection[]): Detection[] {
  const beakers = detections.filter((d) => d.label === 'lab_beaker' && d.score >= 0.5)
  return detections.filter(
    (d) => !(['cup', 'wine glass'].includes(d.label) && beakers.some((b) => iou(b, d) >= 0.5)),
  )
}
