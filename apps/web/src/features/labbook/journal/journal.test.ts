import { describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { labBook, materialsFile } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import type { LabBookView } from '@/features/labbook/unlock'
import {
  journalPages,
  lessonObservations,
  materialPage,
  searchPages,
  spreadStart,
  toolPage,
  type JournalInput,
} from './journal'

const t = ((key: string, v: Record<string, unknown> = {}) =>
  Object.keys(v).length ? `${key}(${Object.values(v).join(',')})` : key) as unknown as TFunction

const book: LabBookView = {
  lessons: [
    { lessonId: 'red-cabbage-ph', progress: 'done', at: 1_700_000_000_000, modes: ['virtual'] },
  ],
  tools: labBook.tools.map((x, i) => ({
    id: x.id,
    found: i === 0,
    at: i === 0 ? 1_700_000_000_000 : null,
    how: i === 0 ? ['virtual' as const] : [],
    usedIn: i === 0 ? [] : ['red-cabbage-ph'],
    scannable: false,
  })),
}

const event = (sessionId: string, label: unknown): LabEvent => ({
  id: `${sessionId}-${String(label)}`,
  sessionId,
  type: 'observation_recorded',
  payload: { region: 'cupA', label },
  clientTs: 1,
})

const input = (over: Partial<JournalInput> = {}): JournalInput => ({
  found: new Map(),
  book,
  observations: new Map(),
  locale: 'en',
  t,
  ...over,
})

describe('the Lab Book journal (P8-301 to P8-304)', () => {
  it('has one page per material, lesson and tool, in that order', () => {
    const pages = journalPages(input())
    const sections = pages.map((p) => p.section)
    expect(sections.filter((s) => s === 'materials')).toHaveLength(materialsFile.materials.length)
    expect(sections.filter((s) => s === 'tools')).toHaveLength(labBook.tools.length)
    expect(sections.indexOf('lessons')).toBeGreaterThan(sections.lastIndexOf('materials'))
    expect(sections.indexOf('tools')).toBeGreaterThan(sections.lastIndexOf('lessons'))
  })

  it('found pages come first, newest first; locked pages keep a hint', () => {
    const [a, b] = materialsFile.materials
    const pages = journalPages(
      input({
        found: new Map([
          [a.id, 100],
          [b.id, 200],
        ]),
      }),
    ).filter((p) => p.section === 'materials')
    expect(pages[0].id).toBe(b.id)
    expect(pages[1].id).toBe(a.id)
    const locked = pages.find((p) => !p.found)!
    expect(locked.hint).toMatch(/^journal\.hint/)
  })

  it('a material page shows when it was first found, its lessons and what was seen there', () => {
    const vinegar =
      materialsFile.materials.find((m) => m.id === 'vinegar') ?? materialsFile.materials[0]
    const page = materialPage(
      vinegar,
      input({
        found: new Map([[vinegar.id, 42]]),
        observations: new Map([['red-cabbage-ph', ['Pink-red']]]),
      }),
    )
    expect(page.found).toBe(true)
    expect(page.at).toBe(42)
    if (page.usedIn.some((l) => l.id === 'red-cabbage-ph')) expect(page.saw).toContain('Pink-red')
  })

  it('a tool page says how it was found and how to use it', () => {
    const page = toolPage(book.tools[0], input())
    expect(page.found).toBe(true)
    expect(page.how).toEqual(['labbook.how_virtual'])
    expect(page.safety.length).toBe(1)
    const locked = toolPage(book.tools[1], input())
    expect(locked.hint).toMatch(/^journal\.hintTool\(/)
  })

  it('observations are grouped per lesson, once each, and only colour readings count', () => {
    const lessonOf = (id: string) => (id === 's1' || id === 's2' ? 'red-cabbage-ph' : undefined)
    const seen = lessonObservations(
      [
        event('s1', 'Pink-red'),
        event('s2', 'Pink-red'),
        event('s2', 'Green'),
        event('s9', 'Blue'),
        event('s1', 5),
      ],
      lessonOf,
    )
    expect(seen.get('red-cabbage-ph')).toEqual(['Pink-red', 'Green'])
    expect([...seen.keys()]).toEqual(['red-cabbage-ph'])
  })

  it('search finds pages in English or Filipino, and nothing for an empty box', () => {
    const pages = journalPages(input())
    const m = materialsFile.materials[0]
    expect(searchPages(pages, m.name.en.toUpperCase()).map((p) => p.id)).toContain(m.id)
    if (m.name.fil) expect(searchPages(pages, m.name.fil).map((p) => p.id)).toContain(m.id)
    expect(searchPages(pages, '   ')).toEqual([])
  })

  it('a spread starts on an even page; one page per view on a phone', () => {
    expect(spreadStart(5, 2)).toBe(4)
    expect(spreadStart(4, 2)).toBe(4)
    expect(spreadStart(5, 1)).toBe(5)
  })
})
