/**
 * A local check of a short written answer (P8-235). It only judges whether the answer is a
 * real attempt: a bare "yes" is too short, and a lesson may list words a good answer is
 * expected to use. Missing words earn a nudge once and never block. Nothing leaves the
 * device, and the answer is still reviewed by the teacher.
 */
export type ShortIssue = 'short' | 'keyword' | null

/** At least a few real words. */
export const MIN_WORDS = 4
export const MIN_CHARS = 12

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean)

export function shortAnswerIssue(text: string, keywords?: readonly string[]): ShortIssue {
  const t = text.trim()
  if (t.length < MIN_CHARS || words(t).length < MIN_WORDS) return 'short'
  if (keywords?.length) {
    const low = t.toLowerCase()
    if (!keywords.some((k) => low.includes(k.toLowerCase()))) return 'keyword'
  }
  return null
}
