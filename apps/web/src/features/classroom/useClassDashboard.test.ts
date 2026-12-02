import { describe, expect, it } from 'vitest'
import type { SessionRecord } from '@/lib/db'
import { mergeSession } from './useClassDashboard'

const s = (id: string, updatedAt: number, status: SessionRecord['status'] = 'in_progress') =>
  ({ id, updatedAt, status }) as SessionRecord

describe('mergeSession', () => {
  it('replaces an existing session and keeps newest first', () => {
    const list = [s('a', 3), s('b', 2), s('c', 1)]
    const out = mergeSession(list, s('c', 5, 'completed'))
    expect(out.map((x) => x.id)).toEqual(['c', 'a', 'b'])
    expect(out[0].status).toBe('completed')
    expect(out).toHaveLength(3)
  })
  it('adds a new session', () => {
    expect(mergeSession([s('a', 1)], s('b', 2)).map((x) => x.id)).toEqual(['b', 'a'])
  })
})
