import {
  chooseBenchQuality,
  DETAIL_SEGMENTS,
  type BenchChoiceInput,
  type BenchHints,
  type BenchMeasure,
  autoTier,
  chooseBenchView,
  resolveGraphics,
  usePerfCap,
  type DeviceInfo,
} from './graphics'
import { DEFAULT_GRAPHICS, type GraphicsSettings } from './settings'

const phone = (over: Partial<DeviceInfo> = {}): DeviceInfo => ({
  deviceMemory: 4,
  cores: 8,
  webgl: true,
  devicePixelRatio: 2.75,
  screenWidth: 393,
  screenHeight: 873,
  ...over,
})
const g = (over: Partial<GraphicsSettings> = {}): GraphicsSettings => ({
  ...DEFAULT_GRAPHICS,
  ...over,
})

describe('autoTier (P8-18)', () => {
  it.each([
    ['no WebGL 2', phone({ webgl: false }), 'low'],
    ['2 GB budget phone', phone({ deviceMemory: 2, cores: 8 }), 'low'],
    ['dual-core', phone({ deviceMemory: 8, cores: 2 }), 'low'],
    ['4 GB mid phone', phone(), 'medium'],
    ['8 GB flagship', phone({ deviceMemory: 8, cores: 8 }), 'high'],
    [
      'school PC, unknown memory, 4 cores',
      phone({
        deviceMemory: undefined,
        cores: 4,
        devicePixelRatio: 1,
        screenWidth: 1366,
        screenHeight: 768,
      }),
      'medium',
    ],
    [
      'mid laptop on a 4K screen',
      phone({
        deviceMemory: 4,
        cores: 4,
        devicePixelRatio: 1.5,
        screenWidth: 2560,
        screenHeight: 1440,
      }),
      'low',
    ],
  ] as const)('%s → %s', (_name, d, tier) => {
    expect(autoTier(d)).toBe(tier)
  })
})

describe('resolveGraphics', () => {
  it('Low is the compatibility mode', () => {
    const q = resolveGraphics(g({ preset: 'low' }), phone({ deviceMemory: 8 }))
    expect(q).toMatchObject({
      tier: 'low',
      dpr: 1,
      antialias: false,
      glass: 'standard',
      detail: 'low',
      segments: 16,
      labels3d: false,
      frameloop: 'demand',
      suggest2d: true,
    })
  })
  it('High caps sharpness at 2 and uses the glass material', () => {
    const q = resolveGraphics(g({ preset: 'high' }), phone({ devicePixelRatio: 3 }))
    expect(q).toMatchObject({
      tier: 'high',
      dpr: 2,
      antialias: true,
      glass: 'physical',
      detail: 'high',
      segments: 48,
    })
  })
  it('Auto follows the device and reports what it chose', () => {
    const q = resolveGraphics(g(), phone({ deviceMemory: 8, cores: 8 }))
    expect(q.tier).toBe('high')
    expect(q.autoTier).toBe('high')
  })
  it('the frame-rate cap only lowers Auto, never raises it', () => {
    expect(resolveGraphics(g(), phone({ deviceMemory: 8 }), 'medium').tier).toBe('medium')
    expect(resolveGraphics(g(), phone({ deviceMemory: 2 }), 'high').tier).toBe('low')
    // An explicit preset is the user's choice.
    expect(resolveGraphics(g({ preset: 'high' }), phone(), 'low').tier).toBe('high')
  })
  it('Custom uses the advanced toggles', () => {
    const q = resolveGraphics(
      g({
        preset: 'custom',
        sharpness: 1,
        antialias: false,
        realisticGlass: true,
        labels3d: false,
      }),
      phone(),
    )
    expect(q).toMatchObject({
      tier: 'custom',
      dpr: 1,
      antialias: false,
      glass: 'physical',
      detail: 'high',
      segments: 48,
      labels3d: false,
    })
  })
})

describe('chooseBenchView (P8-15)', () => {
  it('uses 2D without WebGL 2 whatever the choice', () => {
    expect(chooseBenchView('3d', g(), phone({ webgl: false }))).toBe('2d')
  })
  it('Auto: 2D on the compatibility preset or a Low device, else 3D', () => {
    expect(chooseBenchView('auto', g({ preset: 'low' }), phone())).toBe('2d')
    expect(chooseBenchView('auto', g(), phone({ deviceMemory: 2 }))).toBe('2d')
    expect(chooseBenchView('auto', g(), phone())).toBe('3d')
    expect(chooseBenchView('auto', g({ preset: 'high' }), phone({ deviceMemory: 2 }))).toBe('3d')
  })
  it('respects an explicit choice', () => {
    expect(chooseBenchView('2d', g({ preset: 'high' }), phone())).toBe('2d')
    expect(chooseBenchView('3d', g({ preset: 'low' }), phone())).toBe('3d')
  })
})

describe('usePerfCap', () => {
  it('steps down one tier at a time and never back up', () => {
    usePerfCap.getState().decline('high')
    expect(usePerfCap.getState().cap).toBe('medium')
    usePerfCap.getState().decline('high')
    expect(usePerfCap.getState().cap).toBe('medium')
    usePerfCap.getState().decline('medium')
    expect(usePerfCap.getState().cap).toBe('low')
  })
})

describe('model detail (P8-56)', () => {
  it('follows the preset: Low → Low-poly, Medium → Mid-poly, High → High-poly', () => {
    expect(resolveGraphics(g({ preset: 'low' }), phone()).detail).toBe('low')
    expect(resolveGraphics(g({ preset: 'medium' }), phone()).detail).toBe('mid')
    expect(resolveGraphics(g({ preset: 'high' }), phone()).detail).toBe('high')
  })
  it('a detail chosen by hand wins, with its own segment count', () => {
    const q = resolveGraphics(g({ preset: 'low', modelDetail: 'high' }), phone())
    expect(q).toMatchObject({ detail: 'high', segments: DETAIL_SEGMENTS.high })
    expect(resolveGraphics(g({ preset: 'high', modelDetail: 'low' }), phone()).segments).toBe(16)
  })
  it('steps down with the frame-rate cap on Auto', () => {
    expect(resolveGraphics(g(), phone({ deviceMemory: 8, cores: 8 }), 'medium').detail).toBe('mid')
  })
})

describe('chooseBenchQuality (P8-58)', () => {
  const fast: BenchHints = {
    webgl: true,
    wasm: true,
    reducedMotion: false,
    saveData: false,
    tier: 'high',
  }
  const measured: BenchMeasure = { physics3dMs: 1.2, physics2dMs: 0.6, fps: { high: 58, mid: 60 } }
  const base: BenchChoiceInput = {
    view: '3d',
    flag: true,
    detail: 'high',
    autoDetail: true,
    physics: 'auto',
    hints: fast,
    measure: measured,
  }
  const choose = (o: Partial<BenchChoiceInput>) => chooseBenchQuality({ ...base, ...o })

  it('Auto on a fast device: High-poly with Rapier in 3D and planck in 2D', () => {
    expect(choose({})).toEqual({ detail: 'high', style: 'realistic', backend: 'rapier3d' })
    expect(choose({ view: '2d' })).toEqual({
      detail: 'high',
      style: 'realistic',
      backend: 'planck2d',
    })
  })
  it('Auto gives Realistic with Mid-poly and High-poly, Quirky with Low-poly', () => {
    expect(choose({ detail: 'mid' }).style).toBe('realistic')
    expect(choose({ detail: 'low' })).toEqual({ detail: 'low', style: 'quirky', backend: 'simple' })
  })
  it('the flag off means Quirky everywhere and no engine', () => {
    expect(choose({ flag: false })).toMatchObject({ backend: 'simple', reason: 'off' })
    expect(choose({ flag: false, physics: 'realistic' }).backend).toBe('simple')
  })
  it('every model detail with every physics style chosen by hand', () => {
    for (const detail of ['low', 'mid', 'high'] as const) {
      expect(choose({ detail, autoDetail: false, physics: 'realistic' })).toMatchObject({
        detail,
        style: 'realistic',
        backend: 'rapier3d',
      })
      expect(choose({ detail, autoDetail: false, physics: 'quirky' })).toMatchObject({
        detail,
        style: 'quirky',
        backend: 'simple',
      })
      expect(choose({ detail, autoDetail: false }).style).toBe(
        detail === 'low' ? 'quirky' : 'realistic',
      )
    }
  })
  it('High-poly + Quirky and Low-poly + Realistic', () => {
    expect(choose({ autoDetail: false, physics: 'quirky' })).toMatchObject({
      detail: 'high',
      backend: 'simple',
    })
    expect(choose({ detail: 'low', autoDetail: false, physics: 'realistic' })).toMatchObject({
      detail: 'low',
      backend: 'rapier3d',
    })
  })
  it('Realistic by hand falls back to Quirky only when the engine cannot run', () => {
    const noWasm = { ...fast, wasm: false }
    expect(choose({ physics: 'realistic', hints: noWasm })).toMatchObject({
      backend: 'simple',
      reason: 'unavailable',
    })
    // 2D needs no WebAssembly.
    expect(choose({ view: '2d', physics: 'realistic', hints: noWasm }).backend).toBe('planck2d')
    const slow = { ...measured, physics3dMs: 12 }
    expect(choose({ physics: 'realistic', measure: slow })).toMatchObject({ reason: 'tooHeavy' })
    // Slow but not failing: chosen by hand, it still runs.
    const slowish = { ...measured, physics3dMs: 6 }
    expect(choose({ physics: 'realistic', measure: slowish }).backend).toBe('rapier3d')
    // Reduced motion and data saver don't override a choice by hand.
    const hints = { ...fast, reducedMotion: true, saveData: true }
    expect(choose({ physics: 'realistic', hints }).backend).toBe('rapier3d')
  })
  it('Auto stays Quirky until the device check has run, and when physics does not fit', () => {
    expect(choose({ measure: null })).toMatchObject({
      detail: 'high',
      backend: 'simple',
      reason: 'checking',
    })
    expect(choose({ measure: { ...measured, physics3dMs: 5 } })).toMatchObject({
      reason: 'tooHeavy',
    })
  })
  it('Auto uses Quirky with reduced motion, and in 3D with data saver', () => {
    expect(choose({ hints: { ...fast, reducedMotion: true } }).reason).toBe('reducedMotion')
    expect(choose({ hints: { ...fast, saveData: true } }).reason).toBe('saveData')
    expect(choose({ view: '2d', hints: { ...fast, saveData: true } }).backend).toBe('planck2d')
  })
  it('the device check caps Auto detail: High-poly needs 50 fps, Mid-poly 30', () => {
    expect(choose({ measure: { ...measured, fps: { high: 42 } } }).detail).toBe('mid')
    expect(choose({ measure: { ...measured, fps: { high: 20, mid: 24 } } })).toMatchObject({
      detail: 'low',
      style: 'quirky',
    })
    // A detail chosen by hand is kept.
    const slowFps = { ...measured, fps: { high: 20 } }
    expect(choose({ autoDetail: false, measure: slowFps }).detail).toBe('high')
  })
  it('a slowed-down device (Low tier, slow check) gets Low-poly and Quirky', () => {
    const slowPhone: BenchHints = { ...fast, tier: 'low' }
    const measure = { physics3dMs: 9, fps: { mid: 22 } }
    expect(choose({ detail: 'low', hints: slowPhone, measure })).toEqual({
      detail: 'low',
      style: 'quirky',
      backend: 'simple',
    })
  })
  it('steps down mid-lesson: detail first, then Realistic → Quirky on Auto only', () => {
    const s = usePerfCap.getState()
    usePerfCap.setState({ cap: null, physicsDown: false })
    s.declineBench({ tier: 'high', autoPreset: true, autoPhysics: true })
    expect(usePerfCap.getState()).toMatchObject({ cap: 'medium', physicsDown: false })
    s.declineBench({ tier: 'medium', autoPreset: true, autoPhysics: true })
    expect(usePerfCap.getState()).toMatchObject({ cap: 'low', physicsDown: false })
    s.declineBench({ tier: 'low', autoPreset: true, autoPhysics: true })
    expect(usePerfCap.getState().physicsDown).toBe(true)
    expect(choose({ physicsDown: true })).toMatchObject({
      backend: 'simple',
      reason: 'steppedDown',
    })
    // Realistic chosen by hand is never stepped down.
    expect(choose({ physicsDown: true, physics: 'realistic' }).backend).toBe('rapier3d')
    usePerfCap.setState({ cap: null, physicsDown: false })
    s.declineBench({ tier: 'high', autoPreset: false, autoPhysics: false })
    expect(usePerfCap.getState()).toMatchObject({ cap: null, physicsDown: false })
  })
})
