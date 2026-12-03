import { iou, type Detection } from './decode'

/** Prefer a confirmed equipment beaker over a generic cup box for the same object. */
export function mergeDetections(detections: Detection[]): Detection[] {
  const beakers = detections.filter((d) => d.label === 'lab_beaker' && d.score >= 0.5)
  return detections.filter(
    (d) => !(['cup', 'wine glass'].includes(d.label) && beakers.some((b) => iou(b, d) >= 0.5)),
  )
}
