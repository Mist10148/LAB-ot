import { getLesson } from '@/content'
import { detectSelfCorrection, makeEvent, type EventType, type LabEvent } from './events'
import { attemptValue, levelFor, scoreSession } from './scoring'

const lesson = getLesson('red-cabbage-ph')!
const ev = (type: EventType, payload: Record<string, unknown> = {}, stepId?: string): LabEvent =>
  makeEvent('s1', type, payload, stepId)

/** A perfect run through the red cabbage lesson. */
function perfectRun(): LabEvent[] {
  const steps = lesson.stages.flatMap((s) => s.steps)
  const events: LabEvent[] = [ev('session_started')]
  for (const n of Object.keys(lesson.safety.notes)) events.push(ev('safety_ack', { noteId: n }))
  for (const p of lesson.predictions)
    events.push(ev('prediction_made', { predictionId: p.id, choice: p.answer, correct: true }))
  for (const s of steps) {
    if (s.checks.length) events.push(ev('check_attempt', { result: 'correct' }, s.id))
    events.push(ev('step_completed', {}, s.id))
  }
  for (const r of ['cupA', 'cupB', 'cupC', 'cupD', 'cupE'])
    events.push(ev('observation_recorded', { region: r }))
  events.push(ev('reflection_answered', { reflectionId: 'refl-acids', answer: ['A', 'B'] }))
  events.push(ev('reflection_answered', { reflectionId: 'refl-bases', answer: ['E', 'D'] }))
  events.push(ev('reflection_answered', { reflectionId: 'refl-water', answer: 'Water is neutral' }))
  events.push(ev('session_completed'))
  return timed(events)
}

/** Insert events just before `session_completed` (events after it never count). */
function beforeEnd(events: LabEvent[], ...extra: LabEvent[]): LabEvent[] {
  const i = events.findIndex((e) => e.type === 'session_completed')
  return timed([...events.slice(0, i), ...extra, ...events.slice(i)])
}

/** Give events increasing timestamps, as a real run has. */
function timed(events: LabEvent[]): LabEvent[] {
  return events.map((e, i) => ({ ...e, clientTs: 1_000_000 + i * 1000 }))
}

/** A seeded Fisher-Yates shuffle (IndexedDB returns rows in UUID order). */
function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const a = [...xs]
  let x = seed
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648
    const j = x % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

describe('scoreSession', () => {
  it('gives full marks and all stars except Fixer for a perfect run', () => {
    const r = scoreSession(lesson, perfectRun())
    expect(r.total).toBe(100)
    expect(r.level).toBe('outstanding')
    expect(r.stars).toEqual(['safety', 'scientist', 'sharp_eye', 'independent'])
  })

  it('penalizes safety violations and missing acknowledgements', () => {
    const events = perfectRun().filter(
      (e) => !(e.type === 'safety_ack' && e.payload.noteId === 'no-bleach'),
    )
    const r = scoreSession(
      lesson,
      beforeEnd(events, ev('safety_violation', { ruleId: 'no-bleach' })),
    )
    // Three notes are gated by an ack check (no-taste, no-bleach, eyes); one was skipped.
    expect(r.criteria.safety).toBeCloseTo(25 * (2 / 3) - 10, 1)
    expect(r.stars).not.toContain('safety')
  })

  it('B-07: an information-only safety note (no ack check) never costs points', () => {
    const events = perfectRun().filter(
      (e) => !(e.type === 'safety_ack' && e.payload.noteId === 'wipe-spills'),
    )
    const r = scoreSession(lesson, events)
    expect(r.criteria.safety).toBe(25)
    expect(r.stars).toContain('safety')
  })

  it('reduces procedure for retries and rewards self-correction', () => {
    const events = perfectRun()
    const i = events.findIndex((e) => e.type === 'check_attempt' && e.stepId === 'do-a')
    events.splice(i, 0, ev('check_attempt', { result: 'not_yet' }, 'do-a'))
    const r = scoreSession(
      lesson,
      timed(beforeEnd(events, ev('self_correction', { stepId: 'do-a' }))),
    )
    const checked = lesson.stages.flatMap((s) => s.steps).filter((s) => s.checks.length).length
    expect(r.criteria.procedure).toBeCloseTo((25 * (checked - 0.2)) / checked, 1)
    expect(r.criteria.independence).toBe(10)
    expect(r.stars).toContain('fixer')
  })

  it('hints reduce independence; level-2 removes the Independent star', () => {
    const events = beforeEnd(
      perfectRun(),
      ev('hint_used', { level: 1 }),
      ev('hint_used', { level: 2 }),
    )
    const r = scoreSession(lesson, events)
    expect(r.criteria.independence).toBe(8.5)
    expect(r.stars).not.toContain('independent')
  })

  it('never counts "I can’t see clearly" checks as failed attempts', () => {
    const events = perfectRun()
    const i = events.findIndex((e) => e.type === 'check_attempt' && e.stepId === 'do-a')
    events.splice(i, 0, ev('check_attempt', { result: 'uncertain' }, 'do-a'))
    expect(scoreSession(lesson, timed(events)).criteria.procedure).toBe(25)
  })

  it('ignores prediction changes made after the prediction step was completed', () => {
    const events = perfectRun().map((e) =>
      e.type === 'prediction_made'
        ? {
            ...e,
            stepId: 'predict-all',
            payload: { ...e.payload, choice: 'none', correct: false },
          }
        : e,
    )
    const done = events.find((e) => e.type === 'step_completed' && e.stepId === 'predict-all')!
    const late = ev(
      'prediction_made',
      { predictionId: 'pred-A', choice: 'red_pink', correct: true },
      'predict-all',
    )
    late.clientTs = done.clientTs + 1000
    const r = scoreSession(lesson, [...events, late])
    expect(r.stats.predictionsCorrect).toBe(0)
  })

  it('gives the same score whatever order the events are read in', () => {
    const base = timed(perfectRun())
    const i = base.findIndex((e) => e.type === 'check_attempt' && e.stepId === 'do-a')
    const retry = {
      ...base[i],
      id: 'retry',
      payload: { result: 'not_yet' },
      clientTs: base[i].clientTs - 1,
    }
    const events = [...base.slice(0, i), retry, ...base.slice(i)]
    const expected = scoreSession(lesson, events)
    expect(expected.criteria.procedure).toBeLessThan(25)
    for (const seed of [1, 7, 42, 99])
      expect(scoreSession(lesson, shuffled(events, seed))).toEqual(expected)
  })

  it('recomputes correctness from the answer key, not from the device', () => {
    const forged = perfectRun().map((e) =>
      e.type === 'prediction_made'
        ? { ...e, payload: { ...e.payload, choice: 'purple', correct: true } }
        : e.type === 'reflection_answered' && e.payload.reflectionId === 'refl-acids'
          ? { ...e, payload: { ...e.payload, answer: ['C'], correct: true } }
          : e,
    )
    const r = scoreSession(lesson, forged)
    // Only pred-C's answer really is purple.
    expect(r.stats.predictionsCorrect).toBe(1)
    expect(r.criteria.explanation).toBeCloseTo((10 * 2) / 3, 1)
  })

  it('accepts alternative answers listed in the prediction', () => {
    const custom = {
      ...lesson,
      predictions: lesson.predictions.map((p) =>
        p.id === 'pred-E' ? { ...p, accept: ['blue'] } : p,
      ),
    }
    const events = perfectRun().map((e) =>
      e.type === 'prediction_made' && e.payload.predictionId === 'pred-E'
        ? { ...e, payload: { ...e.payload, choice: 'blue' } }
        : e,
    )
    expect(scoreSession(custom, events).stats.predictionsCorrect).toBe(lesson.predictions.length)
  })

  it('credits a colour prediction that matches what the group observed (same family)', () => {
    const events = perfectRun().map((e) =>
      e.type === 'prediction_made' && e.payload.predictionId === 'pred-D'
        ? { ...e, payload: { ...e.payload, choice: 'green' } }
        : e.type === 'observation_recorded' && e.payload.region === 'cupD'
          ? { ...e, payload: { ...e.payload, label: 'blue_green' } }
          : e,
    )
    expect(scoreSession(lesson, events).stats.predictionsCorrect).toBe(lesson.predictions.length)
    const unseen = events.filter(
      (e) => !(e.type === 'observation_recorded' && e.payload.region === 'cupD'),
    )
    expect(scoreSession(lesson, unseen).stats.predictionsCorrect).toBe(
      lesson.predictions.length - 1,
    )
  })

  it('counts a self-correction once per step, and only when the attempts show it', () => {
    const fake = Array.from({ length: 8 }, () => ev('self_correction', { stepId: 'do-a' }, 'do-a'))
    const forged = scoreSession(lesson, beforeEnd(perfectRun(), ...fake))
    expect(forged.stats.selfCorrections).toBe(0)
    expect(forged.stars).not.toContain('fixer')

    const events = timed(perfectRun())
    const i = events.findIndex((e) => e.type === 'check_attempt' && e.stepId === 'do-a')
    const fail = {
      ...events[i],
      id: 'f',
      payload: { result: 'not_yet' },
      clientTs: events[i].clientTs - 2,
    }
    const claims = fake.map((e, k) => ({ ...e, id: 'c' + k, clientTs: events[i].clientTs + 1 }))
    const real = scoreSession(lesson, [...events.slice(0, i), fail, ...events.slice(i), ...claims])
    expect(real.stats.selfCorrections).toBe(1)
    expect(real.criteria.independence).toBe(10)
  })

  it('ignores events logged after the session was completed', () => {
    const events = timed(perfectRun())
    const end = events.at(-1)!
    const late = {
      ...ev('safety_violation', { ruleId: 'no-bleach' }),
      clientTs: end.clientTs + 5000,
    }
    expect(scoreSession(lesson, [...events, late]).criteria.safety).toBe(25)
  })

  it('scores zero procedure for steps never completed', () => {
    const r = scoreSession(lesson, [ev('session_started')])
    expect(r.criteria.procedure).toBe(0)
    expect(r.level).toBe('did_not_meet')
  })
})

describe('helpers', () => {
  it('attemptValue', () => {
    expect([1, 2, 3, 4, null].map((n) => attemptValue(n))).toEqual([1, 0.8, 0.6, 0.5, 0])
  })
  it('levelFor uses DepEd-style descriptors', () => {
    expect(levelFor(92)).toBe('outstanding')
    expect(levelFor(86)).toBe('very_satisfactory')
    expect(levelFor(74)).toBe('did_not_meet')
  })
  it('detectSelfCorrection requires no hint between fail and success', () => {
    const fail = ev('check_attempt', { result: 'not_yet' })
    const ok = ev('check_attempt', { result: 'correct' })
    expect(detectSelfCorrection([fail, ok])).toBe(true)
    expect(detectSelfCorrection([fail, ev('hint_used', { level: 1 }), ok])).toBe(false)
    expect(detectSelfCorrection([ok])).toBe(false)
  })
})
