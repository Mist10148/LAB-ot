/**
 * Hand mode in the camera overlay (P8-296, P8-298): where a hand seen by the back camera
 * is on screen and on the tray. Pure, so each step is tested on its own.
 *
 * - The back camera is not mirrored: a landmark (0–1 in the frame) lands on screen through
 *   the same `object-fit: cover` crop the overlay video uses (`coverTransform`).
 * - The scene's own raycaster picks what is under that screen point (the 3D camera is
 *   already posed on the printed mat by `AnchorToMat`), as it does for a finger. `rayToTray`
 *   and `pickItem` do the same sums for tests and for the dev readout.
 * - Depth comes from the palm's width (landmarks 5 to 17, about 80 mm on a hand) and the
 *   camera's focal length: rough, so it only says in front of, behind or level with an item.
 * - The occlusion mask is the hull of the 21 landmarks, made a little wider, in screen pixels.
 */
import { coverTransform, type Size, type ViewRect } from '@/features/camera/cover'
import type { Landmarks, Pt } from './hand'

/** Index knuckle to little-finger knuckle on a hand, mm (a child's is nearer 65). */
export const PALM_MM = 80
/** A phone back camera's horizontal field of view, degrees (typical, not measured). */
export const DEFAULT_HFOV_DEG = 63
/** In front of or behind an item only when the depth differs by more than this, mm. */
export const DEPTH_TOLERANCE_MM = 60

/** A landmark (0–1 in the camera frame) in client pixels on the overlay video's rectangle. */
export function frameToClient(p: Pt, frame: Size, rect: ViewRect): { x: number; y: number } {
  const { scale, dx, dy } = coverTransform(frame, rect)
  return {
    x: rect.left + p.x * frame.width * scale + dx,
    y: rect.top + p.y * frame.height * scale + dy,
  }
}

/** The camera's focal length in pixels for a frame this wide. */
export function focalPx(frameWidth: number, hfovDeg = DEFAULT_HFOV_DEG) {
  return frameWidth / 2 / Math.tan(((hfovDeg / 2) * Math.PI) / 180)
}

/** How far the hand is from the camera, mm, from the palm's width in the frame; null if unseen. */
export function palmDepthMm(lm: Landmarks, frame: Size, hfovDeg = DEFAULT_HFOV_DEG) {
  const a = lm[5]
  const b = lm[17]
  if (!a || !b) return null
  const px = Math.hypot((a.x - b.x) * frame.width, (a.y - b.y) * frame.height)
  if (px < 1) return null
  return (PALM_MM * focalPx(frame.width, hfovDeg)) / px
}

/** The hand against an item at `itemMm` from the camera: nearer, farther, or about level. */
export function depthOrder(
  handMm: number,
  itemMm: number,
  tolerance = DEPTH_TOLERANCE_MM,
): 'front' | 'behind' | 'level' {
  if (handMm < itemMm - tolerance) return 'front'
  if (handMm > itemMm + tolerance) return 'behind'
  return 'level'
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

/** Where a ray from `origin` along `dir` meets the tray plane (y = `planeY`), or null. */
export function rayToTray(origin: Vec3, dir: Vec3, planeY = 0): Vec3 | null {
  if (Math.abs(dir.y) < 1e-9) return null
  const t = (planeY - origin.y) / dir.y
  if (t <= 0) return null
  return { x: origin.x + dir.x * t, y: planeY, z: origin.z + dir.z * t }
}

/** The item whose footprint holds the point (tray mm), the nearest centre first; or null. */
export function pickItem<T extends { id: string; x: number; z: number; r: number }>(
  at: { x: number; z: number },
  items: readonly T[],
): T | null {
  let best: T | null = null
  let bestD = Infinity
  for (const it of items) {
    const d = Math.hypot(at.x - it.x, at.z - it.z)
    if (d <= it.r && d < bestD) {
      best = it
      bestD = d
    }
  }
  return best
}

/** The convex hull of some points, anticlockwise (monotone chain). */
export function hull(points: readonly { x: number; y: number }[]): { x: number; y: number }[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  if (p.length < 3) return p
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: Pt[] = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0)
      lower.pop()
    lower.push(q)
  }
  const upper: Pt[] = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0)
      upper.pop()
    upper.push(q)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)].map(({ x, y }) => ({ x, y }))
}

/** A hull pushed out from its centre by `k` (0.12 = 12% wider), so a finger's edge is covered. */
export function widen(poly: readonly { x: number; y: number }[], k: number) {
  if (!poly.length) return []
  const cx = poly.reduce((s, q) => s + q.x, 0) / poly.length
  const cy = poly.reduce((s, q) => s + q.y, 0) / poly.length
  return poly.map((q) => ({ x: cx + (q.x - cx) * (1 + k), y: cy + (q.y - cy) * (1 + k) }))
}

/** The mask is drawn only when the model keeps up: at this many frames a second or more. */
export const MASK_MIN_FPS = 20
