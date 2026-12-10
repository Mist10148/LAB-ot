import { renderHook } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { useSettings } from './settings'
import { useApplyTheme } from './theme'

afterEach(() => {
  act(() => useSettings.getState().update({ design: 'clay', theme: 'light' }))
  delete document.documentElement.dataset.design
  document.documentElement.classList.remove('dark')
})

describe('useApplyTheme', () => {
  it('leaves Clay Notebook, the default, without a design marker', () => {
    renderHook(() => useApplyTheme())
    expect(useSettings.getState().design).toBe('clay')
    expect(document.documentElement.dataset.design).toBeUndefined()
  })

  it('marks <html> for Marker Notebook and clears it again', () => {
    renderHook(() => useApplyTheme())
    act(() => useSettings.getState().update({ design: 'marker' }))
    expect(document.documentElement.dataset.design).toBe('marker')
    act(() => useSettings.getState().update({ design: 'clay' }))
    expect(document.documentElement.dataset.design).toBeUndefined()
  })

  it('keeps the design and the dark theme independent', () => {
    renderHook(() => useApplyTheme())
    act(() => useSettings.getState().update({ design: 'marker', theme: 'dark' }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.dataset.design).toBe('marker')
  })
})
