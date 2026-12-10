import {
  ACCOUNT_SNOOZE_MS,
  DEFAULT_GRAPHICS,
  detailForPreset,
  migrateSettings,
  SETTINGS_VERSION,
  shouldOfferAccount,
  useSettings,
} from './settings'

describe('settings migration (P8-17)', () => {
  it('is at version 9', () => {
    expect(SETTINGS_VERSION).toBe(9)
  })
  it('v9 makes Light the default theme and keeps a chosen Dark', () => {
    expect(migrateSettings({ theme: 'system' }, 8).theme).toBe('light')
    expect(migrateSettings({}, 8).theme).toBe('light')
    expect(migrateSettings({ theme: 'dark' }, 8).theme).toBe('dark')
    expect(migrateSettings({ theme: 'system' }, 9).theme).toBe('system')
  })
  it('v8 marks the welcome page done for anyone past the first-run card (P8-312)', () => {
    expect(migrateSettings({ privacyAccepted: true }, 7).welcome).toBe('done')
    expect(migrateSettings({ privacyAccepted: false }, 7).welcome).toBeUndefined()
    expect(migrateSettings({ privacyAccepted: true, welcome: 'skipped' }, 7).welcome).toBe(
      'skipped',
    )
    expect(useSettings.getState().welcome).toBeUndefined()
  })
  it('v7 adds Show labels from the 3D labels toggle, so the bench looks the same (P8-291)', () => {
    expect(migrateSettings({ locale: 'en' }, 6).showLabels).toBe('on')
    expect(
      migrateSettings({ graphics: { ...DEFAULT_GRAPHICS, labels3d: false } }, 6).showLabels,
    ).toBe('off')
    expect(migrateSettings({ showLabels: 'tap' }, 6).showLabels).toBe('tap')
    expect(useSettings.getState().showLabels).toBe('on')
  })
  it('v6 renames Direct to Touch & mouse and keeps the other modes (P8-174)', () => {
    expect(migrateSettings({ arInteraction: 'direct' }, 5).arInteraction).toBe('touch')
    expect(migrateSettings({ arInteraction: 'buttons' }, 5).arInteraction).toBe('buttons')
    expect(migrateSettings({ arInteraction: 'view' }, 4).arInteraction).toBe('view')
    expect(migrateSettings({ arInteraction: 'touch' }, 6).arInteraction).toBe('touch')
  })
  it('v5 adds the tray choice as Auto, so everyone keeps the old bench (P8-169)', () => {
    expect(migrateSettings({ locale: 'en' }, 4).benchTray).toBe('auto')
    expect(migrateSettings({ locale: 'en', arInteraction: 'buttons' }, 2)).toMatchObject({
      benchTray: 'auto',
      arInteraction: 'buttons',
    })
    expect(migrateSettings({ benchTray: 'none' }, 4).benchTray).toBe('none')
    expect(useSettings.getState().benchTray).toBe('auto')
  })
  it('v4 adds no account prompt snooze yet (P8-109)', () => {
    expect(migrateSettings({ locale: 'en' }, 3).accountPromptSnoozedUntil).toBeNull()
    expect(migrateSettings({ accountPromptSnoozedUntil: 5 }, 3).accountPromptSnoozedUntil).toBe(5)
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
    expect(s.arInteraction).toBe('touch')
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
    expect(s.arInteraction).toBe('touch')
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

describe('the "Save your progress?" prompt (P8-109, P8-110)', () => {
  const base = {
    configured: true,
    role: null,
    anonymous: false,
    completedLessons: 1,
    snoozedUntil: null,
    now: 1_000_000_000,
  }
  it('is offered after a first finished lesson, never before', () => {
    expect(shouldOfferAccount(base)).toBe(true)
    expect(shouldOfferAccount({ ...base, completedLessons: 0 })).toBe(false)
  })
  it('"Not now" hides it for 7 days, and it comes back at exactly 7 days', () => {
    const snoozedUntil = base.now + ACCOUNT_SNOOZE_MS
    expect(ACCOUNT_SNOOZE_MS).toBe(7 * 24 * 3_600_000)
    expect(shouldOfferAccount({ ...base, snoozedUntil, now: snoozedUntil - 1 })).toBe(false)
    expect(shouldOfferAccount({ ...base, snoozedUntil, now: snoozedUntil })).toBe(true)
  })
  it('is never shown without a backend, to a teacher or to a learner already signed in', () => {
    expect(shouldOfferAccount({ ...base, configured: false })).toBe(false)
    expect(shouldOfferAccount({ ...base, role: 'teacher' })).toBe(false)
    expect(shouldOfferAccount({ ...base, role: 'learner' })).toBe(false)
    // An anonymous group (or solo AI user) is offered it: it can upgrade in place.
    expect(shouldOfferAccount({ ...base, role: 'group', anonymous: true })).toBe(true)
  })
})
