import { makeEvent } from '@/features/assessment/events'
import type { OutboxItem, SessionRecord } from './db'
import { toRows } from './sync'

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
const item = (table: OutboxItem['table'], payload: unknown, id = String(Math.random())): OutboxItem => ({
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
    expect(sessions[0]).toMatchObject({ id: 's1', status: 'completed', lesson_id: 'red-cabbage-ph' })
    expect(sessions[0].completed_at).toBe(new Date(5000).toISOString())
    expect(sessions[0]).not.toHaveProperty('state')
  })

  it('never syncs demo sessions', () => {
    expect(toRows([item('sessions', session('d', { demo: true }))]).sessions).toHaveLength(0)
  })

  it('maps events with their client id (idempotent upsert)', () => {
    const e = makeEvent('s1', 'check_attempt', { result: 'correct' }, 'do-a')
    const { events } = toRows([item('events', e)])
    expect(events[0]).toMatchObject({ id: e.id, session_id: 's1', type: 'check_attempt', step_id: 'do-a' })
  })
})
