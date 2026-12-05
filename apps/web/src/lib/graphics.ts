/**
 * Effective 3D quality from the graphics settings, the device and measured frame rate
 * (P8-18). Pure, so every device profile is unit-tested. "Low" is the compatibility mode.
 * Spec: docs/plans/bench-modes-graphics-ar.md
 */
import { useMemo } from 'react'
import { create } from 'zustand'
import { useCapabilities } from './capabilities'
import { usePrefersReducedMotion } from './motion'
import { useSettings, type BenchView, type GraphicsSettings } from './settings'

export type Tier = 'low' | 'medium' | 'high'
const ORDER: Tier[] = ['low', 'medium', 'high']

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
  /** Radial segments for cups and bottles. */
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
        segments: 12,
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
        segments: 24,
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
        segments: 32,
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
    return {
      tier: 'custom',
      autoTier: auto,
      dpr,
      antialias: g.antialias,
      glass: g.realisticGlass ? 'physical' : 'standard',
      segments: g.sharpness >= 1.75 ? 32 : g.sharpness >= 1.25 ? 24 : 12,
      labels3d: g.labels3d,
      animations: g.animations,
      frameloop: 'demand',
      suggest2d: false,
    }
  }
  const tier = g.preset === 'auto' ? lowerTier(auto, perfCap) : g.preset
  return { ...preset(tier, d, g.animations), autoTier: auto }
}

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
export const usePerfCap = create<{ cap: Tier | null; decline: (from: Tier) => void }>()((set) => ({
  cap: null,
  decline: (from) => set((s) => ({ cap: lowerTier(stepDown(from), s.cap) })),
}))

/**
 * The effective quality for this device right now (settings + device + frame-rate cap).
 * `animations` is also off when the device asks for reduced motion.
 */
export function useGraphicsQuality(): Quality {
  const graphics = useSettings((s) => s.graphics)
  const webgl = useCapabilities((s) => s.webgl)
  const cap = usePerfCap((s) => s.cap)
  const reduced = usePrefersReducedMotion()
  return useMemo(() => {
    const q = resolveGraphics(graphics, readDevice(webgl), cap)
    return reduced ? { ...q, animations: false } : q
  }, [graphics, webgl, cap, reduced])
}
