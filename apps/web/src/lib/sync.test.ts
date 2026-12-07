import { makeEvent } from '@/features/assessment/events'
import type { OutboxItem, SessionRecord } from './db'
import {
  backoffMs,
  deletableIds,
  groupBySession,
  isSendable,
  isTransient,
  MAX_ATTEMPTS,
  LOCAL_ONLY_TTL_MS,
  sessionIdOf,
  staleLocalOnly,
  toRows,
} from './sync'

const session = (id: string, extra: Partial<SessionRecord> = {}): SessionRecord => ({
  id,
  lessonId: 'red-cabbage-ph',
  mode: 'improvised',
  groupName: 'Grupo 3',
  classCode: null,
  status: 'in_progress',
  currentStepId: 'prep-cups',
  flag: null,
  startedAt: 0,
  updatedAt: 1000,
  completedAt: null,
  state: {},
  score: null,
  ...extra,
})
const item = (
  table: OutboxItem['table'],
  payload: unknown,
  id = String(Math.random()),
): OutboxItem => ({
  id,
  table,
  payload,
  createdAt: 0,
  attempts: 0,
})

describe('toRows', () => {
  it('keeps the latest write per session and maps to snake_case', () => {
    const { sessions } = toRows([
      item('sessions', session('s1')),
      item('sessions', session('s1', { status: 'completed', completedAt: 5000 })),
    ])
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({
      id: 's1',
      status: 'completed',
      lesson_id: 'red-cabbage-ph',
    })
    expect(sessions[0].completed_at).toBe(new Date(5000).toISOString())
    expect(sessions[0]).not.toHaveProperty('state')
  })

  it('never syncs demo sessions', () => {
    expect(toRows([item('sessions', session('d', { demo: true }))]).sessions).toHaveLength(0)
  })

  it('maps events with their client id (idempotent upsert)', () => {
    const e = makeEvent('s1', 'check_attempt', { result: 'correct' }, 'do-a')
    const { events } = toRows([item('events', e)])
    expect(events[0]).toMatchObject({
      id: e.id,
      session_id: 's1',
      type: 'check_attempt',
      step_id: 'do-a',
    })
  })
})

describe('outbox helpers', () => {
  it('backs off exponentially and caps at 30 minutes', () => {
    expect(backoffMs(1)).toBe(15_000)
    expect(backoffMs(2)).toBe(30_000)
    expect(backoffMs(3)).toBe(60_000)
    expect(backoffMs(20)).toBe(30 * 60_000)
  })

  it('skips dead rows and rows still in backoff', () => {
    const base = item('events', {}, 'a')
    expect(isSendable(base, 1000)).toBe(true)
    expect(isSendable({ ...base, attempts: MAX_ATTEMPTS }, 1000)).toBe(false)
    expect(isSendable({ ...base, nextAttemptAt: 2000 }, 1000)).toBe(false)
    expect(isSendable({ ...base, nextAttemptAt: 500 }, 1000)).toBe(true)
  })

  it('keeps a session row that was re-saved while uploading', () => {
    const sent = [
      { ...item('sessions', session('s1'), 'session:s1'), rev: 2 },
      { ...item('events', {}, 'e1'), rev: 1 },
    ]
    const current = [{ ...sent[0], rev: 3 }, sent[1]]
    expect(deletableIds(sent, current)).toEqual(['e1'])
  })

  it('ignores rows that are already gone', () => {
    const sent = [item('events', {}, 'e1')]
    expect(deletableIds(sent, [undefined])).toEqual([])
  })
})

describe('groupBySession (B-31)', () => {
  it('keeps each session with its own events so one bad session fails alone', () => {
    const e1 = makeEvent('s1', 'step_completed', {})
    const e2 = makeEvent('s2', 'step_completed', {})
    const items = [
      item('sessions', session('s1')),
      item('events', e1),
      item('sessions', session('s2')),
      item('events', e2),
    ]
    const groups = groupBySession(items)
    expect(groups).toHaveLength(2)
    expect(groups.map((g) => g.map(sessionIdOf))).toEqual([
      ['s1', 's1'],
      ['s2', 's2'],
    ])
  })
})

describe('isTransient (B-93)', () => {
  it('treats network and server outages as transient', () => {
    expect(isTransient({ message: 'TypeError: Failed to fetch' })).toBe(true)
    expect(isTransient({ code: '', message: 'NetworkError when attempting to fetch' })).toBe(true)
    expect(isTransient({ code: '503', message: 'Service Unavailable' })).toBe(true)
  })
  it('counts real rejections toward the attempt limit', () => {
    expect(isTransient({ code: '23503', message: 'violates foreign key' })).toBe(false)
    expect(isTransient({ code: '42501', message: 'permission denied' })).toBe(false)
    expect(isTransient(null)).toBe(false)
  })
})

describe('staleLocalOnly (B-165)', () => {
  it('drops only old rows of work outside a class', () => {
    const now = LOCAL_ONLY_TTL_MS + 10_000
    const old = { createdAt: 0 }
    const solo = { ...item('sessions', session('solo'), 'a'), ...old }
    const game = {
      ...item('events', makeEvent('game:dye', 'observation_recorded', {}), 'b'),
      ...old,
    }
    const cls = { ...item('sessions', session('cls'), 'c'), ...old }
    const fresh = { ...item('sessions', session('solo'), 'd'), createdAt: now - 1000 }
    const classOf = new Map([
      ['solo', null],
      ['cls', 'class-1'],
    ])
    expect(staleLocalOnly([solo, game, cls, fresh], classOf, now)).toEqual(['a', 'b'])
  })
})
