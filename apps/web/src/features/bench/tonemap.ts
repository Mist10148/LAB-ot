/**
 * The tone curve the 3D bench renders with (three.js `NeutralToneMapping`, the Khronos
 * PBR Neutral operator), in plain TypeScript so a unit test can check that liquid
 * colours on screen stay close to the table (BENCH-ART §3).
 */
import type { RGB } from './liquids'

const toLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const toSrgb = (v: number) => {
  const c = Math.min(1, Math.max(0, v))
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
}

/** Khronos PBR Neutral on linear RGB (as three.js r162+ implements it). */
export function neutralToneMap([r, g, b]: [number, number, number]): [number, number, number] {
  const start = 0.8 - 0.04
  const desat = 0.15
  const x = Math.min(r, g, b)
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04
  let c: [number, number, number] = [r - offset, g - offset, b - offset]
  const peak = Math.max(...c)
  if (peak < start) return c
  const d = 1 - start
  const newPeak = 1 - (d * d) / (peak + d - start)
  c = c.map((v) => (v * newPeak) / peak) as [number, number, number]
  const k = 1 - 1 / (desat * (peak - newPeak) + 1)
  return c.map((v) => v * (1 - k) + newPeak * k) as [number, number, number]
}

/** A table colour as the 3D bench shows it on a surface lit at `exposure`. */
export function onScreen(rgb: RGB, exposure = 1): RGB {
  const lin = rgb.map((v) => toLinear(v) * exposure) as [number, number, number]
  const m = neutralToneMap(lin)
  return [toSrgb(m[0]), toSrgb(m[1]), toSrgb(m[2])]
}
