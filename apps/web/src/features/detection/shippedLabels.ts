import coco from '../../../public/models/sinag-detector-v0-coco-320.labels.json'
import lab from '../../../public/models/sinag-detector-lab-320.labels.json'

/**
 * The classes the app's default detector pair can really see (P8-208). `materials.json`
 * and `labbook.json` also name classes for models that are not shipped yet (`cup_clear`,
 * `balloon`, `baking_soda`…), so "has a detect class" is not the same as "can be scanned".
 * Only these labels count. With `VITE_DETECTOR_MODEL_URL` (one custom model) the labels
 * are unknown at build time, so every named class is treated as scannable there.
 */
export const SHIPPED_LABELS: ReadonlySet<string> = new Set([...coco.labels, ...lab.labels])

const customModel = !!import.meta.env.VITE_DETECTOR_MODEL_URL

/** Can the running detector see at least one of these classes? */
export function isScannable(
  classes: readonly string[],
  labels: ReadonlySet<string> = SHIPPED_LABELS,
  custom = customModel,
): boolean {
  if (custom) return classes.length > 0
  return classes.some((c) => labels.has(c))
}
