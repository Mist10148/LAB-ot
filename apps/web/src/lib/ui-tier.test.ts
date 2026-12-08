import { describe, expect, it } from 'vitest'
import { uiTier } from './ui-tier'

const none = { saveData: false, reducedMotion: false }

describe('uiTier', () => {
  it('follows the device tier on Auto', () => {
    expect(uiTier('low', 'auto', none)).toBe('lite')
    expect(uiTier('medium', 'auto', none)).toBe('standard')
    expect(uiTier('high', 'auto', none)).toBe('rich')
  })

  it('follows a preset the group chose over the device', () => {
    expect(uiTier('high', 'low', none)).toBe('lite')
    expect(uiTier('low', 'high', none)).toBe('rich')
  })

  it('keeps the device tier for a Custom preset', () => {
    expect(uiTier('medium', 'custom', none)).toBe('standard')
  })

  it('drops to lite for Save Data or reduced motion', () => {
    expect(uiTier('high', 'high', { saveData: true, reducedMotion: false })).toBe('lite')
    expect(uiTier('high', 'auto', { saveData: false, reducedMotion: true })).toBe('lite')
  })
})
