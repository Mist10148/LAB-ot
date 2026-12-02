import { filterReply, isUnsafeReply } from './safety'

describe('AI reply safety filter', () => {
  it.each([
    'Go ahead and taste it to check if it is sour.',
    'You can add bleach to make the color stronger.',
    'Plug the wires into the wall outlet.',
    'Tikman ang solusyon para malaman.',
  ])('blocks unsafe advice: %s', (text) => {
    expect(isUnsafeReply(text)).toBe(true)
  })

  it.each([
    'Never taste any solution in the lab.',
    "Don't mix bleach with anything.",
    'What color do you think cup A will turn?',
    'Huwag tikman ang solusyon.',
    // B-18: curly apostrophes and hyphenated negations are still negations.
    'Don’t taste it, even if it smells nice.',
    'Indi pag-tilawi ang duga.',
    '**Never** drink the extract.',
  ])('allows safe text: %s', (text) => {
    expect(isUnsafeReply(text)).toBe(false)
  })

  it('swaps in a localized safe message', () => {
    expect(filterReply('Taste it now.', 'fil')).toEqual({
      text: expect.stringContaining('guro'),
      blocked: true,
    })
  })
})
