/**
 * Higher detail on fast devices (docs/plans/scan-accuracy.md §6): besides the full frame,
 * each frame also runs on one tile of a 2×2 grid with 20% overlap, in turn (slicing-aided
 * inference, Akyon et al. 2022). A small item (a dropper, a test tube, a spoon) is then
 * twice as large in the model's 320 px input. Tile boxes are mapped back to the frame and
 * merged with the full frame's by per-class NMS. Pure, relative imports only.
 */
import type { Detection } from './decode.ts'
import { iouBox } from './fusion.ts'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Tiles per frame on a fast device. */
export const TILE_COUNT = 4

/** Tile `i` (0–3, row by row) of a `w`×`h` frame, overlapping its neighbours by `overlap`. */
export function tileRect(i: number, w: number, h: number, overlap = 0.2): Rect {
  const tw = Math.round((w * (1 + overlap)) / 2)
  const th = Math.round((h * (1 + overlap)) / 2)
  const col = i % 2
  const row = Math.floor(i / 2) % 2
  return { x: col ? w - tw : 0, y: row ? h - th : 0, w: tw, h: th }
}

/** Boxes found in a tile (in the tile's own pixels) in frame pixels. */
export function fromTile(dets: readonly Detection[], tile: Rect): Detection[] {
  return dets.map((d) => ({
    ...d,
    x1: d.x1 + tile.x,
    y1: d.y1 + tile.y,
    x2: d.x2 + tile.x,
    y2: d.y2 + tile.y,
  }))
}

/**
 * The full frame's boxes plus a tile's, one per object: where a tile box and a frame box
 * of the same class overlap by `iou`, the higher score stays. An item cut by the tile's
 * edge is the frame's box (the tile only adds what the frame missed).
 */
export function mergeTile(
  full: readonly Detection[],
  tile: readonly Detection[],
  iou = 0.5,
): Detection[] {
  const out = [...full]
  for (const t of tile) {
    const same = out.findIndex((f) => f.label === t.label && iouBox(f, t) >= iou)
    if (same < 0) out.push(t)
    else if (t.score > out[same].score) out[same] = t
  }
  return out
}

/** Whether a device runs tiles: Auto tier High, or a COCO run under 60 ms. */
export const tilesFit = (tier: 'low' | 'medium' | 'high', lastMs: number | null) =>
  tier === 'high' || (tier === 'medium' && lastMs !== null && lastMs < 60)
