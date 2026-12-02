import { describe, expect, it } from 'vitest'
import type { SessionRecord } from '@/lib/db'
import { cacheMatches } from './store'
import { mergeFetched, mergeSession } from './useClassDashboard'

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

describe('mergeFetched (B-35)', () => {
  const t = (id: string, updatedAt: number) => ({ id, updatedAt }) as SessionRecord
  it('keeps live updates that arrived while the first fetch was running', () => {
    const out = mergeFetched([t('a', 1), t('b', 2)], [t('a', 5), t('c', 3)])
    expect(out.map((x) => [x.id, x.updatedAt])).toEqual([
      ['a', 5],
      ['c', 3],
      ['b', 2],
    ])
  })
  it('ignores a live update older than the fetched row', () => {
    expect(mergeFetched([t('a', 9)], [t('a', 1)])[0].updatedAt).toBe(9)
  })
})

describe('cacheMatches (B-36)', () => {
  it('trusts the cache until auth has loaded (offline start-up)', () => {
    expect(cacheMatches('c1', { ready: false, classId: null })).toBe(true)
  })
  it('rejects another class or a signed-out device', () => {
    expect(cacheMatches('c1', { ready: true, classId: 'c2' })).toBe(false)
    expect(cacheMatches('c1', { ready: true, classId: null })).toBe(false)
    expect(cacheMatches('c1', { ready: true, classId: 'c1' })).toBe(true)
  })
})
