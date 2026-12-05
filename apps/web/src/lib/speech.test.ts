import { listen, pickVoice } from './speech'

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

describe('listen (B-95)', () => {
  afterEach(() => {
    delete (window as { SpeechRecognition?: unknown }).SpeechRecognition
  })
  it('returns null and reports the reason when recognition cannot start', () => {
    ;(window as { SpeechRecognition?: unknown }).SpeechRecognition = class {
      start() {
        throw Object.assign(new Error('busy'), { name: 'InvalidStateError' })
      }
      stop() {}
    }
    const onEnd = vi.fn()
    expect(listen('en', () => undefined, onEnd)).toBeNull()
    expect(onEnd).toHaveBeenCalledWith('InvalidStateError')
  })
  it('returns null when the browser has no recognition', () => {
    const onEnd = vi.fn()
    expect(listen('fil', () => undefined, onEnd)).toBeNull()
    expect(onEnd).toHaveBeenCalledWith('unsupported')
  })
  it('returns a stop function that stops the running recognition', () => {
    const stop = vi.fn()
    ;(window as { SpeechRecognition?: unknown }).SpeechRecognition = class {
      start() {}
      stop = stop
    }
    listen(
      'en',
      () => undefined,
      () => undefined,
    )?.()
    expect(stop).toHaveBeenCalled()
  })
})
