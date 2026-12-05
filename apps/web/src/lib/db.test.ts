import 'fake-indexeddb/auto'
import { makeEvent } from '@/features/assessment/events'
import { db, recordEvent, saveSession, type SessionRecord } from './db'

const session = (id: string, classId: string | null): SessionRecord =>
  ({
    id,
    lessonId: 'red-cabbage-ph',
    mode: 'virtual',
    groupName: 'G',
    classCode: null,
    classId,
    status: 'active',
    currentStepId: null,
    flag: null,
    startedAt: 1,
    updatedAt: 1,
    score: null,
    state: {},
  }) as unknown as SessionRecord

describe('db indexes for sync (v4)', () => {
  beforeEach(async () => {
    await db.outbox.clear()
    await db.sessions.clear()
  })

  it('tags outbox rows with their session and finds a class by index', async () => {
    await saveSession(session('s1', 'c1'))
    await saveSession(session('s2', 'c2'))
    await recordEvent(makeEvent('s1', 'check_attempt', {}))
    expect(await db.sessions.where('classId').equals('c1').primaryKeys()).toEqual(['s1'])
    const rows = await db.outbox.where('sessionId').equals('s1').toArray()
    expect(rows.map((r) => r.table).sort()).toEqual(['events', 'sessions'])
  })
})
