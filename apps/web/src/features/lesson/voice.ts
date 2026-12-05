/**
 * Voice rules (solo mode, docs/AI-LAB-GUIDE.md §8). Pure.
 * - Talking (push-to-talk) needs the lesson to allow it; with a class assignment the
 *   teacher decides, otherwise the device's Voice switch does.
 * - Reading aloud follows the device's Voice switch (a teacher setting never mutes the
 *   step text a student needs).
 */
export function voiceAllowed(o: {
  lessonAllows: boolean
  /** The class assignment's choice, when there is one. */
  assignmentAllows?: boolean
  deviceVoice: boolean
}): { talk: boolean; readAloud: boolean } {
  return {
    talk: o.lessonAllows && (o.assignmentAllows ?? o.deviceVoice),
    readAloud: o.deviceVoice,
  }
}

const NOTE_KEY = 'sinag-voice-note'

/**
 * Tell the student once per language that the phone has no voice for it (Filipino on
 * many phones), instead of failing silently. Returns true when the note should show now.
 */
export function shouldNoteMissingVoice(
  locale: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined'
    ? null
    : localStorage,
): boolean {
  const key = `${NOTE_KEY}-${locale}`
  try {
    if (storage?.getItem(key)) return false
    storage?.setItem(key, '1')
  } catch {
    /* private mode: show it each time */
  }
  return true
}
