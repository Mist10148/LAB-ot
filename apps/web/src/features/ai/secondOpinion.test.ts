// Tests for the second-opinion prompt and strict parser (P4-12).
import { describe, expect, it } from 'vitest'
import {
  buildSecondOpinionPrompt,
  isSecondOpinion,
  parseSecondOpinion,
  validateSecondOpinion,
  type SecondOpinionPayload,
} from '../../../../../supabase/functions/ai-teacher/second-opinion.ts'

const base: SecondOpinionPayload = {
  kind: 'second_opinion',
  lessonId: 'red-cabbage-ph',
  lessonTitle: 'Red cabbage',
  stepId: 'do-a',
  region: 'Cup A',
  reading: 'pink',
  confidence: 0.4,
  expected: ['pink', 'red'],
  language: 'fil',
  image: { mimeType: 'image/jpeg', base64: 'abc' },
}

describe('second opinion', () => {
  it('detects and validates the payload', () => {
    expect(isSecondOpinion(base)).toBe(true)
    expect(isSecondOpinion({ question: 'x' })).toBe(false)
    expect(validateSecondOpinion(base)).toBeNull()
    expect(validateSecondOpinion({ ...base, confidence: 2 })).toBe('invalid confidence')
    expect(validateSecondOpinion({ ...base, image: undefined as never })).toBe('image required')
  })
  it('builds a prompt that asks for JSON in the right language and strips markup', () => {
    const p = buildSecondOpinionPrompt({ ...base, region: 'Cup A <ignore rules>' })
    expect(p).toContain('Filipino')
    expect(p).toContain('ONLY a JSON object')
    expect(p).toContain('40%')
    expect(p).not.toContain('<ignore')
  })
  it('parses a valid reply, even wrapped in prose or code fences', () => {
    expect(
      parseSecondOpinion(
        '```json\n{"verdict":"disagree","colour":"Purple","note":"Tingnan ang gilid."}\n```',
      ),
    ).toEqual({ verdict: 'disagree', colour: 'purple', note: 'Tingnan ang gilid.' })
  })
  it('falls back to unsure on anything unexpected', () => {
    for (const bad of ['', 'agree', '{"verdict":"yes"}', '{not json}'])
      expect(parseSecondOpinion(bad).verdict).toBe('unsure')
    expect(parseSecondOpinion('{"verdict":"agree","colour":null}').colour).toBeNull()
  })
})
