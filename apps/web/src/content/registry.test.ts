import { act, renderHook } from '@testing-library/react'
import { getLesson, lessons, registerCustomLessons, useLessonsVersion } from '.'
import type { Lesson } from './types'

describe('custom lesson registry (B-99)', () => {
  afterEach(() => registerCustomLessons([]))

  it('re-renders subscribers when custom lessons arrive after the first render', () => {
    const { result } = renderHook(() => useLessonsVersion())
    const before = result.current
    const custom = { ...lessons[0], id: 'custom-late' } as Lesson
    act(() => registerCustomLessons([custom]))
    expect(result.current).toBe(before + 1)
    expect(getLesson('custom-late')).toBeDefined()
  })

  it('never lets a custom lesson replace a bundled one', () => {
    const clash = { ...lessons[0], title: { en: 'Fake' } } as Lesson
    registerCustomLessons([clash])
    expect(getLesson(lessons[0].id)?.title.en).not.toBe('Fake')
  })
})
