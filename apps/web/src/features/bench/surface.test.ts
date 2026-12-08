import { realSize, resolveSurface, type BenchTray } from './surface'

const at = (tray: BenchTray, o: Partial<Parameters<typeof resolveSurface>[0]> = {}) =>
  resolveSurface({ tray, anchored: false, inXR: false, cameraOverlay: false, ...o })

describe('resolveSurface (P8-170)', () => {
  it('Auto keeps the old behaviour: the tray, except on the printed mat', () => {
    expect(at('auto')).toBe('tray')
    expect(at('auto', { cameraOverlay: true })).toBe('tray')
    expect(at('auto', { inXR: true })).toBe('tray')
    expect(at('auto', { cameraOverlay: true, anchored: true })).toBe('surface')
  })

  it('Virtual tray always draws the tray, even on the mat', () => {
    expect(at('virtual', { cameraOverlay: true, anchored: true })).toBe('tray')
    expect(at('virtual', { inXR: true })).toBe('tray')
  })

  it('No tray stands on the real surface with a camera, a plain table without', () => {
    expect(at('none', { inXR: true })).toBe('surface')
    expect(at('none', { cameraOverlay: true })).toBe('surface')
    expect(at('none', { cameraOverlay: true, anchored: true })).toBe('surface')
    expect(at('none')).toBe('table')
  })

  it('real size only when no tray was chosen and the camera shows the table', () => {
    expect(realSize('none', 'surface')).toBe(true)
    expect(realSize('auto', 'surface')).toBe(false)
    expect(realSize('none', 'table')).toBe(false)
  })
})
