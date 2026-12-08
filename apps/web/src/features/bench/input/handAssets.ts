/**
 * Hand mode's files (P8-179), kept apart from handRuntime.ts so the app can name them
 * without loading MediaPipe. MP_VERSION must match the installed @mediapipe/tasks-vision
 * (scripts/sync-assets.mjs copies its wasm to public/mediapipe/<version>/; a test checks).
 */
export const MP_VERSION = '0.10.17'
/** What the first use of Hand mode downloads, for the "Downloading…" line. */
export const HAND_DOWNLOAD_MB = 17

/**
 * WebAssembly SIMD, which the one wasm build LAB-ot ships needs (a 30-byte module that
 * uses one SIMD instruction; the same check wasm-feature-detect uses).
 */
export function hasWasmSimd(): boolean {
  try {
    return WebAssembly.validate(
      new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0,
        253, 15, 253, 98, 11,
      ]),
    )
  } catch {
    return false
  }
}
