/**
 * Types for the vendored js-aruco2 detector (aruco.js), covering only what Paper Mode uses.
 */
export interface ArucoPoint {
  x: number
  y: number
}

export interface ArucoMarker {
  id: number
  /** Corners in image pixels, starting at the marker's own top-left and going clockwise. */
  corners: ArucoPoint[]
  hammingDistance: number
}

export interface ArucoImage {
  width: number
  height: number
  data: Uint8ClampedArray | Uint8Array | number[]
}

export interface ArucoDictionary {
  /** Marker side in cells, including the black border. */
  markSize: number
  nBits: number
  tau: number
  /** One bit string per ID, row by row, without the border. */
  codeList: string[]
}

export interface ArucoDetector {
  detect(image: ArucoImage): ArucoMarker[]
}

export declare const AR: {
  Dictionary: new (name: string) => ArucoDictionary
  Detector: new (config?: { dictionaryName?: string; maxHammingDistance?: number }) => ArucoDetector
}
