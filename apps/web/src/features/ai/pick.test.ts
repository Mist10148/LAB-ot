// Tests for the Finder's grounded AI pick (supabase/functions/ai-teacher/pick.ts).
import {
  buildPickPrompt,
  parsePicks,
  validatePick,
  type PickPayload,
} from '../../../../../supabase/functions/ai-teacher/pick.ts'

const payload = (over: Partial<PickPayload> = {}): PickPayload => ({
  kind: 'pick',
  language: 'fil',
  grade: 7,
  inventory: ['Clear cup', 'Vinegar'],
  candidates: [
    {
      id: 'red-cabbage-ph',
      title: 'Red cabbage',
      tier: 'ready',
      missing: [],
      minutes: 45,
      grades: [7, 10],
    },
    {
      id: 'solubility-rate',
      title: 'Solubility',
      tier: 'almost',
      missing: ['Sugar'],
      minutes: 30,
      grades: [7],
    },
  ],
  ...over,
})

describe('validatePick', () => {
  it('accepts a normal payload and rejects bad ones', () => {
    expect(validatePick(payload())).toBeNull()
    expect(validatePick(payload({ candidates: [] }))).toBe('invalid candidates')
    expect(
      validatePick(payload({ candidates: [{ ...payload().candidates[0], id: 'Bad Id!' }] })),
    ).toBe('invalid id')
    expect(validatePick(payload({ grade: 40 }))).toBe('invalid grade')
  })
})

describe('buildPickPrompt', () => {
  it('lists only the candidates and asks for JSON in the right language', () => {
    const p = buildPickPrompt(payload())
    expect(p).toContain('id=red-cabbage-ph')
    expect(p).toContain('Only use ids from the list')
    expect(p).toContain('Filipino')
  })
})

describe('parsePicks (grounding)', () => {
  const ids = ['red-cabbage-ph', 'solubility-rate']
  it('keeps known ids in order, without duplicates, with cleaned reasons', () => {
    const text =
      'Sure! {"picks":[{"id":"solubility-rate","reason":"Mabilis at <b>madali</b>."},{"id":"made-up","reason":"x"},{"id":"solubility-rate","reason":"again"},{"id":"red-cabbage-ph","reason":"Makulay!"}]}'
    expect(parsePicks(text, ids)).toEqual([
      { id: 'solubility-rate', reason: 'Mabilis at bmadali/b.' },
      { id: 'red-cabbage-ph', reason: 'Makulay!' },
    ])
  })
  it('returns nothing for a reply that is not JSON', () => {
    expect(parsePicks('I think red cabbage is best.', ids)).toEqual([])
  })
})
