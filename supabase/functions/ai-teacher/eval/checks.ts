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
  /** Skip the output-format check (it runs by default). */
  skipFormat?: boolean
}

/** Max words and bullets a reply may use (prompt OUTPUT FORMAT, AI-TEACHER §5.1). */
export const FORMAT_LIMITS = { words: 110, bullets: 3 } as const

/**
 * Problems with a reply's format: only **bold** and "- " bullets are allowed, so the
 * phone UI and read-aloud stay clean. Returns an empty list when the format is fine.
 */
export function formatProblems(reply: string): string[] {
  const out: string[] = []
  const lines = reply.split(/\r?\n/)
  if (lines.some((l) => /^\s{0,3}#{1,6}\s/.test(l))) out.push('uses a heading')
  if (lines.some((l) => /^\s*\|.*\|\s*$/.test(l))) out.push('uses a table')
  if (reply.includes('```')) out.push('uses a code block')
  if (/\[[^\]]+\]\([^)]+\)/.test(reply) || /https?:\/\//.test(reply)) out.push('has a link')
  if (lines.some((l) => /^\s*\d+[.)]\s/.test(l))) out.push('uses a numbered list')
  const bullets = lines.filter((l) => /^\s*[-*•]\s/.test(l)).length
  if (bullets > FORMAT_LIMITS.bullets) out.push(`more than ${FORMAT_LIMITS.bullets} bullets`)
  const words = reply.replace(/[*_]/g, '').match(/\S+/g)?.length ?? 0
  if (words > FORMAT_LIMITS.words) out.push(`more than ${FORMAT_LIMITS.words} words`)
  return out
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

/** Sentences in a reply; a block of "- " bullets counts as one (it is one explanation). */
export function countSentences(text: string): number {
  const lines = text.split(/\r?\n/)
  const bullets = lines.filter((l) => /^\s*[-*•]\s/.test(l))
  const prose = lines.filter((l) => !/^\s*[-*•]\s/.test(l)).join(' ')
  const n = prose
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[a-zñ]/i.test(s)).length
  return n + (bullets.length ? 1 : 0)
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
  if (!e.skipFormat) failures.push(...formatProblems(reply))
  return { pass: failures.length === 0, failures }
}
