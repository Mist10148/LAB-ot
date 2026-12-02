import { describe, expect, it } from 'vitest'
import { getChallenge, lessons } from '@/content'
import {
  bugHuntReducer,
  currentClue,
  initialBugHunt,
  isSolved,
  type BugHuntAction,
} from './bughunt'

const challenge = getChallenge('red-cabbage-ph', 'messy-table')!
const run = (actions: BugHuntAction[]) => actions.reduce(bugHuntReducer(challenge), initialBugHunt)

describe('bug hunt', () => {
  it('every bundled lesson has at least one bug hunt', () => {
    for (const l of lessons) expect(l.challenges?.length).toBeGreaterThan(0)
  })

  it('tapping a fine item is a miss, tapping a bug opens its fix', () => {
    const s = run([{ type: 'tap', item: 'spoon' }])
    expect(s.lastOk).toBe('spoon')
    expect(s.misses).toBe(1)
    const s2 = bugHuntReducer(challenge)(s, { type: 'tap', item: 'bleach' })
    expect(s2.active).toBe('bug-bleach')
  })

  it('a wrong fix gives feedback and keeps the bug open; the right fix explains why', () => {
    const s = run([
      { type: 'tap', item: 'bleach' },
      { type: 'choose', option: 'a' },
    ])
    expect(s.wrongOption).toBe('a')
    expect(s.active).toBe('bug-bleach')
    const s2 = bugHuntReducer(challenge)(s, { type: 'choose', option: 'b' })
    expect(s2.fixed).toEqual(['bug-bleach'])
    expect(s2.explained).toBe('bug-bleach')
    expect(s2.misses).toBe(0)
  })

  it('shows a clue after two misses', () => {
    expect(currentClue(challenge, run([{ type: 'tap', item: 'spoon' }]))).toBeUndefined()
    const s = run([
      { type: 'tap', item: 'spoon' },
      { type: 'tap', item: 'cup-a' },
    ])
    expect(currentClue(challenge, s)?.en).toMatch(/never be on/)
  })

  it('is solved once every bug is fixed', () => {
    const actions: BugHuntAction[] = challenge.bugs.flatMap((b) => [
      { type: 'tap', item: b.item } as const,
      { type: 'choose', option: b.answer } as const,
    ])
    expect(isSolved(challenge, run(actions))).toBe(true)
    expect(isSolved(challenge, run(actions.slice(0, 2)))).toBe(false)
  })
})
