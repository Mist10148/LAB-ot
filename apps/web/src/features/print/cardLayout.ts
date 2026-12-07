/**
 * The printed size card (docs/plans/scan-accuracy.md §7): a credit-card-sized card with
 * one 40 mm ArUco marker (ID 8; the mat uses 4–7, the Paper Mode sheet 0–3). Lying on the
 * table next to the items, its known size lets a scan measure each item in millimetres.
 * Pure, relative imports (Node prints it too).
 */
import type { Point } from '../markers/homography.ts'
import { markerSvg } from '../markers/markers.ts'

export const CARD = {
  /** ISO/IEC 7810 ID-1, mm. */
  page: { w: 85.6, h: 54 },
  marker: { id: 8, size: 40, x: 7, y: 7 },
} as const

export const CARD_IDS: ReadonlySet<number> = new Set([CARD.marker.id])

/** The card marker's four corners in mm, in the detector's order (top-left, clockwise). */
export function cardMarkerCorners(): Point[] {
  const { x, y, size: s } = CARD.marker
  return [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
  ]
}

/** The marker's outline, mm (the plane-fit checks use it). */
export const CARD_OUTLINE: readonly Point[] = cardMarkerCorners()

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The card as SVG in mm. Print at 100% ("actual size"). */
export function sizeCardSvg(title: string, hint: string): string {
  const { w, h } = CARD.page
  const { id, size, x, y } = CARD.marker
  const tx = x + size + 4
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">
<rect x="0.25" y="0.25" width="${w - 0.5}" height="${h - 0.5}" rx="3" fill="#fff" stroke="#888" stroke-width="0.5" stroke-dasharray="2 1.5"/>
${markerSvg(id, x, y, size)}
<text x="${tx}" y="${y + 6}" font-family="sans-serif" font-size="4" font-weight="700">${esc(title)}</text>
<text x="${tx}" y="${y + 13}" font-family="sans-serif" font-size="2.8">${esc(hint)}</text>
<text x="${tx}" y="${y + size}" font-family="sans-serif" font-size="2.4" fill="#555">40 mm</text>
</svg>`
}
