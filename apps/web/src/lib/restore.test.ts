import 'fake-indexeddb/auto'
import { makeEvent } from '@/features/assessment/events'
import { db } from './db'
import {
  mergeSessions,
  newEvents,
  toLocalEvent,
  toLocalSession,
  type SessionRowIn,
} from './restore'

const row = (id: string, extra: Partial<SessionRowIn> = {}): SessionRowIn => ({
  id,
  lesson_id: 'red-cabbage-ph',
  mode: 'improvised',
  group_name: 'Bituin',
  class_code: null,
  class_id: null,
  assignment_id: null,
  status: 'completed',
  current_step_id: null,
  flag: null,
  started_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T01:00:00Z',
  completed_at: '2026-12-01T01:00:00Z',
  score: { stars: ['a'] },
  ...extra,
})

describe('restore and merge (P8-107)', () => {
  it('keeps the newer copy of a session and adds the ones this phone lacks', () => {
    const remote = [
      toLocalSession(row('a', { updated_at: '2026-12-02T00:00:00Z' }), 'u1'),
      toLocalSession(row('b'), 'u1'),
      toLocalSession(row('c'), 'u1'),
    ]
    const local = new Map([
      ['a', { updatedAt: Date.parse('2026-12-01T00:00:00Z') }], // older here: server wins
      ['b', { updatedAt: Date.parse('2026-12-05T00:00:00Z') }], // newer here: phone wins
    ])
    expect(mergeSessions(local, remote).map((s) => s.id)).toEqual(['a', 'c'])
  })

  it('brings an unfinished session back as abandoned: there is no paused state to resume', () => {
    const s = toLocalSession(row('x', { status: 'in_progress', completed_at: null }), 'u1')
    expect(s).toMatchObject({ status: 'abandoned', state: null, ownerId: 'u1' })
    expect(toLocalSession(row('y'), 'u1').status).toBe('completed')
  })

  it('maps a holder session back to the local id of work outside a lesson', () => {
    const e = toLocalEvent(
      {
        id: 'e1',
        session_id: 'holder-uuid',
        type: 'minigame_played',
        step_id: null,
        payload: { game: 'dye' },
        client_ts: '2026-12-01T00:00:00Z',
      },
      new Map([['holder-uuid', 'game:dye']]),
    )
    expect(e.sessionId).toBe('game:dye')
  })

  it('writes only the events this phone lacks', () => {
    const a = makeEvent('s', 'step_completed')
    const b = makeEvent('s', 'step_completed')
    expect(newEvents(new Set([a.id]), [a, b])).toEqual([b])
  })

  it('a restore writes nothing to the outbox', async () => {
    await db.outbox.clear()
    await db.sessions.bulkPut([toLocalSession(row('r1'), 'u1')])
    expect(await db.outbox.count()).toBe(0)
  })
})
