import { shouldNoteMissingVoice, voiceAllowed } from './voice'
import { hasVoiceFor } from '@/lib/speech'

describe('voice rules (solo mode)', () => {
  it('alone, the device switch decides talking and reading aloud', () => {
    expect(voiceAllowed({ lessonAllows: true, deviceVoice: true })).toEqual({
      talk: true,
      readAloud: true,
    })
    expect(voiceAllowed({ lessonAllows: true, deviceVoice: false })).toEqual({
      talk: false,
      readAloud: false,
    })
  })

  it("in a class, the teacher's assignment decides talking", () => {
    expect(
      voiceAllowed({ lessonAllows: true, assignmentAllows: false, deviceVoice: true }).talk,
    ).toBe(false)
    expect(
      voiceAllowed({ lessonAllows: true, assignmentAllows: true, deviceVoice: false }).talk,
    ).toBe(true)
  })

  it('a lesson that does not allow voice never talks, but its text can still be read', () => {
    expect(
      voiceAllowed({ lessonAllows: false, assignmentAllows: true, deviceVoice: true }),
    ).toEqual({
      talk: false,
      readAloud: true,
    })
  })

  it('notes a missing voice once per language', () => {
    const store = new Map<string, string>()
    const s = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    }
    expect(shouldNoteMissingVoice('fil', s)).toBe(true)
    expect(shouldNoteMissingVoice('fil', s)).toBe(false)
    expect(shouldNoteMissingVoice('en', s)).toBe(true)
  })
})

describe('voice availability', () => {
  const v = (lang: string) => ({ lang }) as SpeechSynthesisVoice
  it('is unknown while the voice list is empty (Chrome loads it later)', () => {
    expect(hasVoiceFor('fil', [])).toBeNull()
  })
  it('finds Filipino or Tagalog voices, and says when there is none', () => {
    expect(hasVoiceFor('fil', [v('en-US'), v('fil-PH')])).toBe(true)
    expect(hasVoiceFor('fil', [v('tl-PH')])).toBe(true)
    expect(hasVoiceFor('fil', [v('en-US'), v('en-GB')])).toBe(false)
    expect(hasVoiceFor('en', [v('en-PH')])).toBe(true)
  })
})
