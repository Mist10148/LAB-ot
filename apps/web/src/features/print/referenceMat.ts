/**
 * Printable colour reference mat (P2-12), generated from a lesson's colour guide: the
 * mat is the camera frame (`matLayout.ts`), so its white strip and cup circles are the
 * regions the camera reads, and its four ArUco corner markers let the colour reader and
 * the camera overlay find it (P3-05, P5-04).
 *
 * Pure (relative imports, the vendored dictionary only), so the same code renders in the
 * app (/print) and in `scripts/export-print.mjs`, which writes docs/print/*.svg.
 *
 * A4 landscape, units in mm. Print at 100% ("actual size"), not "fit to page".
 */
import type { ColorBand, ColorGuide } from '../../content/types.ts'
import { markerSvg } from '../markers/markers.ts'
import { MAT, MAT_CORNERS, matMarkerOrigin, matParts } from './matLayout.ts'

export interface MatOptions {
  title: string
  lessonId: string
  /** Text under the cup row, e.g. "Put each cup on its letter". */
  cupHint: string
  /** Text under the corner marks, e.g. "Fit all four corners in the camera". */
  cornerHint: string
  /** Colour chart for comparing by eye (optional). */
  bands?: { band: ColorBand; name: string }[]
}

const W = MAT.page.w
const H = MAT.page.h
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Grey patches for white balance / exposure (sRGB). */
export const GREY_PATCHES = [
  { label: 'W', rgb: [255, 255, 255] },
  { label: '80', rgb: [204, 204, 204] },
  { label: '50', rgb: [128, 128, 128] },
  { label: '20', rgb: [51, 51, 51] },
] as const

/** Cup circle centres in mm (where each guide region is on the mat). */
export function cupCentres(
  guide: ColorGuide,
): { id: string; label: string; cx: number; cy: number }[] {
  return matParts(guide).cups.map(({ id, label, cx, cy }) => ({ id, label, cx, cy }))
}

/** A plain marker mat for lessons that have a bench but no colour-reading guide. */
export function arMatSvg(o: { title: string; cornerHint: string; footer: string }): string {
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Inter, Arial, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#fff"/>`,
  ]
  for (const c of MAT_CORNERS) {
    const { x, y } = matMarkerOrigin(c)
    parts.push(markerSvg(MAT.markerIds[c], x, y, MAT.marker.size, `data-corner="${c}"`))
  }
  parts.push(
    `<text x="${W / 2}" y="44" font-size="6" font-weight="800" text-anchor="middle" fill="#0c6a60">${esc(o.title.slice(0, 50))}</text>`,
    `<text x="${W / 2}" y="53" font-size="3.5" text-anchor="middle" fill="#444">${esc(o.cornerHint)}</text>`,
    `<text x="${W / 2}" y="${H - 8}" font-size="3" text-anchor="middle" fill="#888">${esc(o.footer)}</text>`,
    '</svg>',
  )
  return parts.join('\n')
}

export function referenceMatSvg(guide: ColorGuide, o: MatOptions): string {
  const parts: string[] = []
  const { white, cups } = matParts(guide)
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Inter, Arial, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#fff"/>`,
  )
  // ArUco markers in the corners (IDs 4–7), each with a white quiet zone around it.
  for (const c of MAT_CORNERS) {
    const { x, y } = matMarkerOrigin(c)
    parts.push(markerSvg(MAT.markerIds[c], x, y, MAT.marker.size, `data-corner="${c}"`))
  }

  // White reference strip (the camera's colour reference). It stays plain white: the
  // camera samples most of it, so a title or grey patches inside it would darken the
  // white estimate and over-brighten every reading.
  const textX = white.x + 3
  const below = white.y + white.h
  parts.push(
    `<rect x="${white.x}" y="${white.y}" width="${white.w}" height="${white.h}" rx="3" fill="#fff" stroke="#bbb" stroke-width="0.4"/>`,
    `<text x="${textX}" y="${below + 9}" font-size="7" font-weight="800" fill="#0c6a60">${esc(o.title)}</text>`,
    `<text x="${textX}" y="${below + 16}" font-size="4" fill="#444">${esc(o.cornerHint)}</text>`,
  )
  // Grey patches (exposure check by eye) sit outside the strip, to the right of the title.
  const pw = 14
  const py = below + 4
  GREY_PATCHES.forEach((p, i) => {
    const x = white.x + white.w - (GREY_PATCHES.length - i) * (pw + 3)
    parts.push(
      `<rect x="${x}" y="${py}" width="${pw}" height="9" fill="rgb(${p.rgb.join(',')})" stroke="#999" stroke-width="0.3"/>`,
      `<text x="${x + pw / 2}" y="${py + 13}" font-size="3" text-anchor="middle" fill="#666">${p.label}</text>`,
    )
  })

  // Cup circles: each one is the region the camera reads for that cup.
  for (const c of cups) {
    parts.push(
      `<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" fill="none" stroke="#0c6a60" stroke-width="0.8" stroke-dasharray="3 2"/>`,
      `<text x="${c.cx}" y="${c.cy + 6}" font-size="18" font-weight="800" text-anchor="middle" fill="#0c6a60" opacity="0.35">${esc(c.label)}</text>`,
    )
  }
  const cupBottom = Math.max(...cups.map((c) => c.cy + c.r), 0)
  parts.push(
    `<text x="${W / 2}" y="${cupBottom + 8}" font-size="4.2" text-anchor="middle" fill="#444">${esc(o.cupHint)}</text>`,
  )

  // Colour chart for comparing by eye, between the bottom markers.
  if (o.bands?.length) {
    const n = o.bands.length
    const left = MAT.marker.inset + MAT.marker.size + MAT.marker.quiet + 2
    const bw = (W - 2 * left) / n
    const by = Math.min(H - 52, cupBottom + 13)
    o.bands.forEach(({ band, name }, i) => {
      const x = left + i * bw
      parts.push(
        `<rect x="${x + 1}" y="${by}" width="${bw - 2}" height="14" rx="2" fill="rgb(${band.rgb.join(',')})"/>`,
        `<text x="${x + bw / 2}" y="${by + 19}" font-size="3.4" text-anchor="middle" fill="#222">${esc(name)}</text>`,
        `<text x="${x + bw / 2}" y="${by + 23.5}" font-size="3" text-anchor="middle" fill="#666">pH ${esc(band.phRange)}</text>`,
      )
    })
  }

  parts.push(
    `<text x="${W / 2}" y="${H - 6}" font-size="2.8" text-anchor="middle" fill="#888">LAB-ot · ${esc(o.lessonId)} · print at 100% (actual size)</text>`,
    '</svg>',
  )
  return parts.join('\n')
}
