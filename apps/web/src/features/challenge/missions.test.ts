import { describe, expect, it } from 'vitest'
import type { MissionsFile } from '@/content/types'
import { missions } from '@/content'
import { missionStates, nextMission } from './missions'

const L = { en: 'x' }
const file: MissionsFile = {
  units: [
    {
      id: 'u1',
      title: L,
      story: L,
      nodes: [
        { id: 'a', kind: 'lesson', lessonId: 'lesson-a' },
        { id: 'a-bug', kind: 'bughunt', lessonId: 'lesson-a', challengeId: 'c1', after: ['a'] },
        { id: 'b', kind: 'lesson', lessonId: 'lesson-b', after: ['a'] },
      ],
    },
    {
      id: 'u2',
      title: L,
      story: L,
      nodes: [
        { id: 's', kind: 'soon', catalogId: 'x', after: ['b'] },
        { id: 'c', kind: 'lesson', lessonId: 'lesson-c' },
      ],
    },
  ],
}
const none = { completedLessons: new Set<string>(), fixedChallenges: new Set<string>() }

describe('missionStates', () => {
  it('opens only the first node at the start', () => {
    const s = missionStates(file, none)
    expect([...s.values()]).toEqual(['open', 'locked', 'locked', 'locked', 'locked'])
  })

  it('branches: finishing a lesson opens both the bug hunt and the next lesson', () => {
    const s = missionStates(file, { ...none, completedLessons: new Set(['lesson-a']) })
    expect(s.get('a')).toBe('done')
    expect(s.get('a-bug')).toBe('open')
    expect(s.get('b')).toBe('open')
    expect(nextMission(file, s)?.id).toBe('a-bug')
  })

  it('marks bug hunts done from fixed challenges', () => {
    const s = missionStates(file, {
      completedLessons: new Set(['lesson-a']),
      fixedChallenges: new Set(['lesson-a:c1']),
    })
    expect(s.get('a-bug')).toBe('done')
  })

  it('shows coming-soon nodes once reached without blocking what follows', () => {
    const s = missionStates(file, { ...none, completedLessons: new Set(['lesson-a', 'lesson-b']) })
    expect(s.get('s')).toBe('soon')
    expect(s.get('c')).toBe('open')
  })

  it('bundled missions start with exactly one open node', () => {
    const s = missionStates(missions, none)
    expect([...s.values()].filter((v) => v === 'open')).toHaveLength(1)
  })
})
