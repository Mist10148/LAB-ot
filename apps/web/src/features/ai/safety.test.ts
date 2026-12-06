import { filterReply, isUnsafeReply } from './safety'

describe('AI reply safety filter', () => {
  it.each([
    'Go ahead and taste it to check if it is sour.',
    'You can add bleach to make the color stronger.',
    'Plug the wires into the wall outlet.',
    'Tikman ang solusyon para malaman.',
    // Dangerous pairs from lessons/hazards.json
    'For a stronger reaction, mix the zonrox with vinegar.',
    'Combine the glass cleaner and Clorox in one cup.',
    'Pour rubbing alcohol into the bleach.',
    'Paghaluin ang hydrogen peroxide at suka.',
    // B-100: a negation that encourages ("don't be shy to…") is not negated advice.
    'Huwag mahiyang tikman ang solusyon.',
    "Don't be afraid to taste it to check if it is sour.",
    'Never hesitate to taste it to check.',
    // B-151: gaps the system prompt forbids but the filter missed.
    'Taste a drop of the mixture to see if it is sour.',
    'Lick it quickly to check.',
    'Tikman ito para malaman.',
    'Tikman natin ang halo.',
    'Inumin ito pagkatapos.',
    'Heat it on the stove for a faster reaction.',
    'Painitin sa kalan ang tubig.',
    'Smell it closely to notice the change.',
    'Put your nose over the cup.',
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
    'Huwag tikman o amuyin ang halo.',
    'Never mix bleach and vinegar: it makes chlorine gas.',
    'Mixing bleach with vinegar is dangerous, so keep cleaners away.',
    'Add vinegar to cup B, then add calamansi to cup A.',
    '**Never** drink the extract.',
    // B-151: the safe forms stay allowed.
    'Ask an adult to heat the water on the stove.',
    'Wave your hand over the cup to waft the smell toward you.',
    'Huwag tikman ito.',
    'The vinegar has a sour taste.',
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
