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
  syncFilter,
  withHolders,
  HOLDER_PREFIX,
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

describe('the learner sync gate (P8-105)', () => {
  const owned = (owner: string | null, sid = 's1') => ({
    ...item('sessions', session(sid), `${owner}-${sid}`),
    owner,
  })
  it('sends a learner only the rows it owns, plus its class rows if it joined one', () => {
    const f = syncFilter({ role: 'learner', classId: null, userId: 'u1' })!
    expect(f(owned('u1'))).toBe(true)
    expect(f(owned('u2'))).toBe(false)
    expect(f(owned(null))).toBe(false)
    const inClass = syncFilter({ role: 'learner', classId: 'c1', userId: 'u1' }, new Set(['s9']))!
    expect(inClass(owned(null, 's9'))).toBe(true)
  })
  it('keeps a group to its class, and sends nothing for anyone else', () => {
    const g = syncFilter({ role: 'group', classId: 'c1', userId: 'g' }, new Set(['s1']))!
    expect(g(owned(null, 's1'))).toBe(true)
    expect(g(owned('u1', 's2'))).toBe(false)
    expect(syncFilter({ role: 'group', classId: null, userId: 'g' })).toBeNull()
    expect(syncFilter({ role: 'teacher', classId: null, userId: 't' })).toBeNull()
    expect(syncFilter({ role: null, classId: null, userId: null })).toBeNull()
  })
})

describe('holder sessions for work outside a lesson (P8-106)', () => {
  it('puts a game under one holder session per local id, never completed or in a class', async () => {
    const e1 = makeEvent('game:dye', 'minigame_played', { group: 'Bituin' })
    const e2 = makeEvent('game:dye', 'minigame_played', { group: 'Bituin' })
    const lesson = makeEvent('3f1c2a9e-4b7d-4e35-9a0c-3d5e8f21b7a4', 'step_completed')
    const rows = await withHolders(
      toRows([item('events', e1), item('events', e2), item('events', lesson)]),
      'u1',
    )
    expect(rows.sessions).toHaveLength(1)
    const holder = rows.sessions[0]
    expect(holder).toMatchObject({
      lesson_id: `${HOLDER_PREFIX}game:dye`,
      status: 'in_progress',
      class_id: null,
      mode: 'virtual',
    })
    expect(rows.events.filter((e) => e.session_id === holder.id)).toHaveLength(2)
    // A lesson's own event keeps its session.
    expect(rows.events.find((e) => e.id === lesson.id)!.session_id).toBe(lesson.sessionId)
    // The same learner and local id give the same holder on any phone.
    const again = await withHolders(toRows([item('events', e1)]), 'u1')
    expect(again.sessions[0].id).toBe(holder.id)
  })
})
