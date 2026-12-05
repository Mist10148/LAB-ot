import { autoTier, chooseBenchView, resolveGraphics, usePerfCap, type DeviceInfo } from './graphics'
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
      segments: 12,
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
      segments: 32,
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
      segments: 12,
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
