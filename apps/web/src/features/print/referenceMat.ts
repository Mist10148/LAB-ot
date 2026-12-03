/**
 * Printable colour reference mat (P2-12), generated from a lesson's colour guide so
 * the cup circles line up with the regions the camera reads.
 *
 * Pure and dependency-free (type imports only) so the same code renders in the app
 * (/print) and in `scripts/export-print.mjs`, which writes docs/print/*.svg.
 *
 * A4 landscape, units in mm. Print at 100% ("actual size"), not "fit to page".
 */
import type { ColorBand, ColorGuide } from '@/content/types'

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

const W = 297
const H = 210
const M = 12 // margin
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Grey patches for white balance / exposure (sRGB). */
export const GREY_PATCHES = [
  { label: 'W', rgb: [255, 255, 255] },
  { label: '80', rgb: [204, 204, 204] },
  { label: '50', rgb: [128, 128, 128] },
  { label: '20', rgb: [51, 51, 51] },
] as const

function corner(x: number, y: number, dx: number, dy: number): string {
  const L = 14
  return `<path d="M ${x} ${y + dy * L} L ${x} ${y} L ${x + dx * L} ${y}" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="square"/>`
}

/** Cup circle centres in mm: the regions' x centres mapped across the printable width. */
export function cupCentres(guide: ColorGuide): { id: string; label: string; cx: number }[] {
  const inner = W - 2 * M - 20
  return guide.regions.map((r) => ({
    id: r.id,
    label: r.label.en,
    cx: M + 10 + (r.x + r.w / 2) * inner,
  }))
}

export function referenceMatSvg(guide: ColorGuide, o: MatOptions): string {
  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Inter, Arial, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#fff"/>`,
    corner(M, M, 1, 1),
    corner(W - M, M, -1, 1),
    corner(M, H - M, 1, -1),
    corner(W - M, H - M, -1, -1),
  )

  // White reference strip (the camera's colour reference). It stays plain white: the
  // camera samples most of it, so a title or grey patches inside it would darken the
  // white estimate and over-brighten every reading.
  const stripY = M + 8
  const stripH = 34
  parts.push(
    `<rect x="${M + 10}" y="${stripY}" width="${W - 2 * M - 20}" height="${stripH}" rx="3" fill="#fff" stroke="#bbb" stroke-width="0.4"/>`,
    `<text x="${M + 13}" y="${stripY + stripH + 9}" font-size="7" font-weight="800" fill="#0c6a60">${esc(o.title)}</text>`,
    `<text x="${M + 13}" y="${stripY + stripH + 16}" font-size="4" fill="#444">${esc(o.cornerHint)}</text>`,
  )
  // Grey patches (exposure check by eye) sit outside the strip, to the right of the title.
  const pw = 14
  const py = stripY + stripH + 4
  GREY_PATCHES.forEach((p, i) => {
    const x = W - M - 10 - (GREY_PATCHES.length - i) * (pw + 3)
    parts.push(
      `<rect x="${x}" y="${py}" width="${pw}" height="9" fill="rgb(${p.rgb.join(',')})" stroke="#999" stroke-width="0.3"/>`,
      `<text x="${x + pw / 2}" y="${py + 13}" font-size="3" text-anchor="middle" fill="#666">${p.label}</text>`,
    )
  })

  // Cup circles.
  const cy = 112
  const r = 19
  for (const c of cupCentres(guide)) {
    parts.push(
      `<circle cx="${c.cx}" cy="${cy}" r="${r}" fill="none" stroke="#0c6a60" stroke-width="0.8" stroke-dasharray="3 2"/>`,
      `<text x="${c.cx}" y="${cy + 6}" font-size="18" font-weight="800" text-anchor="middle" fill="#0c6a60" opacity="0.35">${esc(c.label)}</text>`,
    )
  }
  parts.push(
    `<text x="${W / 2}" y="${cy + r + 9}" font-size="4.2" text-anchor="middle" fill="#444">${esc(o.cupHint)}</text>`,
  )

  // Colour chart for comparing by eye.
  if (o.bands?.length) {
    const n = o.bands.length
    const bw = (W - 2 * M - 20) / n
    const by = H - M - 32
    o.bands.forEach(({ band, name }, i) => {
      const x = M + 10 + i * bw
      parts.push(
        `<rect x="${x + 1}" y="${by}" width="${bw - 2}" height="14" rx="2" fill="rgb(${band.rgb.join(',')})"/>`,
        `<text x="${x + bw / 2}" y="${by + 19}" font-size="3.4" text-anchor="middle" fill="#222">${esc(name)}</text>`,
        `<text x="${x + bw / 2}" y="${by + 23.5}" font-size="3" text-anchor="middle" fill="#666">pH ${esc(band.phRange)}</text>`,
      )
    })
  }

  parts.push(
    `<text x="${W - M - 2}" y="${H - M + 7}" font-size="2.8" text-anchor="end" fill="#888">Sinag Lab · ${esc(o.lessonId)} · print at 100% (actual size)</text>`,
    '</svg>',
  )
  return parts.join('\n')
}
