/**
 * Which model files the detector loads. The bundled models carry their content hash, so a
 * retrained model is never served from an old cache (B-148). An override (VITE_DETECTOR_MODEL_URL)
 * stays a single model with its own label file; an empty override counts as no override.
 */
export function detectorModelUrls(
  override: string | undefined,
  modelHash: string,
  labHash: string,
): string[] {
  const custom = override?.trim()
  if (custom) return [custom]
  return [
    `/models/sinag-detector-v0-coco-320.onnx?v=${modelHash}`,
    `/models/sinag-detector-lab-320.onnx?v=${labHash}`,
  ]
}
