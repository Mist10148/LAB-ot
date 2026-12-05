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

/**
 * Largest per-channel correction. A real white card under indoor light needs well under
 * 2x; bigger gains only amplify noise (and a tinted "white" card is caught by
 * whiteQuality instead).
 */
export const MAX_GAIN = 2.5

/** Per-channel gains that make the measured white patch neutral white (capped). */
export function whiteGains(white: RGB): RGB {
  return white.map((c) => (c > 0 ? Math.min(255 / c, MAX_GAIN) : 1)) as RGB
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

export type WhiteProblem = 'white_too_dark' | 'white_too_bright' | 'white_tinted'

export interface ColorReading {
  label: string | null
  phRange?: string
  /**
   * The next-nearest band when the reading sits between two neighbouring bands (within
   * AMBIGUOUS_MARGIN): the reading is shown as both, with the combined pH range.
   */
  alt?: string
  deltaE: number
  uncertain: boolean
  rgb: RGB
  reason?: WhiteProblem | 'too_far' | 'too_pale' | 'out_of_view'
}

/**
 * When the second-nearest band is this close (ΔE00) to the nearest, the sample is honestly
 * between the two. Red cabbage's violet (pH 5–6) and purple (pH 7) are only ~7 ΔE apart,
 * so pale water could be read as "violet, acidic" (a misconception the lesson warns about).
 */
export const AMBIGUOUS_MARGIN = 3

/** "5-6" + "7" → "5-7": the span of two pH ranges. */
export function mergePhRanges(a?: string, b?: string): string | undefined {
  const nums = [a, b].flatMap((r) => (r ?? '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
  if (!nums.length) return a ?? b
  const lo = Math.min(...nums)
  const hi = Math.max(...nums)
  return lo === hi ? String(lo) : `${lo}-${hi}`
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
  const ranked = table
    .map((band) => ({ band, de: ciede2000(lab, srgbToLab(band.rgb), LIQUID_KL) }))
    .sort((x, y) => x.de - y.de)
  const best = ranked[0]?.band ?? null
  const bestDE = ranked[0]?.de ?? Infinity
  const second = ranked[1]
  const tooFar = bestDE > maxDeltaE
  const tooPale = Math.hypot(lab[1], lab[2]) < MIN_CHROMA
  // Between two neighbouring bands (adjacent in the table, i.e. on the pH scale)?
  const adjacent =
    best && second && Math.abs(table.indexOf(best) - table.indexOf(second.band)) === 1
  const ambiguous = !!adjacent && second.de - bestDE < AMBIGUOUS_MARGIN
  return {
    label: best?.label ?? null,
    phRange: ambiguous ? mergePhRanges(best?.phRange, second.band.phRange) : best?.phRange,
    ...(ambiguous ? { alt: second.band.label } : {}),
    deltaE: bestDE,
    uncertain: tooFar || tooPale,
    rgb,
    reason: tooPale ? 'too_pale' : tooFar ? 'too_far' : undefined,
  }
}

/** A white card whose channels differ by more than this ratio is not white (or the light is strongly coloured). */
export const MAX_WHITE_TINT = 1.6

/**
 * Check the white reference is usable: not in shadow, not blown out, not clipped in only
 * some channels (that understates the correction), and not strongly tinted (a yellow card
 * or warm bulb would push every reading toward blue-green, i.e. "more basic").
 */
export function whiteQuality(white: RGB): 'ok' | WhiteProblem {
  const mean = (white[0] + white[1] + white[2]) / 3
  const max = Math.max(...white)
  const min = Math.min(...white)
  if (mean < 90) return 'white_too_dark'
  if (min > 252) return 'white_too_bright'
  if (max >= 253 && max - min > 25) return 'white_too_bright'
  if (min <= 0 || max / min > MAX_WHITE_TINT) return 'white_tinted'
  return 'ok'
}

/** Full reading of several regions using the white reference rect. */
export function readRegions(
  buf: PixelBuffer,
  white: Rect,
  regions: readonly ({ id: string } & Rect)[],
  table: readonly ColorBand[],
): Record<string, ColorReading> {
  return readSamples(
    sampleRegion(buf, white, 0.1),
    regions.map((r) => ({ id: r.id, rgb: sampleRegion(buf, r) })),
    table,
  )
}

/**
 * Classifies already-sampled colours against the white reference (white-patch
 * correction, then the colour table). A region with no sample (out of view) is
 * uncertain. Shared by the fixed guide boxes and the located mat (P3-05).
 */
export function readSamples(
  white: RGB,
  samples: readonly { id: string; rgb: RGB | null }[],
  table: readonly ColorBand[],
): Record<string, ColorReading> {
  const quality = whiteQuality(white)
  const gains = whiteGains(white)
  const out: Record<string, ColorReading> = {}
  for (const s of samples) {
    if (!s.rgb) {
      out[s.id] = {
        label: null,
        uncertain: true,
        deltaE: Infinity,
        rgb: [0, 0, 0],
        reason: 'out_of_view',
      }
      continue
    }
    const reading = classifyColor(applyGains(s.rgb, gains), table)
    if (quality !== 'ok') {
      reading.uncertain = true
      reading.reason = quality
    }
    out[s.id] = reading
  }
  return out
}
