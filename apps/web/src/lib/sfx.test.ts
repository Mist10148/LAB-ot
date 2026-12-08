import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSettings } from './settings'
import { playSfx, pourLoop } from './sfx'

describe('sound effects', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    useSettings.getState().update({ sounds: true })
  })

  it('loads nothing while sounds are off', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    useSettings.getState().update({ sounds: false })
    playSfx('success')
    pourLoop(true)
    pourLoop(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('stays silent, without errors, where the browser has no audio', () => {
    expect(() => {
      playSfx('pour', { delay: 0.45, seconds: 0.7 })
      pourLoop(true)
      pourLoop(false)
    }).not.toThrow()
  })
})
