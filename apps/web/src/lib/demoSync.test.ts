// P8-212: a demo-path session and its events never reach the sync outbox.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeEvent } from '@/features/assessment/events'
import { db, DEMO_SESSION_PREFIX, recordEvent, saveSession, type SessionRecord } from './db'
import { toRows } from './sync'

const session = (id: string): SessionRecord => ({
  id,
  lessonId: 'refraction-water',
  mode: 'improvised',
  groupName: 'Demo',
  classCode: null,
  classId: null,
  assignmentId: null,
  status: 'in_progress',
  currentStepId: null,
  flag: null,
  startedAt: 1,
  updatedAt: 1,
  completedAt: null,
  state: {},
  score: null,
  demo: true,
})

describe('demo sessions stay on the phone', () => {
  beforeEach(async () => {
    await db.outbox.clear()
    await db.sessions.clear()
    await db.events.clear()
  })

  it('saves the session and its events locally without queuing them', async () => {
    const id = DEMO_SESSION_PREFIX + 'x1'
    await saveSession(session(id))
    await recordEvent(makeEvent(id, 'session_started', { mode: 'improvised' }))
    expect(await db.sessions.get(id)).toBeTruthy()
    expect(await db.events.where('sessionId').equals(id).count()).toBe(1)
    expect(await db.outbox.count()).toBe(0)
  })

  it('drops demo events from an upload even if one was queued earlier', () => {
    const e = makeEvent(DEMO_SESSION_PREFIX + 'x2', 'session_started', {})
    const rows = toRows([{ id: e.id, table: 'events', payload: e, createdAt: 1, attempts: 0 }])
    expect(rows.events).toEqual([])
  })
})
