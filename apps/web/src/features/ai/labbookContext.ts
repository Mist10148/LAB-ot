/**
 * What the Lab Book assistant sees (P8-307, docs/AI-LAB-GUIDE.md §"Lab Book assistant"): a
 * short text summary of the group's own journal, built on the device and shown to them in
 * full before the first question. Only found pages go in, and no group name, learner name,
 * class code, email or phone number: free text (reflections) is redacted and cut short, and
 * the whole summary has a hard length limit. Pure, so what is sent is tested.
 */
import type { TFunction } from 'i18next'
import { tr } from '@/content'
import type { Locale } from '@/content/types'
import type { JournalPage } from '@/features/labbook/journal/journal'
import { checkCombos, comboItemName } from '@/features/rules/hazards'
import { looksLikeFullName } from '@/lib/auth'

/** The whole summary never passes this (the server takes at most 3200). */
export const LABBOOK_CONTEXT_MAX = 3000
/** One reflection, cut to this many characters. */
export const REFLECTION_MAX = 200
/** One line, cut to this many characters (the server cleans lines to 300). */
export const LINE_MAX = 280
export const REFLECTIONS_MAX = 5

export interface LabBookContextInput {
  pages: readonly JournalPage[]
  /** The group's own written answers to reflection questions, newest first. */
  reflections: readonly string[]
  /** Words that must never be sent: the group name, the class code, an account email. */
  privateWords: readonly string[]
  locale: Locale
  t: TFunction
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/**
 * Free text with anything private taken out: the listed words, emails, phone-like numbers,
 * and runs of capitalised words that look like a full name ("Juan Dela Cruz"). A run whose
 * every word is a known word (a page title such as "Baking Soda") stays.
 */
export function redactFreeText(
  text: string,
  privateWords: readonly string[],
  knownWords: ReadonlySet<string> = new Set(),
  names = true,
): string {
  let s = text
  for (const w of privateWords) {
    const word = w.trim()
    if (word.length >= 2) s = s.replace(new RegExp(escape(word), 'gi'), '[…]')
  }
  s = s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[…]')
  s = s.replace(/\+?\d[\d\s-]{6,}\d/g, '[…]')
  if (!names) return s.replace(/\s+/g, ' ').trim()
  s = s.replace(
    /\b[A-ZÑ][a-zñ'-]+(?:\s+(?:de|dela|del|delos|ng|y|[A-ZÑ][a-zñ'-]+)){1,3}\b/g,
    (run) =>
      looksLikeFullName(run) && !run.split(/\s+/).every((w) => knownWords.has(w.toLowerCase()))
        ? '[…]'
        : run,
  )
  return s.replace(/\s+/g, ' ').trim()
}

export function buildLabBookContext(input: LabBookContextInput): string {
  const { pages, locale, t } = input
  const found = pages.filter((p) => p.found)
  const known = new Set(
    pages.flatMap((p) => p.title.toLowerCase().split(/[^a-zñ'-]+/i)).filter(Boolean),
  )
  // The app's own text (titles, facts, labels) has no people's names to guess at: only the
  // listed private words, emails and numbers are taken out. Reflections get the name check too.
  const line = (s: string) => cut(redactFreeText(s, input.privateWords, known, false), LINE_MAX)
  const sentence = (label: string, x: string | null | undefined) =>
    x ? ` ${label}: ${x.replace(/[.!?]+$/, '')}.` : ''
  const list = (xs: readonly string[]) => xs.join(', ')

  const out: string[] = [t('labAssistant.ctxHeader')]
  const section = (heading: string, items: JournalPage[], describe: (p: JournalPage) => string) => {
    if (!items.length) return
    out.push(`${heading} (${items.length}):`)
    for (const p of items) out.push(line(`- ${describe(p)}`))
  }
  const of = (s: JournalPage['section']) => found.filter((p) => p.section === s)

  section(
    t('labAssistant.ctxMaterials'),
    of('materials'),
    (p) =>
      `${p.title}.` +
      sentence(t('labAssistant.ctxFact'), p.fact) +
      sentence(t('labAssistant.ctxSaw'), p.saw.length ? list(p.saw) : null) +
      (p.safety.length ? ` ${p.safety.join(' ')}` : ''),
  )
  section(
    t('labAssistant.ctxLessons'),
    of('lessons'),
    (p) =>
      `${p.title}${p.how.length ? ` (${list(p.how)})` : ''}.` +
      sentence(t('labAssistant.ctxSaw'), p.saw.length ? list(p.saw) : null) +
      sentence(t('labAssistant.ctxLearned'), p.fact),
  )
  section(
    t('labAssistant.ctxTools'),
    of('tools'),
    (p) => `${p.title}.${sentence(t('labAssistant.ctxSafety'), p.safety[0])}`,
  )

  // Never-mix pairs where both sides were found (hazards.json through checkCombos).
  const combos = checkCombos(of('materials').map((p) => p.id)).pairs.map((c) => {
    const name = (id: string) => {
      const n = comboItemName(id)
      return n ? tr(n, locale) : id
    }
    return `${name(c.a)} + ${name(c.b)}: ${tr(c.pair.produces, locale)}`
  })
  if (combos.length) out.push(line(`${t('labAssistant.ctxNeverMix')}: ${combos.join('; ')}.`))

  const reflections = input.reflections
    .map((r) => cut(redactFreeText(r, input.privateWords, known), REFLECTION_MAX))
    .filter(Boolean)
    .slice(0, REFLECTIONS_MAX)
  if (reflections.length) {
    out.push(`${t('labAssistant.ctxReflections')}:`)
    for (const r of reflections) out.push(`- "${r}"`)
  }
  if (out.length === 1) out.push(t('labAssistant.ctxEmpty'))

  // The hard limit: whole lines only, and a note that more was left out.
  const more = t('labAssistant.ctxMore')
  let text = ''
  for (const l of out) {
    const next = text ? `${text}\n${l}` : l
    if (next.length > LABBOOK_CONTEXT_MAX - more.length - 1) return `${text}\n${more}`
    text = next
  }
  return text
}
