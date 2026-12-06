/**
 * Effective 3D quality from the graphics settings, the device and measured frame rate
 * (P8-18). Pure, so every device profile is unit-tested. "Low" is the compatibility mode.
 * Spec: docs/plans/bench-modes-graphics-ar.md
 */
import { useMemo } from 'react'
import { create } from 'zustand'
import { useWebgl } from './capabilities'
import { usePrefersReducedMotion } from './motion'
import {
  useSettings,
  type BenchView,
  type GraphicsSettings,
  type ModelDetail,
  type PhysicsStyle,
} from './settings'

export type Tier = 'low' | 'medium' | 'high'
const ORDER: Tier[] = ['low', 'medium', 'high']

/** How detailed the bench items are drawn (P8-56): Low-poly, Mid-poly or High-poly. */
export type Detail = 'low' | 'mid' | 'high'
const DETAILS: Detail[] = ['low', 'mid', 'high']

/**
 * Sides of the lathe models per detail level (one table, B-135). Low-poly keeps today's
 * Low look (16); Mid-poly 32; High-poly 48.
 */
export const DETAIL_SEGMENTS: Readonly<Record<Detail, number>> = { low: 16, mid: 32, high: 48 }

const TIER_DETAIL: Readonly<Record<Tier, Detail>> = { low: 'low', medium: 'mid', high: 'high' }

/** What the auto preset looks at. Read once with `readDevice()`. */
export interface DeviceInfo {
  /** `navigator.deviceMemory` in GB (Chrome only; rounded, at most 8). */
  deviceMemory?: number
  /** `navigator.hardwareConcurrency`. */
  cores?: number
  /** WebGL 2 works. */
  webgl: boolean
  devicePixelRatio: number
  /** Screen size in CSS px. */
  screenWidth: number
  screenHeight: number
}

export interface Quality {
  /** The tier in effect, or 'custom' when the advanced toggles are used. */
  tier: Tier | 'custom'
  /** What Auto would choose on this device (shown as "Auto chose: …"). */
  autoTier: Tier
  /** Canvas pixel ratio. */
  dpr: number
  antialias: boolean
  /** Physical (transmissive) glass, or plain transparent material. */
  glass: 'physical' | 'standard'
  /** Model detail in effect (Low-poly, Mid-poly, High-poly). */
  detail: Detail
  /** Radial segments for cups and bottles (from the detail level). */
  segments: number
  /** Floating 3D labels (otherwise the DOM summary names the cups). */
  labels3d: boolean
  animations: boolean
  /** 'demand' renders only when something changes. */
  frameloop: 'always' | 'demand'
  /** Show "try the 2D bench" (Low). */
  suggest2d: boolean
}

/**
 * Tier Auto picks from the device. No WebGL 2 or ≤ 2 GB / ≤ 2 cores is Low; ≤ 4 GB or
 * ≤ 4 cores is Medium. A very large screen (many pixels to fill) on a mid device drops
 * one tier.
 */
export function autoTier(d: DeviceInfo): Tier {
  if (!d.webgl) return 'low'
  const mem = d.deviceMemory ?? 4
  const cores = d.cores ?? 4
  let tier: Tier = mem <= 2 || cores <= 2 ? 'low' : mem <= 4 || cores <= 4 ? 'medium' : 'high'
  const pixels = d.screenWidth * d.screenHeight * d.devicePixelRatio ** 2
  if (tier === 'medium' && pixels > 3_500_000) tier = 'low'
  return tier
}

/** The lower of two tiers. */
export const lowerTier = (a: Tier, b: Tier | null | undefined): Tier =>
  b && ORDER.indexOf(b) < ORDER.indexOf(a) ? b : a

/** One tier down, or Low. */
export const stepDown = (t: Tier): Tier => ORDER[Math.max(0, ORDER.indexOf(t) - 1)]

function preset(tier: Tier, d: DeviceInfo, animations: boolean): Omit<Quality, 'autoTier'> {
  const dpr = d.devicePixelRatio || 1
  switch (tier) {
    case 'low':
      return {
        tier,
        dpr: 1,
        antialias: false,
        glass: 'standard',
        detail: 'low',
        segments: DETAIL_SEGMENTS.low,
        labels3d: false,
        animations,
        frameloop: 'demand',
        suggest2d: true,
      }
    case 'medium':
      return {
        tier,
        dpr: Math.min(dpr, 1.5),
        antialias: true,
        glass: 'standard',
        detail: 'mid',
        segments: DETAIL_SEGMENTS.mid,
        labels3d: true,
        animations,
        frameloop: 'demand',
        suggest2d: false,
      }
    case 'high':
      return {
        tier,
        dpr: Math.min(dpr, 2),
        antialias: true,
        glass: 'physical',
        detail: 'high',
        segments: DETAIL_SEGMENTS.high,
        labels3d: true,
        animations,
        frameloop: 'demand',
        suggest2d: false,
      }
  }
}

/**
 * Effective quality. `perfCap` is the tier the frame-rate monitor stepped down to this
 * session; it only ever lowers Auto (an explicit preset is the user's choice).
 */
export function resolveGraphics(
  g: GraphicsSettings,
  d: DeviceInfo,
  perfCap?: Tier | null,
): Quality {
  const auto = autoTier(d)
  if (g.preset === 'custom') {
    const dpr = Math.max(1, Math.min(d.devicePixelRatio || 1, g.sharpness))
    const detail = manualDetail(g.modelDetail) ?? autoDetailOf(g.realisticGlass ? 'high' : 'medium')
    return {
      tier: 'custom',
      autoTier: auto,
      dpr,
      antialias: g.antialias,
      glass: g.realisticGlass ? 'physical' : 'standard',
      detail,
      segments: DETAIL_SEGMENTS[detail],
      labels3d: g.labels3d,
      animations: g.animations,
      frameloop: 'demand',
      suggest2d: false,
    }
  }
  const tier = g.preset === 'auto' ? lowerTier(auto, perfCap) : g.preset
  const q = preset(tier, d, g.animations)
  // Model detail chosen by hand wins over the preset's own.
  const detail = manualDetail(g.modelDetail) ?? q.detail
  return { ...q, detail, segments: DETAIL_SEGMENTS[detail], autoTier: auto }
}

const manualDetail = (m: ModelDetail | undefined): Detail | null => (m && m !== 'auto' ? m : null)
const autoDetailOf = (t: Tier): Detail => TIER_DETAIL[t]

/**
 * Which bench to show (P8-15). 3D needs WebGL 2, so 2D is used without it whatever the
 * choice. Auto shows 2D on the compatibility (Low) preset, or when Auto picks Low for
 * this device. A frame-rate step-down mid-lesson only suggests 2D; it never swaps.
 */
export function chooseBenchView(
  view: BenchView,
  g: GraphicsSettings,
  d: Pick<DeviceInfo, 'webgl'> & Partial<DeviceInfo>,
): '2d' | '3d' {
  if (!d.webgl || view === '2d') return '2d'
  if (view === '3d') return '3d'
  if (g.preset === 'low') return '2d'
  if (g.preset === 'auto' && d.screenWidth !== undefined && autoTier(d as DeviceInfo) === 'low')
    return '2d'
  return '3d'
}

/** Device facts for the auto preset, read from the browser. */
export function readDevice(webgl: boolean): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    deviceMemory: nav.deviceMemory,
    cores: nav.hardwareConcurrency || undefined,
    webgl,
    devicePixelRatio: window.devicePixelRatio || 1,
    screenWidth: window.screen?.width ?? window.innerWidth,
    screenHeight: window.screen?.height ?? window.innerHeight,
  }
}

/**
 * Tier cap from the frame-rate monitor, for this page session only (not persisted).
 * It can only go down: a lesson never switches back to heavier graphics mid-way.
 */
export const usePerfCap = create<{
  cap: Tier | null
  /** Realistic physics was too heavy mid-lesson: Auto uses Quirky for the rest of it. */
  physicsDown: boolean
  decline: (from: Tier) => void
  /**
   * One step down for the bench (P8-58): High-poly → Mid-poly → Low-poly first (when the
   * preset is Auto), then Realistic → Quirky (when physics style is Auto).
   */
  declineBench: (from: { tier: Tier | 'custom'; autoPreset: boolean; autoPhysics: boolean }) => void
}>()((set) => ({
  cap: null,
  physicsDown: false,
  decline: (from) => set((s) => ({ cap: lowerTier(stepDown(from), s.cap) })),
  declineBench: ({ tier, autoPreset, autoPhysics }) =>
    set((s) => {
      if (autoPreset && tier !== 'custom' && tier !== 'low')
        return { cap: lowerTier(stepDown(tier), s.cap) }
      if (autoPhysics) return { physicsDown: true }
      return {}
    }),
}))

/**
 * The effective quality for this device right now (settings + device + frame-rate cap).
 * `animations` is also off when the device asks for reduced motion.
 */
export function useGraphicsQuality(): Quality {
  const graphics = useSettings((s) => s.graphics)
  const webgl = useWebgl()
  const cap = usePerfCap((s) => s.cap)
  const reduced = usePrefersReducedMotion()
  return useMemo(() => {
    const q = resolveGraphics(graphics, readDevice(webgl), cap)
    return reduced ? { ...q, animations: false } : q
  }, [graphics, webgl, cap, reduced])
}

// ---------------------------------------------------------------- bench quality (P8-58)

/** The physics engine a bench runs ('simple' is Quirky: motion.ts). */
export type BenchBackend = 'simple' | 'rapier3d' | 'planck2d'

/** What a device can do, from static hints (device-check.ts). */
export interface BenchHints {
  webgl: boolean
  /** WebAssembly works (the 3D engine needs it). */
  wasm: boolean
  reducedMotion: boolean
  /** Data saver: don't download the 3D engine on Auto. */
  saveData: boolean
  /** What Auto picks from memory, cores and screen (`autoTier`). */
  tier: Tier
}

/** What the device check measured; null before it has run. */
export interface BenchMeasure {
  /** p90 time of one physics step, ms. */
  physics3dMs?: number
  physics2dMs?: number
  /** Average frames per second drawing the bench at each detail level tried. */
  fps: Partial<Record<Detail, number>>
}

/** Physics steps must fit in this share of a 16.7 ms frame, ms (p90). */
export const PHYSICS_FIT_MS = 4
/** Slower than this, the engine is too heavy even when chosen by hand, ms. */
export const PHYSICS_FAIL_MS = 8
/** Steady frame rates the detail levels need in the device check. */
export const HIGH_POLY_FPS = 50
export const MID_POLY_FPS = 30

export type BenchReason =
  /** The feature flag is off: Quirky everywhere. */
  | 'off'
  /** Realistic can't run here (no WebAssembly for the 3D engine). */
  | 'unavailable'
  /** The engine is too slow on this device. */
  | 'tooHeavy'
  | 'reducedMotion'
  | 'saveData'
  /** The device check hasn't run yet. */
  | 'checking'
  /** The frame-rate monitor stepped down mid-lesson. */
  | 'steppedDown'

export interface BenchChoice {
  detail: Detail
  style: 'realistic' | 'quirky'
  backend: BenchBackend
  /** Why the style is Quirky when Realistic could have been expected. */
  reason?: BenchReason
}

export interface BenchChoiceInput {
  view: '2d' | '3d'
  /** `VITE_FEATURE_PHYSICS`. */
  flag: boolean
  /** The detail in effect from the graphics settings (`resolveGraphics`). */
  detail: Detail
  /** True when the detail came from Auto (it may still drop for the device check). */
  autoDetail: boolean
  physics: PhysicsStyle
  hints: BenchHints
  measure: BenchMeasure | null
  /** The frame-rate monitor stepped Realistic down this lesson. */
  physicsDown?: boolean
}

const lowerDetail = (a: Detail, b: Detail): Detail =>
  DETAILS.indexOf(b) < DETAILS.indexOf(a) ? b : a

/** The detail the device check allows: High-poly needs 50 fps, Mid-poly 30. */
export function measuredDetail(m: BenchMeasure | null): Detail {
  if (!m) return 'high'
  if (m.fps.mid !== undefined && m.fps.mid < MID_POLY_FPS) return 'low'
  if (m.fps.high !== undefined && m.fps.high < HIGH_POLY_FPS) return 'mid'
  return 'high'
}

/**
 * The single place that decides a bench's model detail and physics engine (P8-58).
 * Pure, so every device profile and setting is unit-tested.
 * - Detail: a choice by hand wins; Auto is capped by the device check.
 * - Style: a choice by hand wins, and falls back to Quirky only when the engine can't run
 *   at all (no WebAssembly for 3D, or the device check found it far too slow). Auto gives
 *   Realistic with Mid-poly and High-poly when the engine fits the frame, else Quirky.
 */
export function chooseBenchQuality(i: BenchChoiceInput): BenchChoice {
  const detail = i.autoDetail ? lowerDetail(i.detail, measuredDetail(i.measure)) : i.detail
  const quirky = (reason?: BenchReason): BenchChoice => ({
    detail,
    style: 'quirky',
    backend: 'simple',
    ...(reason ? { reason } : {}),
  })
  if (!i.flag) return quirky('off')
  const ms = i.view === '3d' ? i.measure?.physics3dMs : i.measure?.physics2dMs
  const canRun = i.view === '3d' ? i.hints.wasm && i.hints.webgl : true
  const tooSlow = ms !== undefined && ms > PHYSICS_FAIL_MS
  const realistic: BenchChoice = {
    detail,
    style: 'realistic',
    backend: i.view === '3d' ? 'rapier3d' : 'planck2d',
  }
  if (i.physics === 'quirky') return quirky()
  if (i.physics === 'realistic') {
    if (!canRun) return quirky('unavailable')
    if (tooSlow) return quirky('tooHeavy')
    return realistic
  }
  // Auto.
  if (detail === 'low') return quirky()
  if (!canRun) return quirky('unavailable')
  if (i.hints.reducedMotion) return quirky('reducedMotion')
  if (i.view === '3d' && i.hints.saveData) return quirky('saveData')
  if (ms === undefined) return quirky('checking')
  if (ms > PHYSICS_FIT_MS) return quirky('tooHeavy')
  if (i.physicsDown) return quirky('steppedDown')
  return realistic
}
