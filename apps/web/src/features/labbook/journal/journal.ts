/**
 * The Lab Book as a journal (P8-301 to P8-304, docs/plans/lab-book-journal.md): every
 * material, lesson and tool is a page built from what this device already keeps (sessions,
 * events, the almanac and the Lab Book view). Nothing new is stored, and nothing here leaves
 * the device. Pure, so the page list and each page's text are tested without the UI.
 */
import { almanac, hazardsFile, labBook, lessons as allLessons, materialsFile, tr } from '@/content'
import type { Lesson, Locale, LStr, Material } from '@/content/types'
import type { LabEvent } from '@/features/assessment/events'
import type { TFunction } from 'i18next'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import type { LabBookView, LessonEntry, ToolEntry, ToolHow } from '@/features/labbook/unlock'

export const SECTIONS = ['materials', 'lessons', 'tools'] as const
export type Section = (typeof SECTIONS)[number]

export interface JournalPage {
  key: string
  section: Section
  id: string
  title: string
  found: boolean
  /** First found (materials, tools) or first started (lessons), ms. */
  at: number | null
  /** How it was found (tools), or the modes played (lessons). */
  how: string[]
  /** Lessons it is used in, by title. */
  usedIn: { id: string; title: string }[]
  /** What the group saw: colour readings in the lessons that used it. */
  saw: string[]
  about: string | null
  safety: string[]
  fact: string | null
  /** For a locked page: how to find it. */
  hint: string | null
  /** Material id for its drawn icon, or the tool's bench item. */
  icon: { material?: string; item?: string }
  /** Every word of the page in both languages, for search. */
  words: string
}

type T = TFunction

/** What a group's colour readings were, per lesson ("Pink-red"), from its events. */
export function lessonObservations(
  events: readonly LabEvent[],
  lessonOfSession: (sessionId: string) => string | undefined,
): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const e of events) {
    if (e.type !== 'observation_recorded' || typeof e.payload.label !== 'string') continue
    const lessonId = lessonOfSession(e.sessionId)
    if (!lessonId) continue
    const list = out.get(lessonId) ?? []
    if (!list.includes(e.payload.label)) list.push(e.payload.label)
    out.set(lessonId, list)
  }
  return out
}

const both = (...xs: (LStr | string | undefined | null)[]) =>
  xs
    .flatMap((x) => (typeof x === 'string' ? [x] : [x?.en, x?.fil]))
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

function lessonsUsingMaterial(id: string, list: readonly Lesson[]) {
  return list.filter((l) => l.materials.some((m) => m.materialIds.includes(id)))
}

/** Never-mix pairs that name this material or its category: "Bleach: toxic gas". */
function pairsFor(m: Material, locale: Locale): string[] {
  const names = new Map<string, LStr>(hazardsFile.hazards.map((h) => [h.id, h.name]))
  for (const x of materialsFile.materials) names.set(x.id, x.name)
  const mine = (x: string) => x === m.id || x === `category:${m.category}`
  return hazardsFile.pairs
    .filter((p) => mine(p.a) || mine(p.b))
    .map((p) => {
      const other = mine(p.a) ? p.b : p.a
      const name = names.get(other)
      return `${name ? tr(name, locale) : other.replace(/^category:/, '')}: ${tr(p.produces, locale)}`
    })
}

export interface JournalInput {
  found: ReadonlyMap<string, number>
  book: LabBookView
  observations: ReadonlyMap<string, string[]>
  locale: Locale
  t: T
  lessons?: readonly Lesson[]
}

export function materialPage(m: Material, input: JournalInput): JournalPage {
  const { found, observations, locale, t } = input
  const used = lessonsUsingMaterial(m.id, input.lessons ?? allLessons)
  const fact = almanac.facts[m.id]
  const saw = used.flatMap((l) => observations.get(l.id) ?? [])
  return {
    key: `materials:${m.id}`,
    section: 'materials',
    id: m.id,
    title: tr(m.name, locale),
    found: found.has(m.id),
    at: found.get(m.id) ?? null,
    how: [],
    usedIn: used.map((l) => ({ id: l.id, title: tr(l.title, locale) })),
    saw: [...new Set(saw)],
    about: m.roleLabel ? tr(m.roleLabel, locale) : null,
    safety: pairsFor(m, locale).map((x) => t('journal.neverMix', { what: x })),
    fact: fact ? tr(fact, locale) : null,
    hint: used.length
      ? t('journal.hintMaterial', { lesson: tr(used[0].title, locale) })
      : t('journal.hintScan'),
    icon: { material: m.id },
    words: both(m.name, m.roleLabel, fact),
  }
}

export function lessonPage(entry: LessonEntry, input: JournalInput): JournalPage | null {
  const { observations, locale, t } = input
  const lesson = (input.lessons ?? allLessons).find((l) => l.id === entry.lessonId)
  if (!lesson) return null
  const notes = Object.values(lesson.safety?.notes ?? {})
    .filter((n) => !n.teacherOnly)
    .slice(0, 2)
    .map((n) => tr(n.text, locale))
  return {
    key: `lessons:${lesson.id}`,
    section: 'lessons',
    id: lesson.id,
    title: tr(lesson.title, locale),
    found: entry.progress !== 'new',
    at: entry.at,
    how: entry.modes.map((m) => t(`lessons.mode_${m}`)),
    usedIn: [],
    saw: observations.get(lesson.id) ?? [],
    about: tr(lesson.summary, locale),
    safety: notes,
    fact: lesson.learned ? tr(lesson.learned, locale) : null,
    hint: t('journal.hintLesson'),
    icon: {},
    words: both(lesson.title, lesson.summary),
  }
}

const HOW: Record<ToolHow, string> = {
  virtual: 'labbook.how_virtual',
  real: 'labbook.how_real',
  scan: 'labbook.how_scan',
}

export function toolPage(entry: ToolEntry, input: JournalInput): JournalPage {
  const { locale, t } = input
  const tool = labBook.tools.find((x) => x.id === entry.id)
  const name: LStr = CATALOG[entry.id as ItemId]?.name ?? { en: entry.id }
  const usedIn = (input.lessons ?? allLessons).filter((l) => entry.usedIn.includes(l.id))
  return {
    key: `tools:${entry.id}`,
    section: 'tools',
    id: entry.id,
    title: tr(name, locale),
    found: entry.found,
    at: entry.at,
    how: entry.how.map((h) => t(HOW[h])),
    usedIn: usedIn.map((l) => ({ id: l.id, title: tr(l.title, locale) })),
    saw: [],
    about: tool ? tr(tool.about, locale) : null,
    safety: tool ? [tr(tool.safety, locale)] : [],
    fact: tool?.howTo.length ? tool.howTo.map((s) => tr(s, locale)).join(' ') : null,
    hint: usedIn.length
      ? t('journal.hintTool', { lesson: tr(usedIn[0].title, locale) })
      : entry.scannable
        ? t('labbook.toolScan')
        : t('labbook.toolLater'),
    icon: { item: entry.id },
    words: both(name, tool?.about),
  }
}

/** Every page, section by section: found pages first (newest first), then the locked ones. */
export function journalPages(input: JournalInput): JournalPage[] {
  const order = (a: JournalPage, b: JournalPage) =>
    Number(b.found) - Number(a.found) || (b.at ?? 0) - (a.at ?? 0) || a.title.localeCompare(b.title)
  const materials = materialsFile.materials.map((m) => materialPage(m, input)).sort(order)
  const lessonPages = input.book.lessons
    .map((l) => lessonPage(l, input))
    .filter((p): p is JournalPage => !!p)
    .sort(order)
  const tools = input.book.tools.map((x) => toolPage(x, input)).sort(order)
  return [...materials, ...lessonPages, ...tools]
}

/** Pages that match a search, in both languages. */
export function searchPages(pages: readonly JournalPage[], query: string): JournalPage[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return pages.filter((p) => p.words.includes(q) || p.title.toLowerCase().includes(q))
}

/** The first page of the view that shows `index`: a spread starts on an even page. */
export function spreadStart(index: number, perView: 1 | 2): number {
  return perView === 2 ? index - (index % 2) : index
}
