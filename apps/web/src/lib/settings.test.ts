import { DEFAULT_GRAPHICS, migrateSettings, SETTINGS_VERSION, useSettings } from './settings'

describe('settings migration (P8-17)', () => {
  it('is at version 2', () => {
    expect(SETTINGS_VERSION).toBe(2)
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
    expect(s.graphics).toEqual({ ...DEFAULT_GRAPHICS, preset: 'low' })
  })
  it('defaults the store to Auto everything', () => {
    const s = useSettings.getState()
    expect(s.graphics.preset).toBe('auto')
    expect(s.benchView).toBe('auto')
    expect(s.arInteraction).toBe('direct')
  })
})
