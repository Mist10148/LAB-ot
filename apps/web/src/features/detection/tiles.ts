/**
 * Higher detail on fast devices (docs/plans/scan-accuracy.md §6): besides the full frame,
 * each frame also runs on one tile of a 2×2 grid with 20% overlap, in turn (slicing-aided
 * inference, Akyon et al. 2022). A small item (a dropper, a test tube, a spoon) is then
 * twice as large in the model's 320 px input. Tile boxes are mapped back to the frame and
 * merged with the full frame's by per-class NMS. Pure, relative imports only.
 */
import type { Detection } from './decode.ts'
import { familyOf, INSIDE, iosBox, iouBox } from './fusion.ts'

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

/** A tile box this close to an inner tile edge, px, was cut by the tile. */
const EDGE_PX = 3

/**
 * Boxes found in a tile (in the tile's own pixels) in frame pixels. A box touching an
 * edge of the tile that is not an edge of the frame shows only part of an item, which the
 * full frame or another tile sees whole: it is dropped, or it would count as one more.
 */
export function fromTile(
  dets: readonly Detection[],
  tile: Rect,
  frame?: { width: number; height: number },
): Detection[] {
  const cut = (d: Detection) =>
    !!frame &&
    ((tile.x > 0 && d.x1 <= EDGE_PX) ||
      (tile.y > 0 && d.y1 <= EDGE_PX) ||
      (tile.x + tile.w < frame.width && d.x2 >= tile.w - EDGE_PX) ||
      (tile.y + tile.h < frame.height && d.y2 >= tile.h - EDGE_PX))
  return dets
    .filter((d) => !cut(d))
    .map((d) => ({
      ...d,
      x1: d.x1 + tile.x,
      y1: d.y1 + tile.y,
      x2: d.x2 + tile.x,
      y2: d.y2 + tile.y,
    }))
}

/**
 * The full frame's boxes plus a tile's, one per object: where a tile box and a frame box
 * of the same family overlap by `iou` (or one lies inside the other), the higher score stays. An item cut by the tile's
 * edge is the frame's box (the tile only adds what the frame missed).
 */
export function mergeTile(
  full: readonly Detection[],
  tile: readonly Detection[],
  iou = 0.5,
): Detection[] {
  const out = [...full]
  for (const t of tile) {
    const same = out.findIndex(
      (f) =>
        familyOf(f.label) === familyOf(t.label) && (iouBox(f, t) >= iou || iosBox(f, t) >= INSIDE),
    )
    if (same < 0) out.push(t)
    else if (t.score > out[same].score) out[same] = t
  }
  return out
}

/** Whether a device runs tiles: Auto tier High, or a COCO run under 60 ms. */
export const tilesFit = (tier: 'low' | 'medium' | 'high', lastMs: number | null) =>
  tier === 'high' || (tier === 'medium' && lastMs !== null && lastMs < 60)
