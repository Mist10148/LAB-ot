/**
 * Colour-vision-deficiency check for the liquid table (P8-27, BENCH-ART §10).
 * Simulates protanopia, deuteranopia and tritanopia with the severity-1 matrices of
 * Machado, Oliveira & Fernandes (2009) [R94], applied in linear RGB, and measures how
 * far apart two liquid states stay (CIEDE2000). The bench never relies on colour
 * alone; this tells us which pairs need their text names most.
 */
import { ciede2000, srgbToLab } from '@/features/color/color'
import type { RGB } from './liquids'

export type Deficiency = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia'

const MATRICES: Record<Exclude<Deficiency, 'normal'>, number[][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

const toLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const toSrgb = (v: number) => {
  const c = Math.min(1, Math.max(0, v))
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
}

/** How a colour looks with a colour-vision deficiency. */
export function simulate(rgb: RGB, type: Deficiency): RGB {
  if (type === 'normal') return rgb
  const m = MATRICES[type]
  const lin = rgb.map(toLinear)
  const out = m.map((row) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])
  return [toSrgb(out[0]), toSrgb(out[1]), toSrgb(out[2])]
}

/** CIEDE2000 distance between two colours as seen with `type`. */
export function seenDistance(a: RGB, b: RGB, type: Deficiency): number {
  const sa = simulate(a, type)
  const sb = simulate(b, type)
  return ciede2000(srgbToLab([sa[0], sa[1], sa[2]]), srgbToLab([sb[0], sb[1], sb[2]]))
}

export const DEFICIENCIES: readonly Deficiency[] = [
  'normal',
  'protanopia',
  'deuteranopia',
  'tritanopia',
]

export interface PairReport {
  a: string
  b: string
  /** ΔE00 per deficiency. */
  distance: Record<Deficiency, number>
}

/** ΔE00 for every pair of states under every deficiency, closest pairs first. */
export function cvdReport(states: readonly { id: string; rgb: RGB }[]): PairReport[] {
  const out: PairReport[] = []
  for (let i = 0; i < states.length; i++)
    for (let j = i + 1; j < states.length; j++) {
      const distance = Object.fromEntries(
        DEFICIENCIES.map((d) => [d, seenDistance(states[i].rgb, states[j].rgb, d)]),
      ) as Record<Deficiency, number>
      out.push({ a: states[i].id, b: states[j].id, distance })
    }
  const worst = (p: PairReport) => Math.min(...Object.values(p.distance))
  return out.sort((x, y) => worst(x) - worst(y))
}
