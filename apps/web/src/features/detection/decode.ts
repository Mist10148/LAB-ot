/**
 * YOLO output decoding (pure functions, shared by the worker and tests).
 * Supports both Ultralytics ONNX export layouts:
 *  - nms=True  -> [1, N, 6]  rows of x1, y1, x2, y2, score, class (input-pixel coords)
 *  - raw       -> [1, 4 + C, A] columns of cx, cy, w, h, class scores...
 */

export interface Letterbox {
  /** Scale from source pixels to model input pixels. */
  r: number
  dx: number
  dy: number
  /** Model input size (square). */
  size: number
}

export interface Detection {
  /** Box in source-image pixels. */
  x1: number
  y1: number
  x2: number
  y2: number
  score: number
  classId: number
  label: string
  /** Colour signature of the box (appearance.ts, P8-127), when the worker computed one. */
  app?: number[]
}

/** Compute letterbox parameters to fit a w×h image into a size×size square. */
export function letterbox(
  w: number,
  h: number,
  size: number,
): Letterbox & { nw: number; nh: number } {
  const r = Math.min(size / w, size / h)
  const nw = Math.round(w * r)
  const nh = Math.round(h * r)
  return { r, nw, nh, dx: (size - nw) / 2, dy: (size - nh) / 2, size }
}

/** Convert RGBA pixels (size×size) to a CHW float32 tensor in [0, 1]. */
export function rgbaToChw(rgba: Uint8ClampedArray, size: number): Float32Array {
  const area = size * size
  const out = new Float32Array(3 * area)
  for (let i = 0; i < area; i++) {
    out[i] = rgba[i * 4] / 255
    out[area + i] = rgba[i * 4 + 1] / 255
    out[2 * area + i] = rgba[i * 4 + 2] / 255
  }
  return out
}

function unletter(v: number, d: number, r: number) {
  return (v - d) / r
}

/** Decode the NMS-embedded output [1, N, 6]. */
export function decodeNms(
  data: Float32Array,
  rows: number,
  lb: Letterbox,
  labels: readonly string[],
  minScore = 0.35,
): Detection[] {
  const out: Detection[] = []
  for (let i = 0; i < rows; i++) {
    const o = i * 6
    const score = data[o + 4]
    if (score < minScore) continue
    const classId = Math.round(data[o + 5])
    out.push({
      x1: unletter(data[o], lb.dx, lb.r),
      y1: unletter(data[o + 1], lb.dy, lb.r),
      x2: unletter(data[o + 2], lb.dx, lb.r),
      y2: unletter(data[o + 3], lb.dy, lb.r),
      score,
      classId,
      label: labels[classId] ?? String(classId),
    })
  }
  return out
}

export function iou(a: Detection, b: Detection): number {
  const iw = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1))
  const ih = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
  const inter = iw * ih
  const union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter
  return union <= 0 ? 0 : inter / union
}

/** Class-aware greedy non-maximum suppression. */
export function nms(dets: Detection[], iouThreshold = 0.45): Detection[] {
  const sorted = [...dets].sort((a, b) => b.score - a.score)
  const keep: Detection[] = []
  for (const d of sorted) {
    if (keep.every((k) => k.classId !== d.classId || iou(k, d) < iouThreshold)) keep.push(d)
  }
  return keep
}

/** Decode the raw output [1, 4 + C, A] and run NMS in JS. */
export function decodeRaw(
  data: Float32Array,
  numClasses: number,
  anchors: number,
  lb: Letterbox,
  labels: readonly string[],
  minScore = 0.35,
): Detection[] {
  const dets: Detection[] = []
  for (let i = 0; i < anchors; i++) {
    let best = 0
    let cls = -1
    for (let k = 0; k < numClasses; k++) {
      const s = data[(4 + k) * anchors + i]
      if (s > best) {
        best = s
        cls = k
      }
    }
    if (best < minScore) continue
    const cx = data[i]
    const cy = data[anchors + i]
    const w = data[2 * anchors + i]
    const h = data[3 * anchors + i]
    dets.push({
      x1: unletter(cx - w / 2, lb.dx, lb.r),
      y1: unletter(cy - h / 2, lb.dy, lb.r),
      x2: unletter(cx + w / 2, lb.dx, lb.r),
      y2: unletter(cy + h / 2, lb.dy, lb.r),
      score: best,
      classId: cls,
      label: labels[cls] ?? String(cls),
    })
  }
  return nms(dets)
}
