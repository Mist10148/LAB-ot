/**
 * What this device can handle (P8-58): static hints, and a short check the first time a
 * bench opens. The result is kept per device in settings, with a version, so a new
 * release (or new hints) tests again. `chooseBenchQuality` (graphics.ts) decides from it.
 * Spec: docs/plans/bench-physics.md §7
 */
import { create } from 'zustand'
import type { BodySpec, PhysicsBackend } from '@/features/bench/physics/types'
import { autoTier, type BenchBackend, type BenchHints, type DeviceInfo } from './graphics'
import type { DeviceCheck } from './settings'

/** Bump to make every device run the check again after an update. */
export const CHECK_VERSION = 1

export interface DeviceHints extends BenchHints {
  /** GPU name from WEBGL_debug_renderer_info, where the browser gives it (a hint only). */
  gpu?: string
}

/** A tiny valid WebAssembly module: WebAssembly is there and works. */
const EMPTY_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])

export function wasmWorks(): boolean {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(EMPTY_WASM)
  } catch {
    return false
  }
}

let gpuName: string | undefined | null = null
/** The GPU's name, if the browser shares it (Firefox gives a generic one). */
export function readGpu(): string | undefined {
  if (gpuName !== null) return gpuName
  gpuName = undefined
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    if (gl && ext) gpuName = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') || undefined
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    // No WebGL: no name.
  }
  return gpuName
}

export function readHints(d: DeviceInfo): DeviceHints {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return {
    webgl: d.webgl,
    wasm: wasmWorks(),
    reducedMotion: reduced,
    saveData: conn?.saveData === true,
    tier: autoTier(d),
    gpu: d.webgl ? readGpu() : undefined,
  }
}

/** The hints a result was measured with: when they change, the device is tested again. */
export function hintsKey(d: DeviceInfo, h: DeviceHints): string {
  return [
    h.webgl ? 1 : 0,
    h.wasm ? 1 : 0,
    d.deviceMemory ?? '-',
    d.cores ?? '-',
    `${d.screenWidth}x${d.screenHeight}@${d.devicePixelRatio}`,
    h.gpu ?? '-',
  ].join('|')
}

/** Whether a saved check still holds for this device and release. */
export const checkValid = (c: DeviceCheck | null, key: string): c is DeviceCheck =>
  !!c && c.v === CHECK_VERSION && c.hintsKey === key

/** The p90 of a list of times. */
export function p90(times: readonly number[]): number {
  if (!times.length) return 0
  const s = [...times].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]
}

/** A typical bench: four cups in the back row and a bottle in front. */
const TYPICAL: BodySpec[] = [
  ...[-180, -60, 60, 180].map((x, i): BodySpec => ({
    id: `c${i}`,
    item: 'cup',
    kind: 'vessel',
    x,
    z: -30,
    volumeMl: i * 60,
    tipped: null,
  })),
  { id: 's', item: 'bottle', kind: 'source', x: 0, z: 70, volumeMl: 250, tipped: null },
]

/**
 * Times the real engine on a typical bench: a held bottle sweeps across the cups for 120
 * frames. Returns the p90 time of one frame's step, ms. Under a second on any device that
 * could use it.
 */
export async function measurePhysics(kind: Exclude<BenchBackend, 'simple'>): Promise<number> {
  const { loadBackend } = await import('@/features/bench/physics/load')
  const b: PhysicsBackend = await loadBackend(kind, { width: 600, depth: 300 })
  try {
    b.sync(TYPICAL)
    const times: number[] = []
    const started = performance.now()
    for (let i = 0; i < 120; i++) {
      const x = -260 + (520 * i) / 119
      b.hold('s', { x, y: 15, z: -30, tilt: 0, dir: { x: 1, z: 0 } }, 'bottle')
      const t0 = performance.now()
      b.step(1000 / 60)
      times.push(performance.now() - t0)
      // Far too slow: stop early, the answer is clear.
      if (performance.now() - started > 1500) break
    }
    return p90(times)
  } finally {
    b.dispose()
  }
}

/** Waits for an idle moment (Safari has no requestIdleCallback). */
export function whenIdle(timeout = 1500): Promise<void> {
  return new Promise((resolve) => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number
    }
    if (w.requestIdleCallback) w.requestIdleCallback(() => resolve(), { timeout })
    else setTimeout(resolve, 200)
  })
}

/** "Checking your device…" while a check runs (this page only). */
export const useDeviceCheckStatus = create<{ running: boolean; set: (r: boolean) => void }>()(
  (set) => ({ running: false, set: (running) => set({ running }) }),
)
