import 'fake-indexeddb/auto'
import { makeEvent } from '@/features/assessment/events'
import { db, type SessionRecord } from './db'
import { adoptLocalProgress, unownedSessions } from './learner'

const session = (id: string, extra: Partial<SessionRecord> = {}): SessionRecord => ({
  id,
  lessonId: 'red-cabbage-ph',
  mode: 'virtual',
  groupName: '',
  classCode: null,
  status: 'completed',
  currentStepId: null,
  flag: null,
  startedAt: 0,
  updatedAt: 1,
  completedAt: 1,
  state: null,
  score: null,
  ...extra,
})

describe('saving the progress already on this phone (P8-108)', () => {
  beforeEach(async () => {
    await Promise.all([db.sessions.clear(), db.events.clear(), db.outbox.clear()])
  })

  it('gives the learner the lessons that belong to nobody, and queues them and their events', async () => {
    await db.sessions.bulkPut([
      session('mine'),
      session('theirs', { ownerId: 'u2' }),
      session('demo', { demo: true }),
    ])
    await db.events.bulkPut([
      makeEvent('mine', 'step_completed'),
      makeEvent('theirs', 'step_completed'),
      makeEvent('game:dye', 'minigame_played'),
    ])
    expect(await unownedSessions()).toBe(1)
    expect(await adoptLocalProgress('u1')).toBe(1)
    expect((await db.sessions.get('mine'))!.ownerId).toBe('u1')
    expect((await db.sessions.get('theirs'))!.ownerId).toBe('u2')
    const queued = await db.outbox.toArray()
    expect(queued.every((q) => q.owner === 'u1')).toBe(true)
    // The lesson, its event and the game: never another learner's lesson or a demo.
    expect(queued.map((q) => q.sessionId).sort()).toEqual(['game:dye', 'mine', 'mine'])
  })
})
