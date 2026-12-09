/**
 * One camera for two models (P8-295). With Hand mode in the camera overlay, the marker
 * worker (the printed mat, every 120 ms) and the hand landmarker read the same back-camera
 * `<video>`. The marker marks each frame it captures; the hand model skips a frame the
 * marker has just taken, so the two never fight over the same frame on a slow phone. No
 * second camera stream is opened. Pure apart from a WeakMap keyed by the video element.
 */
const taken = new WeakMap<object, number>()

/** A frame the marker took less than this long ago is left to it, ms. */
export const SHARE_MS = 12

/** The marker worker captured a frame from `video` at `t` (performance.now()). */
export function markCapture(video: object, t: number) {
  taken.set(video, t)
}

/** Whether the hand model should leave the frame at `t` to the marker. */
export function markerHas(video: object, t: number): boolean {
  const at = taken.get(video)
  return at !== undefined && t >= at && t - at < SHARE_MS
}
