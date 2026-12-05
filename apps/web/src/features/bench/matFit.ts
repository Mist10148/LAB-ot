/**
 * "Mat fit" (Job A): the layout used only while the bench stands on the printed reference
 * mat in the camera overlay. Items are drawn at real size elsewhere, so a five-cup bench
 * is about 70 cm wide while the mat is A4. Here every item keeps its real size relative
 * to the others, but the whole bench is drawn smaller by one uniform factor so it fits
 * the paper:
 *
 * - vessels with a cup circle on the mat (the lesson's colour-guide regions, read through
 *   `matParts`, the single source of truth for the printed mat) stand exactly on it;
 * - other vessels share the circles' row, evenly spaced (lessons without a guide);
 * - sources stand in a row in the free strip along the mat's near edge, clear of the
 *   corner markers (covering a marker would lose the tracking).
 *
 * Positions are returned in *unscaled* tray millimetres (`scale × x` is the distance on
 * the paper), so the scene draws real-size items and the caller scales the tray's group.
 * Volumes, levels and the rules engine stay in real mL: only the drawing is smaller.
 * Pure: no React or three.js.
 */
import type { ColorGuide } from '../../content/types.ts'
import { MAT, matParts } from '../print/matLayout.ts'
import type { BenchLayout, PlacedItem } from './layout.ts'

/** Never draw the bench smaller than half size: items would be too small to grab. */
export const MIN_MAT_SCALE = 0.5
/** Space kept between neighbouring items on the paper, mm. */
const GAP_MM = 3
/** Space kept from the page edge, mm. */
const EDGE_MM = 4
/** Row of the cup circles when the lesson has no colour guide, mm from the top edge. */
const DEFAULT_ROW_Y = 100

export interface MatFit {
  /** The layout to draw, in unscaled tray mm (the tray outline is the page). */
  layout: BenchLayout
  /** Uniform drawing scale, MIN_MAT_SCALE–1. */
  scale: number
}

/** The strip each corner marker keeps clear, mm from its page edges. */
export const MARKER_CLEAR = MAT.marker.inset + MAT.marker.size + MAT.marker.quiet

/** Page mm (origin top-left) → tray mm at scale 1 (origin at the mat centre). */
const toTray = (mx: number, my: number) => ({ x: mx - MAT.page.w / 2, z: my - MAT.page.h / 2 })

/** Evenly spread centres for items of radii `r` (already scaled) across [lo, hi]. */
function spread(r: number[], lo: number, hi: number): number[] {
  const used = r.reduce((a, b) => a + 2 * b, 0)
  const gap = r.length > 1 ? Math.max(GAP_MM, (hi - lo - used) / (r.length - 1)) : 0
  const total = used + gap * Math.max(0, r.length - 1)
  let x = (lo + hi) / 2 - total / 2
  return r.map((ri) => {
    const c = x + ri
    x += 2 * ri + gap
    return c
  })
}

/**
 * Fit a real-size layout to the printed mat. `guide` is the lesson's colour guide (its
 * regions are the printed cup circles); without one the vessels share a centre row.
 */
export function fitBenchToMat(
  layout: BenchLayout,
  guide?: ColorGuide | null,
  /** Use this scale instead (the lesson-wide one, so the bench keeps its size from step
   *  to step while the step's sources change). */
  fixedScale?: number,
): MatFit {
  const { w: W, h: H } = MAT.page
  const circles = new Map((guide ? matParts(guide).cups : []).map((c) => [c.id, c]))
  const vessels = layout.items.filter((i) => i.kind === 'vessel')
  const sources = layout.items.filter((i) => i.kind === 'source')

  // Vessel centres on the paper (mm, page coordinates).
  const onCircle = vessels.filter((v) => circles.has(v.id))
  const free = vessels.filter((v) => !circles.has(v.id))
  const rowY = onCircle.length
    ? onCircle.reduce((a, v) => a + circles.get(v.id)!.cy, 0) / onCircle.length
    : DEFAULT_ROW_Y
  const maxVesselR = Math.max(0, ...vessels.map((v) => v.r))
  const maxSourceR = Math.max(0, ...sources.map((s) => s.r))

  // The largest scale each rule allows.
  const limits: number[] = [1]
  // Free vessels spread over the width between the markers; circles are fixed.
  const freeWidth = W - 2 * EDGE_MM
  if (free.length) {
    const sum = free.reduce((a, v) => a + 2 * v.r, 0)
    limits.push((freeWidth - GAP_MM * (free.length - 1)) / sum)
  }
  // Neighbouring circle vessels must not overlap.
  const byX = [...onCircle].sort((a, b) => circles.get(a.id)!.cx - circles.get(b.id)!.cx)
  for (let i = 1; i < byX.length; i++) {
    const a = byX[i - 1]
    const b = byX[i]
    const d = circles.get(b.id)!.cx - circles.get(a.id)!.cx
    limits.push((d - GAP_MM) / (a.r + b.r))
  }
  // Circle vessels stay on the page.
  for (const v of onCircle) {
    const c = circles.get(v.id)!
    const room = Math.min(c.cx - EDGE_MM, W - EDGE_MM - c.cx, c.cy - EDGE_MM, H - EDGE_MM - c.cy)
    limits.push(room / v.r)
  }
  if (sources.length) {
    // The source row fits between the near corner markers…
    const sum = sources.reduce((a, s) => a + 2 * s.r, 0)
    limits.push((W - 2 * MARKER_CLEAR - GAP_MM * (sources.length - 1)) / sum)
    // …and between the vessel row and the near edge.
    limits.push((H - EDGE_MM - rowY - 2 * GAP_MM) / (maxVesselR + 2 * maxSourceR))
  }
  const scale = fixedScale ?? Math.min(1, Math.max(MIN_MAT_SCALE, Math.min(...limits)))

  const placed = new Map<string, PlacedItem>()
  for (const v of onCircle) {
    const c = circles.get(v.id)!
    placed.set(v.id, { ...v, ...unscale(toTray(c.cx, c.cy), scale) })
  }
  if (free.length) {
    const xs = spread(
      free.map((v) => v.r * scale),
      EDGE_MM,
      W - EDGE_MM,
    )
    free.forEach((v, i) => placed.set(v.id, { ...v, ...unscale(toTray(xs[i], rowY), scale) }))
  }
  if (sources.length) {
    const top = rowY + maxVesselR * scale + GAP_MM
    const y = (top + H - EDGE_MM) / 2
    const xs = spread(
      sources.map((s) => s.r * scale),
      MARKER_CLEAR,
      W - MARKER_CLEAR,
    )
    sources.forEach((s, i) => placed.set(s.id, { ...s, ...unscale(toTray(xs[i], y), scale) }))
  }

  return {
    scale,
    layout: {
      // Keep the original order: both benches draw in this order.
      items: layout.items.map((i) => placed.get(i.id) ?? i),
      tray: { width: W / scale, depth: H / scale },
      height: layout.height,
    },
  }
}

const unscale = (p: { x: number; z: number }, s: number) => ({ x: p.x / s, z: p.z / s })

/** Where an item stands on the paper, mm from the page's top-left (for tests and checks). */
export function onPaper(item: Pick<PlacedItem, 'x' | 'z'>, scale: number) {
  return { x: item.x * scale + MAT.page.w / 2, y: item.z * scale + MAT.page.h / 2 }
}
