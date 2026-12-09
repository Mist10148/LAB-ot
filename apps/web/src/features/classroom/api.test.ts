import { describe, expect, it } from 'vitest'
import {
  allPages,
  assignmentFromRow,
  chunks,
  classFromRow,
  goalFromRow,
  isOpen,
  sessionFromRow,
} from './api'

describe('row mappers', () => {
  it('maps a class row with its settings (P8-323)', () => {
    expect(
      classFromRow({
        id: 'c',
        name: 'x',
        join_code: 'A',
        ai_enabled: false,
        default_hint_level: 'strict',
      }),
    ).toMatchObject({ aiEnabled: false, defaultHintLevel: 'strict' })
    expect(
      classFromRow({ id: 'c', name: 'x', join_code: 'A', default_hint_level: 'odd' }),
    ).toMatchObject({ defaultHintLevel: 'balanced' })
  })
  it('maps a class row', () => {
    expect(
      classFromRow({
        id: 'c',
        name: '7-Rizal',
        grade_level: 7,
        join_code: 'K7P2QX',
        join_open: true,
      }),
    ).toEqual({
      id: 'c',
      name: '7-Rizal',
      gradeLevel: 7,
      joinCode: 'K7P2QX',
      joinOpen: true,
      // A server without the class_settings migration (P8-323) reads as on and balanced.
      aiEnabled: true,
      defaultHintLevel: 'balanced',
    })
  })

  it('maps an assignment with defaults', () => {
    const a = assignmentFromRow({ id: 'a', class_id: 'c', lesson_id: 'red-cabbage-ph' })
    expect(a.allowedModes).toEqual(['full_kit', 'improvised', 'virtual'])
    expect(a.hintLevel).toBe('balanced')
    expect(a.aiLanguage).toBe('auto')
    expect(a.allowVoice).toBe(true)
  })

  it('maps a goal', () => {
    expect(
      goalFromRow({
        id: 'g',
        class_id: 'c',
        title: 'Light the parol',
        metric: 'safety_stars',
        target: 20,
        starts_on: '2026-12-01',
      }),
    ).toMatchObject({ title: 'Light the parol', metric: 'safety_stars', target: 20, endsOn: null })
  })

  it('maps a session row to the local shape', () => {
    const s = sessionFromRow({
      id: 's',
      lesson_id: 'red-cabbage-ph',
      mode: 'virtual',
      group_name: 'Grupo 2',
      class_id: 'c',
      status: 'completed',
      flag: null,
      started_at: '2026-12-03T01:00:00Z',
      updated_at: '2026-12-03T01:20:00Z',
      completed_at: '2026-12-03T01:20:00Z',
      score: { total: 90 },
    })
    expect(s).toMatchObject({ groupName: 'Grupo 2', classId: 'c', status: 'completed', flag: null })
    expect(s.completedAt).toBe(Date.parse('2026-12-03T01:20:00Z'))
  })
})

describe('isOpen', () => {
  const now = Date.parse('2026-12-03T00:00:00Z')
  it('respects open and close times', () => {
    expect(isOpen({ opensAt: null, closesAt: null }, now)).toBe(true)
    expect(isOpen({ opensAt: '2026-12-04T00:00:00Z', closesAt: null }, now)).toBe(false)
    expect(isOpen({ opensAt: null, closesAt: '2026-12-02T00:00:00Z' }, now)).toBe(false)
  })
})

describe('paging (B-94)', () => {
  it('reads every page until a short one', async () => {
    const calls: [number, number][] = []
    const all = await allPages(async (from, to) => {
      calls.push([from, to])
      const n = from < 2000 ? 1000 : 3
      return { data: Array.from({ length: n }, (_, i) => ({ id: from + i })), error: null }
    })
    expect(all).toHaveLength(2003)
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ])
  })
  it('throws on an error instead of returning a partial list', async () => {
    await expect(allPages(async () => ({ data: null, error: new Error('x') }))).rejects.toThrow()
  })
  it('chunks session ids for the in() filter', () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunks([], 200)).toEqual([])
  })
})
