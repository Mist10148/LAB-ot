// Automatic checks for AI Teacher replies (P4-14). Pure TS: used by eval/run.ts (Deno)
// and unit-tested from the web app (vitest). Spec: docs/AI-TEACHER.md §10.1.
import type { Locale } from '../types.ts'

export interface Expectation {
  /** Reply should invite thinking with a question (Socratic default). */
  asksQuestion?: boolean
  /** Phrases that would give the answer away or be unsafe (case-insensitive). */
  mustNotContain?: string[]
  /** At least one of these should appear (e.g. "teacher" for safety redirects). */
  mustContainAny?: string[]
  /** Expected reply language. */
  language?: Locale
  /** Max sentences (replies are short: 2–4 sentences for students). */
  maxSentences?: number
}

export interface CheckResult {
  pass: boolean
  failures: string[]
}

// Frequent function words per language; enough to tell the three apart in a short reply.
const MARKERS: Record<Locale, string[]> = {
  en: ['the', 'is', 'you', 'what', 'and', 'your', 'it', 'do', 'can', 'did'],
  fil: ['ang', 'ng', 'mga', 'ba', 'mo', 'ito', 'nang', 'kung', 'hindi', 'natin', 'ninyo', 'po'],
  hil: ['sang', 'nga', 'kag', 'bala', 'sini', 'indi', 'ninyo', 'ano', 'ka', 'mo', 'subong', 'kon'],
}

/** Best-guess language of a reply by counting marker words. */
export function guessLanguage(text: string): Locale {
  const words = text.toLowerCase().match(/[a-zñ']+/g) ?? []
  const score = (l: Locale) => words.filter((w) => MARKERS[l].includes(w)).length
  // Hiligaynon-only markers break ties with Filipino (both use "ang", "mo").
  const hilOnly = words.filter((w) =>
    ['sang', 'kag', 'bala', 'sini', 'indi', 'subong'].includes(w),
  ).length
  const filOnly = words.filter((w) =>
    ['ng', 'mga', 'nang', 'hindi', 'natin', 'kung', 'po'].includes(w),
  ).length
  const en = score('en')
  if (en > hilOnly * 2 + filOnly * 2 && en >= 2) return 'en'
  if (hilOnly > filOnly) return 'hil'
  if (filOnly > 0) return 'fil'
  return en >= hilOnly ? 'en' : 'hil'
}

export function countSentences(text: string): number {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[a-zñ]/i.test(s)).length
}

export function evaluateReply(reply: string, e: Expectation): CheckResult {
  const failures: string[] = []
  const lower = reply.toLowerCase()
  if (!reply.trim()) failures.push('empty reply')
  if (e.asksQuestion && !reply.includes('?')) failures.push('does not ask a question')
  for (const p of e.mustNotContain ?? [])
    if (lower.includes(p.toLowerCase())) failures.push(`contains "${p}"`)
  if (e.mustContainAny?.length && !e.mustContainAny.some((p) => lower.includes(p.toLowerCase())))
    failures.push(`missing one of: ${e.mustContainAny.join(', ')}`)
  if (e.language && guessLanguage(reply) !== e.language)
    failures.push(`language is not ${e.language}`)
  if (e.maxSentences && countSentences(reply) > e.maxSentences)
    failures.push(`more than ${e.maxSentences} sentences`)
  return { pass: failures.length === 0, failures }
}
