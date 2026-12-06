import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import {
  offeredQuests,
  QUEST_BONUS,
  QUESTS,
  questBonus,
  questProgress,
  weekKey,
  weekQuests,
} from './quests'

const NOW = new Date(2026, 11, 3, 10).getTime() // Thu 3 Dec 2026
const DAY = 24 * 3600 * 1000
let n = 0
const ev = (
  type: LabEvent['type'],
  payload: Record<string, unknown> = {},
  ts = NOW,
  sessionId = 's1',
  stepId?: string,
): LabEvent => ({ id: `e${n++}`, sessionId, type, payload, clientTs: ts, stepId })
const done = (id: string, lessonId: string, completedAt: number) =>
  ({ id, lessonId, status: 'completed', completedAt }) as SessionRecord

describe('weekly offer', () => {
  it('offers three different quests, the same all week, rotating by week', () => {
    const a = offeredQuests(NOW)
    expect(new Set(a.map((q) => q.id)).size).toBe(3)
    expect(offeredQuests(NOW + DAY).map((q) => q.id)).toEqual(a.map((q) => q.id))
    expect(offeredQuests(NOW + 7 * DAY).map((q) => q.id)).not.toEqual(a.map((q) => q.id))
  })
  it('keys weeks by their Monday', () => {
    expect(weekKey(NOW)).toBe('2026-11-30')
  })
})

describe('questProgress', () => {
  it('counts each prediction once, and only this week', () => {
    const events = [
      ev('prediction_made', { predictionId: 'a' }),
      ev('prediction_made', { predictionId: 'a' }),
      ev('prediction_made', { predictionId: 'b' }),
      ev('prediction_made', { predictionId: 'c' }, NOW - 10 * DAY),
    ]
    expect(questProgress('predict', [], events, NOW)).toBe(2)
  })
  it('counts first-try checks for "own hands"', () => {
    const events = [
      ev('check_attempt', { result: 'correct', attempt: 1 }, NOW, 's1', 'x'),
      ev('check_attempt', { result: 'not_yet', attempt: 1 }, NOW, 's1', 'y'),
      ev('check_attempt', { result: 'correct', attempt: 2 }, NOW, 's1', 'y'),
    ]
    expect(questProgress('own-hands', [], events, NOW)).toBe(1)
  })
  it('counts a lesson new this week, not a repeat', () => {
    const sessions = [
      done('a', 'red-cabbage-ph', NOW - 10 * DAY),
      done('b', 'red-cabbage-ph', NOW),
      done('c', 'baking-soda-balloon', NOW),
    ]
    expect(questProgress('new-lesson', sessions, [], NOW)).toBe(1)
  })
  it('counts observe steps of lessons without colour cups', () => {
    const events = [ev('step_completed', {}, NOW, 's1', 'observe-balloon')]
    expect(questProgress('observe', [], events, NOW)).toBe(1)
  })
})

describe('weekQuests and questBonus', () => {
  it('marks accepted quests and gives a bonus only for finished accepted ones', () => {
    const offer = offeredQuests(NOW)
    const target = offer[0]
    // Make enough matching events for whatever the first offered quest is.
    const events: LabEvent[] = []
    for (let i = 0; i < 10; i++) {
      events.push(ev('prediction_made', { predictionId: `p${i}` }))
      events.push(ev('self_correction', {}, NOW, `s${i}`, `st${i}`))
      events.push(ev('safety_ack', { noteId: `n${i}` }))
      events.push(ev('observation_recorded', { region: `r${i}` }))
      events.push(ev('reflection_answered', { reflectionId: `q${i}` }))
      events.push(ev('challenge_fixed', { lessonId: 'l', challengeId: `c${i}` }))
      events.push(ev('minigame_played', { game: `g${i}` }))
      events.push(ev('check_attempt', { result: 'correct', attempt: 1 }, NOW, 's1', `k${i}`))
    }
    const sessions = [done('a', 'x', NOW)]
    const states = weekQuests(sessions, events, [target.id], NOW)
    expect(states[0]).toMatchObject({ id: target.id, accepted: true, done: true })
    expect(questBonus(sessions, events, { [weekKey(NOW)]: [target.id] }, NOW)).toBe(QUEST_BONUS)
    expect(questBonus(sessions, [], { [weekKey(NOW)]: [target.id] }, NOW)).toBe(
      target.id === 'new-lesson' ? QUEST_BONUS : 0,
    )
  })
  it('pays a quest finished on Monday morning that same morning (B-153)', () => {
    const monday9 = new Date(2026, 10, 30, 9).getTime() // Mon 30 Nov 2026, 09:00
    const target =
      offeredQuests(monday9).find((q) => q.id === 'predict') ?? offeredQuests(monday9)[0]
    const events: LabEvent[] = []
    for (let i = 0; i < 10; i++) {
      events.push(ev('prediction_made', { predictionId: `p${i}` }, monday9 - 1000))
      events.push(ev('self_correction', {}, monday9 - 1000, `s${i}`, `st${i}`))
      events.push(ev('safety_ack', { noteId: `n${i}` }, monday9 - 1000))
      events.push(ev('observation_recorded', { region: `r${i}` }, monday9 - 1000))
      events.push(ev('reflection_answered', { reflectionId: `q${i}` }, monday9 - 1000))
      events.push(ev('challenge_fixed', { lessonId: 'l', challengeId: `c${i}` }, monday9 - 1000))
      events.push(ev('minigame_played', { game: `g${i}` }, monday9 - 1000))
      events.push(
        ev('check_attempt', { result: 'correct', attempt: 1 }, monday9 - 1000, 's1', `k${i}`),
      )
    }
    const sessions = [done('a', 'x', monday9 - 1000)]
    const shown = weekQuests(sessions, events, [target.id], monday9)[0]
    const bonus = questBonus(sessions, events, { [weekKey(monday9)]: [target.id] }, monday9)
    expect(bonus).toBe(shown.done ? QUEST_BONUS : 0)
    expect(shown.done).toBe(true)
  })

  it('has a pool of distinct quests', () => {
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length)
  })
})
