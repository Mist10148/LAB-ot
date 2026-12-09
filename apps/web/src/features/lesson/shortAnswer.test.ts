import { shortAnswerIssue } from './shortAnswer'

const kw = ['soluble', 'dissolve']

describe('shortAnswerIssue (P8-235)', () => {
  it('a bare yes or a word or two is too short', () => {
    expect(shortAnswerIssue('yes')).toBe('short')
    expect(shortAnswerIssue('  ok  ')).toBe('short')
    expect(shortAnswerIssue('sand stays')).toBe('short')
    expect(shortAnswerIssue('')).toBe('short')
  })

  it('a real sentence passes when no words are expected', () => {
    expect(shortAnswerIssue('The sand was too big to fit through the cloth.')).toBeNull()
  })

  it('a real sentence without the expected words only earns a nudge', () => {
    expect(shortAnswerIssue('The sand was too big to fit through the cloth.', kw)).toBe('keyword')
  })

  it('an expected word in any case counts, also inside a longer word', () => {
    expect(shortAnswerIssue('The salt is Soluble but the sand is not.', kw)).toBeNull()
    expect(shortAnswerIssue('The salt will dissolved in the water.', kw)).toBeNull()
  })
})
