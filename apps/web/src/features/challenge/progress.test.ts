import { describe, expect, it } from 'vitest'
import type { LabEvent } from '@/features/assessment/events'
import type { ScoreResult } from '@/features/assessment/scoring'
import type { SessionRecord } from '@/lib/db'
import { computeProgress, diffProgress, levelFor, tierFor } from './progress'

const NOW = new Date(2026, 11, 3, 10).getTime() // Thu 3 Dec 2026
let n = 0
function ev(
  sessionId: string,
  type: LabEvent['type'],
  payload: Record<string, unknown> = {},
  ts = NOW,
): LabEvent {
  return { id: `e${n++}`, sessionId, type, payload, clientTs: ts }
}
function session(
  id: string,
  stars: ScoreResult['stars'],
  extra: Partial<SessionRecord> = {},
): SessionRecord {
  return {
    id,
    lessonId: 'red-cabbage-ph',
    mode: 'virtual',
    groupName: 'Grupo 1',
    classCode: null,
    status: 'completed',
    currentStepId: null,
    flag: null,
    startedAt: NOW,
    updatedAt: NOW,
    completedAt: NOW,
    state: null,
    score: { stars } as unknown as ScoreResult,
    ...extra,
  }
}

describe('tiers and levels', () => {
  it('maps counts to tiers', () => {
    expect(tierFor(0)).toBeNull()
    expect(tierFor(1)).toBe('bronze')
    expect(tierFor(3)).toBe('silver')
    expect(tierFor(9)).toBe('gold')
  })
  it('levels rise with points and report progress to the next', () => {
    expect(levelFor(0)).toMatchObject({ id: 'spark', next: 100, pct: 0 })
    expect(levelFor(150)).toMatchObject({ id: 'glow', next: 300, pct: 25 })
    expect(levelFor(5000)).toMatchObject({ id: 'daylight', next: null, pct: 100 })
  })
})

describe('computeProgress', () => {
  it('awards points for process events only and never subtracts', () => {
    const s = session('s1', [])
    const p = computeProgress(
      [s],
      [
        ev('s1', 'prediction_made', { predictionId: 'p1' }),
        ev('s1', 'safety_violation'),
        ev('s1', 'hint_used'),
        ev('s1', 'safety_ack', { noteId: 'n1' }),
      ],
      { now: NOW },
    )
    expect(p.points).toBe(15)
  })

  it('ignores demo sessions and their events', () => {
    const p = computeProgress(
      [session('d', ['safety'], { demo: true })],
      [ev('d', 'prediction_made')],
      { now: NOW },
    )
    expect(p.points).toBe(0)
    expect(p.skills.safety.count).toBe(0)
  })

  it('turns lesson stars into skill counts and tiers', () => {
    const p = computeProgress(
      [
        session('a', ['safety', 'scientist']),
        session('b', ['safety'], { lessonId: 'baking-soda-balloon' }),
        session('c', ['safety'], { lessonId: 'solubility-rate' }),
      ],
      [],
      { now: NOW },
    )
    expect(p.skills.safety).toEqual({ count: 3, tier: 'silver', next: 5 })
    expect(p.skills.predictor).toEqual({ count: 1, tier: 'bronze', next: 3 })
    expect(p.skills.observer.tier).toBeNull()
  })

  it('counts unfinished sessions for points but not for badges', () => {
    const p = computeProgress(
      [session('a', ['safety'], { status: 'in_progress' })],
      [ev('a', 'safety_ack')],
      { now: NOW },
    )
    expect(p.points).toBe(5)
    expect(p.skills.safety.count).toBe(0)
  })

  it('counts each fixed bug once toward the Fixer badge', () => {
    const fix = { lessonId: 'red-cabbage-ph', challengeId: 'bug-1' }
    const p = computeProgress(
      [],
      [
        ev('challenge:red-cabbage-ph:bug-1', 'challenge_fixed', fix),
        ev('challenge:x', 'challenge_fixed', fix),
      ],
      {
        now: NOW,
      },
    )
    expect(p.skills.fixer.count).toBe(1)
    // B-27: replaying a solved bug hunt gives no new points.
    expect(p.points).toBe(20)
  })

  it('B-25: repeating the same action earns points once', () => {
    const p = computeProgress(
      [session('a', [], { status: 'in_progress' })],
      [
        ev('a', 'prediction_made', { predictionId: 'p1' }),
        ev('a', 'prediction_made', { predictionId: 'p1' }),
        ev('a', 'observation_recorded', { region: 'cupA', label: 'pink' }),
        ev('a', 'observation_recorded', { region: 'cupA', label: 'pink' }),
        ev('a', 'session_completed'),
        ev('a', 'session_completed'),
      ],
      { now: NOW },
    )
    expect(p.points).toBe(10 + 5 + 25)
  })

  it('B-26: medals count different lessons, not repeats of one lesson', () => {
    const p = computeProgress(
      [session('a', ['safety']), session('b', ['safety']), session('c', ['safety'])],
      [],
      { now: NOW },
    )
    expect(p.skills.safety.count).toBe(1)
  })

  it('B-28: progress is per group on a shared phone', () => {
    const mine = session('a', ['safety'])
    const theirs = session('b', ['safety'], { groupName: 'Grupo 2', lessonId: 'other' })
    const events = [
      ev('a', 'safety_ack', { noteId: 'n' }),
      ev('b', 'safety_ack', { noteId: 'n' }),
      ev('challenge:x:y', 'challenge_fixed', { lessonId: 'x', challengeId: 'y', group: 'Grupo 2' }),
      ev('game:safe-or-not', 'minigame_played', { game: 'safe-or-not', group: 'grupo 1' }),
    ]
    const p = computeProgress([mine, theirs], events, { now: NOW, group: { name: 'Grupo 1' } })
    expect(p.points).toBe(5 + 10)
    expect(p.skills.safety.count).toBe(1)
    expect(p.fixedChallenges.size).toBe(0)
  })

  it('counts science days this week without any streak penalty', () => {
    const day = 24 * 3600 * 1000
    const p = computeProgress(
      [session('a', [])],
      [
        ev('a', 'step_completed', {}, NOW),
        ev('a', 'step_completed', {}, NOW - day),
        ev('a', 'step_completed', {}, NOW - 10 * day),
      ],
      { now: NOW },
    )
    expect(p.days).toEqual({ thisWeek: 2, total: 3 })
  })

  it('collects distinct observed colours', () => {
    const p = computeProgress(
      [session('a', [])],
      [
        ev('a', 'observation_recorded', { label: 'pink' }),
        ev('a', 'observation_recorded', { label: 'green' }),
        ev('a', 'observation_recorded', { label: 'pink' }),
      ],
      { now: NOW },
    )
    expect(p.colors).toEqual(['pink', 'green'])
  })

  it('needs every reflection answered for the Explainer badge', () => {
    const lesson = { reflections: [{ id: 'r1' }, { id: 'r2' }] } as never
    const sessions = [session('a', []), session('b', [])]
    const events = [
      ev('a', 'reflection_answered', { reflectionId: 'r1' }),
      ev('a', 'reflection_answered', { reflectionId: 'r2' }),
      ev('b', 'reflection_answered', { reflectionId: 'r1' }),
    ]
    const p = computeProgress(sessions, events, { now: NOW, getLesson: () => lesson })
    expect(p.skills.explainer.count).toBe(1)
  })
})

describe('diffProgress', () => {
  it('reports new tiers, colours, points and level-ups from one lesson', () => {
    const sessions = [
      session('a', ['safety']),
      session('b', ['safety', 'sharp_eye'], { lessonId: 'baking-soda-balloon' }),
    ]
    const events = [
      ev('b', 'session_completed'),
      ev('b', 'observation_recorded', { region: 'cupA', label: 'pink' }),
    ]
    for (let i = 0; i < 8; i++) events.push(ev('b', 'prediction_made', { predictionId: `p${i}` }))
    const before = computeProgress(sessions, events, { now: NOW, excludeSessionId: 'b' })
    const after = computeProgress(sessions, events, { now: NOW })
    const gain = diffProgress(before, after)
    expect(gain.points).toBe(110)
    expect(gain.tiers).toEqual([{ skill: 'observer', tier: 'bronze' }])
    expect(gain.colors).toEqual(['pink'])
    expect(gain.levelUp).toBe('glow')
  })
})

describe('sandbox points and the Curious scientist medal (P8-75)', () => {
  const sandbox = session('sb1', [], { lessonId: 'sandbox', status: 'in_progress', score: null })
  const explored = (id: string, s = 'sb1') => ev(s, 'sandbox_explored', { materialId: id })
  const found = (id: string, s = 'sb1') => ev(s, 'sandbox_found', { experimentId: id })

  it('gives points for each material and experiment once ever, with no right or wrong', () => {
    const p = computeProgress(
      [sandbox, session('sb2', [], { lessonId: 'sandbox', status: 'in_progress', score: null })],
      [
        explored('vinegar'),
        explored('vinegar'),
        explored('vinegar', 'sb2'),
        found('red-cabbage-ph'),
        found('red-cabbage-ph', 'sb2'),
      ],
    )
    expect(p.points).toBe(2 + 15)
  })

  it('counts different experiments found for the medal: bronze 1, silver 3, gold 5', () => {
    const ids = ['red-cabbage-ph', 'baking-soda-balloon', 'starch-iodine-test', 'a', 'b']
    const tierAfter = (k: number) =>
      computeProgress(
        [sandbox],
        ids.slice(0, k).map((id) => found(id)),
      ).skills.curious.tier
    expect(tierAfter(0)).toBeNull()
    expect(tierAfter(1)).toBe('bronze')
    expect(tierAfter(3)).toBe('silver')
    expect(tierAfter(5)).toBe('gold')
  })

  it('never counts a sandbox as a finished lesson', () => {
    const p = computeProgress([sandbox], [found('red-cabbage-ph')])
    expect(p.completedLessons.size).toBe(0)
  })
})
