import {
  DEFAULT_GRAPHICS,
  detailForPreset,
  migrateSettings,
  SETTINGS_VERSION,
  useSettings,
} from './settings'

describe('settings migration (P8-17)', () => {
  it('is at version 3', () => {
    expect(SETTINGS_VERSION).toBe(3)
  })
  it('fills graphics, bench view and interaction for a v1 save', () => {
    const v1 = { locale: 'fil', groupName: 'Mabini', hintLevel: 'strict', theme: 'dark' }
    const s = migrateSettings(v1, 1)
    expect(s).toMatchObject({
      locale: 'fil',
      groupName: 'Mabini',
      hintLevel: 'strict',
      theme: 'dark',
    })
    expect(s.graphics).toEqual(DEFAULT_GRAPHICS)
    expect(s.benchView).toBe('auto')
    expect(s.arInteraction).toBe('direct')
  })
  it('keeps the Hiligaynon to Filipino migration for v0 saves', () => {
    expect(migrateSettings({ locale: 'hil' }, 0).locale).toBe('fil')
    expect(migrateSettings({ locale: 'xx' }, 0).locale).toBe('en')
    expect(migrateSettings(undefined, 0)).toMatchObject({ locale: 'en', benchView: 'auto' })
  })
  it('keeps graphics values a save already has', () => {
    const s = migrateSettings({ locale: 'en', graphics: { preset: 'low' } }, 1)
    expect(s.graphics).toEqual({ ...DEFAULT_GRAPHICS, preset: 'low', modelDetail: 'low' })
  })
  it('defaults the store to Auto everything', () => {
    const s = useSettings.getState()
    expect(s.graphics.preset).toBe('auto')
    expect(s.benchView).toBe('auto')
    expect(s.arInteraction).toBe('direct')
  })
})

describe('settings migration to v3 (P8-49)', () => {
  const v2 = (graphics: object) => migrateSettings({ locale: 'en', graphics }, 2).graphics
  it('maps each preset to its model detail', () => {
    expect(v2({ ...DEFAULT_GRAPHICS, preset: 'auto' })?.modelDetail).toBe('auto')
    expect(v2({ preset: 'low' })?.modelDetail).toBe('low')
    expect(v2({ preset: 'medium' })?.modelDetail).toBe('mid')
    expect(v2({ preset: 'high' })?.modelDetail).toBe('high')
  })
  it('keeps High-poly for Custom with realistic glass, else Mid-poly', () => {
    expect(v2({ preset: 'custom', realisticGlass: true })?.modelDetail).toBe('high')
    expect(v2({ preset: 'custom', realisticGlass: false })?.modelDetail).toBe('mid')
  })
  it('starts physics on Auto and keeps the other graphics values', () => {
    const g = v2({ preset: 'high', sharpness: 2, fitToMat: false })
    expect(g).toMatchObject({ preset: 'high', sharpness: 2, fitToMat: false, physics: 'auto' })
  })
  it('leaves a v3 save alone', () => {
    const g = { ...DEFAULT_GRAPHICS, preset: 'low' as const, modelDetail: 'high' as const }
    expect(migrateSettings({ graphics: g }, 3).graphics).toEqual(g)
  })
  it('names the detail of every preset', () => {
    expect(detailForPreset('auto')).toBe('auto')
    expect(detailForPreset('custom', false)).toBe('mid')
  })
  it('has no device check before the first bench', () => {
    expect(useSettings.getState().deviceCheck).toBeNull()
  })
})
