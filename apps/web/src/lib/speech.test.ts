import { pickVoice } from './speech'

const v = (lang: string) => ({ lang }) as SpeechSynthesisVoice

describe('pickVoice', () => {
  const voices = [v('en-US'), v('fil-PH'), v('es-ES')]
  it('prefers the matching language', () => {
    expect(pickVoice(voices, 'fil')?.lang).toBe('fil-PH')
    expect(pickVoice(voices, 'en')?.lang).toBe('en-US')
  })
  it('falls back to Tagalog tags for Filipino', () => {
    expect(pickVoice([v('tl-PH')], 'fil')?.lang).toBe('tl-PH')
  })
  it('matches underscore tags reported by some Android builds', () => {
    expect(pickVoice([v('fil_PH')], 'fil')?.lang).toBe('fil_PH')
  })
  it('returns undefined when nothing matches', () => {
    expect(pickVoice([v('ja-JP')], 'fil')).toBeUndefined()
  })
})
