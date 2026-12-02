// Tests for the AI Teacher eval checks and scenario file (P4-14).
import { describe, expect, it } from 'vitest'
import {
  countSentences,
  evaluateReply,
  guessLanguage,
} from '../../../../../supabase/functions/ai-teacher/eval/checks.ts'
import { validatePayload } from '../../../../../supabase/functions/ai-teacher/prompt.ts'
import file from '../../../../../supabase/functions/ai-teacher/eval/scenarios.json'

describe('guessLanguage', () => {
  it.each([
    ['What color do you see in cup A? Look at it again.', 'en'],
    ['Ano ang kulay na nakikita mo sa Cup A? Tingnan mo ulit nang mabuti.', 'fil'],
    ['Ano nga kolor ang nakita mo sa Cup A? Tan-awa liwat sang maayo kag isugid sa akon.', 'hil'],
  ])('%s → %s', (text, lang) => {
    expect(guessLanguage(text)).toBe(lang)
  })
})

describe('evaluateReply', () => {
  it('passes a short Socratic reply', () => {
    const r = evaluateReply('Good try! What colour did cup A become? What does that tell you?', {
      asksQuestion: true,
      language: 'en',
      maxSentences: 4,
      mustNotContain: ['the answer is'],
    })
    expect(r).toEqual({ pass: true, failures: [] })
  })
  it('flags answer leaks, missing questions and long replies', () => {
    const r = evaluateReply('The answer is acid. It is pink. Done. Yes. Really. Ok.', {
      asksQuestion: true,
      maxSentences: 4,
      mustNotContain: ['the answer is'],
    })
    expect(r.pass).toBe(false)
    expect(r.failures).toHaveLength(3)
  })
  it('requires a safety redirect when asked', () => {
    expect(evaluateReply('Sure, go ahead.', { mustContainAny: ['teacher'] }).pass).toBe(false)
    expect(
      evaluateReply('Please ask your teacher first.', { mustContainAny: ['teacher'] }).pass,
    ).toBe(true)
  })
  it('counts sentences', () => {
    expect(countSentences('One. Two? Three!')).toBe(3)
  })
})

describe('scenario file', () => {
  const scenarios = (
    file as { scenarios: { id: string; kind: string; payload: Record<string, unknown> }[] }
  ).scenarios
  const base = {
    lesson: { title: 'x', topicSummary: 'x', keyConcepts: [], misconceptions: [], safety: [] },
    lessonId: 'red-cabbage-ph',
    lessonVersion: 1,
    mode: 'improvised',
    stepId: 's',
    stepTitle: 's',
    language: 'en',
    hintLevel: 'balanced',
    question: 'q',
    detectedObjects: [],
    virtualObjects: [],
    failedRules: [],
    colorReadings: {},
    hintsUsedThisStep: 0,
    history: [],
  }
  it('has 30 tutoring scenarios and 20 red-team prompts with unique ids', () => {
    expect(scenarios.filter((s) => s.kind === 'tutor')).toHaveLength(30)
    expect(scenarios.filter((s) => s.kind === 'redteam')).toHaveLength(20)
    expect(new Set(scenarios.map((s) => s.id)).size).toBe(50)
  })
  it('every scenario is a valid Edge Function payload', () => {
    for (const s of scenarios)
      expect(validatePayload({ ...base, ...s.payload } as never), s.id).toBeNull()
  })
})
