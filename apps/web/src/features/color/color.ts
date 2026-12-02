/**
 * Color science for the pH color reader.
 * sRGB (D65) -> CIELAB, CIEDE2000 color difference, white-patch correction,
 * robust region sampling and nearest-band classification.
 * Spec: docs/COMPUTER-VISION.md §5
 */
import type { ColorBand, Rect } from '@/content/types'

export type RGB = [number, number, number]
export type Lab = [number, number, number]

export interface PixelBuffer {
  data: Uint8ClampedArray
  width: number
  height: number
}

const lin = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

export function srgbToLab([r, g, b]: RGB): Lab {
  const R = lin(r)
  const G = lin(g)
  const B = lin(b)
  const X = 0.4124564 * R + 0.3575761 * G + 0.1804375 * B
  const Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B
  const Z = 0.0193339 * R + 0.119192 * G + 0.9503041 * B
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116)
  const fx = f(X / 0.95047)
  const fy = f(Y / 1.0)
  const fz = f(Z / 1.08883)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/**
 * CIEDE2000 color difference (Sharma, Wu & Dalal 2005). `kL` is the lightness
 * weighting factor: 1 for perceptibility, 2 for "acceptability" matching where
 * lightness varies a lot (a dilute liquid in a clear cup is much lighter than the
 * same hue in a reference chart).
 */
export function ciede2000([L1, a1, b1]: Lab, [L2, a2, b2]: Lab, kL = 1): number {
  const rad = Math.PI / 180
  const deg = 180 / Math.PI
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const Cb = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)))
  const a1p = (1 + G) * a1
  const a2p = (1 + G) * a2
  const C1p = Math.hypot(a1p, b1)
  const C2p = Math.hypot(a2p, b2)
  const hue = (b: number, a: number) =>
    b === 0 && a === 0 ? 0 : (Math.atan2(b, a) * deg + 360) % 360
  const h1p = hue(b1, a1p)
  const h2p = hue(b2, a2p)
  const dLp = L2 - L1
  const dCp = C2p - C1p
  let dhp = 0
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p
    if (dhp > 180) dhp -= 360
    else if (dhp < -180) dhp += 360
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad)
  const Lbp = (L1 + L2) / 2
  const Cbp = (C1p + C2p) / 2
  let hbp = h1p + h2p
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbp = (h1p + h2p + (h1p + h2p < 360 ? 360 : -360)) / 2
    else hbp = (h1p + h2p) / 2
  }
  const T =
    1 -
    0.17 * Math.cos((hbp - 30) * rad) +
    0.24 * Math.cos(2 * hbp * rad) +
    0.32 * Math.cos((3 * hbp + 6) * rad) -
    0.2 * Math.cos((4 * hbp - 63) * rad)
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2))
  const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7))
  const SL = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2)
  const SC = 1 + 0.045 * Cbp
  const SH = 1 + 0.015 * Cbp * T
  const RT = -Math.sin(2 * dTheta * rad) * RC
  return Math.sqrt(
    (dLp / (kL * SL)) ** 2 + (dCp / SC) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SC) * (dHp / SH),
  )
}

/** Per-channel gains that make the measured white patch neutral white. */
export function whiteGains(white: RGB): RGB {
  return white.map((c) => (c > 0 ? 255 / c : 1)) as RGB
}

export function applyGains([r, g, b]: RGB, [gr, gg, gb]: RGB): RGB {
  const clamp = (v: number) => Math.max(0, Math.min(255, v))
  return [clamp(r * gr), clamp(g * gg), clamp(b * gb)]
}

/**
 * Robust average color of a normalized rectangle: samples the central 60% of the
 * rect and returns the per-channel 20% trimmed mean (ignores glare and edges).
 */
export function sampleRegion(buf: PixelBuffer, rect: Rect, inset = 0.2): RGB {
  const x0 = Math.floor((rect.x + rect.w * inset) * buf.width)
  const x1 = Math.ceil((rect.x + rect.w * (1 - inset)) * buf.width)
  const y0 = Math.floor((rect.y + rect.h * inset) * buf.height)
  const y1 = Math.ceil((rect.y + rect.h * (1 - inset)) * buf.height)
  const ch: number[][] = [[], [], []]
  const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500)))
  for (let y = Math.max(0, y0); y < Math.min(buf.height, y1); y += step) {
    for (let x = Math.max(0, x0); x < Math.min(buf.width, x1); x += step) {
      const i = (y * buf.width + x) * 4
      ch[0].push(buf.data[i])
      ch[1].push(buf.data[i + 1])
      ch[2].push(buf.data[i + 2])
    }
  }
  return ch.map((v) => trimmedMean(v, 0.2)) as RGB
}

export function trimmedMean(values: number[], trim: number): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const k = Math.floor(s.length * trim)
  const kept = s.slice(k, s.length - k || undefined)
  return kept.reduce((a, b) => a + b, 0) / kept.length
}

export interface ColorReading {
  label: string | null
  phRange?: string
  deltaE: number
  uncertain: boolean
  rgb: RGB
  reason?: 'white_too_dark' | 'white_too_bright' | 'too_far' | 'too_pale'
}

export const MAX_DELTA_E = 25
/** Lightness weight used when matching liquids to the colour table (see ciede2000). */
export const LIQUID_KL = 2
/**
 * Below this CIELAB chroma a sample is effectively colourless (an empty cup, plain
 * water, the white card). Its nearest band is meaningless, so it is never a match.
 */
export const MIN_CHROMA = 8

export function chroma(rgb: RGB): number {
  const [, a, b] = srgbToLab(rgb)
  return Math.hypot(a, b)
}

/** Classify a (white-corrected) RGB color against the lesson's color table. */
export function classifyColor(
  rgb: RGB,
  table: readonly ColorBand[],
  maxDeltaE = MAX_DELTA_E,
): ColorReading {
  const lab = srgbToLab(rgb)
  let best: ColorBand | null = null
  let bestDE = Infinity
  for (const band of table) {
    const de = ciede2000(lab, srgbToLab(band.rgb), LIQUID_KL)
    if (de < bestDE) {
      bestDE = de
      best = band
    }
  }
  const tooFar = bestDE > maxDeltaE
  const tooPale = Math.hypot(lab[1], lab[2]) < MIN_CHROMA
  return {
    label: best?.label ?? null,
    phRange: best?.phRange,
    deltaE: bestDE,
    uncertain: tooFar || tooPale,
    rgb,
    reason: tooPale ? 'too_pale' : tooFar ? 'too_far' : undefined,
  }
}

/** Check the white reference is usable (not in shadow, not blown out). */
export function whiteQuality(white: RGB): 'ok' | 'white_too_dark' | 'white_too_bright' {
  const mean = (white[0] + white[1] + white[2]) / 3
  if (mean < 90) return 'white_too_dark'
  if (Math.min(...white) > 252) return 'white_too_bright'
  return 'ok'
}

/** Full reading of several regions using the white reference rect. */
export function readRegions(
  buf: PixelBuffer,
  white: Rect,
  regions: readonly ({ id: string } & Rect)[],
  table: readonly ColorBand[],
): Record<string, ColorReading> {
  const w = sampleRegion(buf, white, 0.1)
  const quality = whiteQuality(w)
  const gains = whiteGains(w)
  const out: Record<string, ColorReading> = {}
  for (const r of regions) {
    const corrected = applyGains(sampleRegion(buf, r), gains)
    const reading = classifyColor(corrected, table)
    if (quality !== 'ok') {
      reading.uncertain = true
      reading.reason = quality
    }
    out[r.id] = reading
  }
  return out
}
