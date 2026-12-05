/**
 * Finds the reference mat's markers off the main thread (P5-04): the camera overlay
 * posts a downscaled frame about eight times a second and gets the markers back.
 */
import { MAT_IDS } from '../print/matLayout'
import { createDetector, findMarkers } from './markers'

export interface MarkerFrame {
  id: number
  width: number
  height: number
  data: ArrayBuffer
}
export interface MarkerResult {
  id: number
  markers: { id: number; corners: { x: number; y: number }[] }[]
}

const detector = createDetector()

self.onmessage = (e: MessageEvent<MarkerFrame>) => {
  const { id, width, height, data } = e.data
  let markers: MarkerResult['markers'] = []
  try {
    const found = findMarkers(
      detector,
      { width, height, data: new Uint8ClampedArray(data) },
      MAT_IDS,
    )
    markers = [...found].map(([mid, m]) => ({ id: mid, corners: m.corners }))
  } catch {
    // A frame the detector can't read is simply a frame without markers.
  }
  ;(self as DedicatedWorkerGlobalScope).postMessage({ id, markers } satisfies MarkerResult)
}
