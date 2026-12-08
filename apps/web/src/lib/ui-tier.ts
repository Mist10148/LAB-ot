/**
 * The UI-wide rendering tier (F2 design system, "Device tiers"): set once as
 * `data-tier` on <html> so CSS can drop texture and motion on low-end phones.
 * It reuses the bench's own device reading (`autoTier`) and the Graphics preset the
 * group chose in Settings, so there is one notion of "this phone is slow".
 *
 * - lite: low-end phones, Save Data or reduced motion. Flat colour, no grid, no idle motion.
 * - standard: most phones and tablets.
 * - rich: fast tablets and laptops.
 */
import { useEffect } from 'react'
import { autoTier, readDevice, type Tier } from './graphics'
import { useSettings, type GraphicsPreset } from './settings'

export type UiTier = 'lite' | 'standard' | 'rich'

export interface UiTierHints {
  saveData: boolean
  reducedMotion: boolean
}

const FROM_TIER: Readonly<Record<Tier, UiTier>> = { low: 'lite', medium: 'standard', high: 'rich' }

/** Pure decision, kept separate so it can be tested without a browser. */
export function uiTier(device: Tier, preset: GraphicsPreset, hints: UiTierHints): UiTier {
  if (hints.saveData || hints.reducedMotion) return 'lite'
  const chosen = preset === 'low' || preset === 'medium' || preset === 'high' ? preset : device
  return FROM_TIER[chosen]
}

function readHints(): UiTierHints {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return { saveData: conn?.saveData === true, reducedMotion }
}

let deviceTier: Tier | undefined
/** Writes `data-tier` on <html> for the given Graphics preset. */
export function applyUiTier(preset: GraphicsPreset): UiTier {
  // `readDevice(true)` reads memory, cores and screen only: no WebGL context at startup.
  deviceTier ??= autoTier(readDevice(true))
  const tier = uiTier(deviceTier, preset, readHints())
  document.documentElement.dataset.tier = tier
  return tier
}

/** Keeps `data-tier` in step with the Graphics preset in Settings. */
export function useApplyUiTier(): void {
  const preset = useSettings((s) => s.graphics.preset)
  useEffect(() => {
    applyUiTier(preset)
  }, [preset])
}
