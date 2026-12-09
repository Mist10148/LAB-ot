/**
 * Where a box from the camera frame lands on screen when the video is drawn with
 * `object-fit: cover` (P8-286). Cover scales the frame up until it fills the view and crops
 * what spills over, centred, so the percent-of-frame maths used for an uncropped video no
 * longer lines up. Pure, so it is tested on wide, tall and square frames.
 */
export interface Size {
  width: number
  height: number
}
export interface FrameBox {
  x1: number
  y1: number
  x2: number
  y2: number
}
export interface ViewRect {
  left: number
  top: number
  width: number
  height: number
}

/** The scale and offset that map frame pixels to view pixels under `object-fit: cover`. */
export function coverTransform(frame: Size, view: Size) {
  if (frame.width <= 0 || frame.height <= 0 || view.width <= 0 || view.height <= 0)
    return { scale: 1, dx: 0, dy: 0 }
  const scale = Math.max(view.width / frame.width, view.height / frame.height)
  return {
    scale,
    dx: (view.width - frame.width * scale) / 2,
    dy: (view.height - frame.height * scale) / 2,
  }
}

/** A frame box in view pixels. Parts outside the view are cut off (null when none is left). */
export function coverBox(box: FrameBox, frame: Size, view: Size): ViewRect | null {
  const { scale, dx, dy } = coverTransform(frame, view)
  const x1 = Math.max(0, box.x1 * scale + dx)
  const y1 = Math.max(0, box.y1 * scale + dy)
  const x2 = Math.min(view.width, box.x2 * scale + dx)
  const y2 = Math.min(view.height, box.y2 * scale + dy)
  if (x2 <= x1 || y2 <= y1) return null
  return { left: x1, top: y1, width: x2 - x1, height: y2 - y1 }
}
