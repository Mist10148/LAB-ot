import { emptySandbox } from './bench'
import {
  isSandboxSession,
  SANDBOX_MODE,
  sandboxEvents,
  sandboxRecord,
  sandboxSummaryIds,
} from './session'

describe('sandbox sessions (P8-74)', () => {
  it('saves as a lesson-like session the server accepts: an existing mode, never completed', () => {
    const state = { ...emptySandbox('real'), explored: ['vinegar'], found: ['red-cabbage-ph'] }
    const rec = sandboxRecord(
      's1',
      state,
      { groupName: '', classCode: 'ABC123', classId: 'c1' },
      10,
      20,
    )
    expect(rec).toMatchObject({
      id: 's1',
      lessonId: 'sandbox',
      mode: 'full_kit',
      groupName: 'Group',
      classCode: 'ABC123',
      classId: 'c1',
      status: 'in_progress',
      score: null,
      startedAt: 10,
      updatedAt: 20,
    })
    expect(rec.state).toMatchObject({ sandbox: true, kind: 'real', explored: ['vinegar'] })
    expect(isSandboxSession(rec)).toBe(true)
    expect(Object.values(SANDBOX_MODE).sort()).toEqual(['full_kit', 'improvised', 'virtual'])
  })

  it('records each new material and experiment once', () => {
    const first = sandboxEvents('s1', null, { explored: ['vinegar'], found: [] })
    expect(first.map((e) => [e.type, e.payload])).toEqual([
      ['sandbox_explored', { materialId: 'vinegar' }],
    ])
    const next = sandboxEvents(
      's1',
      { explored: ['vinegar'], found: [] },
      { explored: ['vinegar', 'red_cabbage'], found: ['red-cabbage-ph'] },
    )
    expect(next.map((e) => e.type)).toEqual(['sandbox_explored', 'sandbox_found'])
    expect(next.every((e) => e.sessionId === 's1')).toBe(true)
    expect(
      sandboxEvents('s1', { explored: ['a'], found: ['b'] }, { explored: ['a'], found: ['b'] }),
    ).toEqual([])
  })

  it('summarises a session from its synced events, each id once', () => {
    expect(
      sandboxSummaryIds([
        { type: 'sandbox_explored', payload: { materialId: 'vinegar' } },
        { type: 'sandbox_explored', payload: { materialId: 'vinegar' } },
        { type: 'sandbox_found', payload: { experimentId: 'red-cabbage-ph' } },
        { type: 'check_attempt', payload: {} },
      ]),
    ).toEqual({ explored: ['vinegar'], found: ['red-cabbage-ph'] })
  })
})
