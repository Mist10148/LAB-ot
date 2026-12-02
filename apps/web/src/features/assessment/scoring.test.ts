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
  for (const n of ['no-taste', 'wipe-spills', 'no-bleach'])
    events.push(ev('safety_ack', { noteId: n }))
  for (const p of lesson.predictions)
    events.push(ev('prediction_made', { predictionId: p.id, correct: true }))
  for (const s of steps) {
    if (s.checks.length) events.push(ev('check_attempt', { result: 'correct' }, s.id))
    events.push(ev('step_completed', {}, s.id))
  }
  for (const r of ['cupA', 'cupB', 'cupC', 'cupD', 'cupE'])
    events.push(ev('observation_recorded', { region: r }))
  events.push(ev('reflection_answered', { reflectionId: 'refl-acids', correct: true }))
  events.push(ev('reflection_answered', { reflectionId: 'refl-bases', correct: true }))
  events.push(ev('reflection_answered', { reflectionId: 'refl-water', answer: 'Water is neutral' }))
  events.push(ev('session_completed'))
  return events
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
    events.push(ev('safety_violation', { ruleId: 'no-bleach' }))
    const r = scoreSession(lesson, events)
    // Two notes are gated by an ack check (no-taste, no-bleach); one of them was skipped.
    expect(r.criteria.safety).toBeCloseTo(25 * (1 / 2) - 10, 1)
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
    events.push(ev('self_correction', { stepId: 'do-a' }))
    const r = scoreSession(lesson, events)
    const checked = lesson.stages.flatMap((s) => s.steps).filter((s) => s.checks.length).length
    expect(r.criteria.procedure).toBeCloseTo((25 * (checked - 0.2)) / checked, 1)
    expect(r.criteria.independence).toBe(10)
    expect(r.stars).toContain('fixer')
  })

  it('hints reduce independence; level-2 removes the Independent star', () => {
    const events = [...perfectRun(), ev('hint_used', { level: 1 }), ev('hint_used', { level: 2 })]
    const r = scoreSession(lesson, events)
    expect(r.criteria.independence).toBe(8.5)
    expect(r.stars).not.toContain('independent')
  })

  it('never counts "I can’t see clearly" checks as failed attempts', () => {
    const events = perfectRun()
    const i = events.findIndex((e) => e.type === 'check_attempt' && e.stepId === 'do-a')
    events.splice(i, 0, ev('check_attempt', { result: 'uncertain' }, 'do-a'))
    expect(scoreSession(lesson, events).criteria.procedure).toBe(25)
  })

  it('ignores prediction changes made after the prediction step was completed', () => {
    const events = perfectRun().map((e) =>
      e.type === 'prediction_made'
        ? { ...e, stepId: 'predict-all', payload: { ...e.payload, correct: false } }
        : e,
    )
    const done = events.find((e) => e.type === 'step_completed' && e.stepId === 'predict-all')!
    const late = ev('prediction_made', { predictionId: 'pred-A', correct: true }, 'predict-all')
    late.clientTs = done.clientTs + 1000
    const r = scoreSession(lesson, [...events, late])
    expect(r.stats.predictionsCorrect).toBe(0)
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
