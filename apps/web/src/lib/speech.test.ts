import { pickVoice } from './speech'

const v = (lang: string) => ({ lang }) as SpeechSynthesisVoice

describe('pickVoice', () => {
  const voices = [v('en-US'), v('fil-PH'), v('es-ES')]
  it('prefers the matching language', () => {
    expect(pickVoice(voices, 'fil')?.lang).toBe('fil-PH')
    expect(pickVoice(voices, 'en')?.lang).toBe('en-US')
  })
  it('uses a Filipino voice for Hiligaynon when available', () => {
    expect(pickVoice(voices, 'hil')?.lang).toBe('fil-PH')
  })
  it('matches underscore tags reported by some Android builds', () => {
    expect(pickVoice([v('fil_PH')], 'fil')?.lang).toBe('fil_PH')
  })
  it('returns undefined when nothing matches', () => {
    expect(pickVoice([v('ja-JP')], 'hil')).toBeUndefined()
  })
})
