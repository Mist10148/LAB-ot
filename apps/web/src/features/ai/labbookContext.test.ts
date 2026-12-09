import { describe, expect, it } from 'vitest'
import i18n, { ensureLocale } from '@/i18n'
import type { JournalPage } from '@/features/labbook/journal/journal'
import {
  buildLabBookContext,
  LABBOOK_CONTEXT_MAX,
  redactFreeText,
  REFLECTION_MAX,
} from './labbookContext'

const t = i18n.getFixedT('en')

const page = (p: Partial<JournalPage> & Pick<JournalPage, 'id' | 'section'>): JournalPage => ({
  key: `${p.section}:${p.id}`,
  title: p.id,
  found: true,
  at: 1,
  how: [],
  usedIn: [],
  saw: [],
  about: null,
  safety: [],
  fact: null,
  hint: null,
  icon: {},
  words: '',
  ...p,
})

const PAGES = [
  page({
    id: 'vinegar',
    section: 'materials',
    title: 'Vinegar',
    fact: 'Vinegar is an acid.',
    saw: ['Pink-red'],
    safety: ['Never mix with Bleach: toxic gas.'],
  }),
  page({ id: 'bleach', section: 'materials', title: 'Bleach' }),
  page({ id: 'baking-soda', section: 'materials', title: 'Baking Soda', found: false }),
  page({
    id: 'red-cabbage-ph',
    section: 'lessons',
    title: 'Natural pH Indicator: Red Cabbage',
    how: ['Virtual'],
    fact: 'Acids turn it pink.',
  }),
  page({ id: 'dropper', section: 'tools', title: 'Dropper', safety: ['Point it into the cup.'] }),
]

const build = (over: Partial<Parameters<typeof buildLabBookContext>[0]> = {}) =>
  buildLabBookContext({
    pages: PAGES,
    reflections: [],
    privateWords: [],
    locale: 'en',
    t,
    ...over,
  })

describe('buildLabBookContext (P8-307)', () => {
  it('lists only found pages, with facts, what they saw and the safety lines', () => {
    const c = build()
    expect(c).toContain('Vinegar. Fact: Vinegar is an acid. Saw: Pink-red.')
    expect(c).toContain('Saw: Pink-red')
    expect(c).toContain('Never mix with Bleach: toxic gas.')
    expect(c).toContain('Natural pH Indicator: Red Cabbage (Virtual)')
    expect(c).toContain('Dropper.')
    expect(c).not.toContain('Baking Soda')
  })

  it('names never-mix pairs where both were found', () => {
    expect(build()).toMatch(/Never mix \(both found\): .*Bleach.*Vinegar|Vinegar.*Bleach/)
  })

  it('says so when nothing is found', () => {
    expect(build({ pages: PAGES.map((p) => ({ ...p, found: false })) })).toContain(
      'Nothing found yet.',
    )
  })

  it('never sends the group name, class code, email, a phone number or a full name', () => {
    const c = build({
      privateWords: ['Team Sampaguita', 'ABC123', 'juan@example.com'],
      reflections: [
        'Team Sampaguita saw it turn pink. Ask abc123 or juan@example.com',
        'Maria Clara Santos helped, call 0917 123 4567',
      ],
    })
    for (const secret of ['Sampaguita', 'ABC123', 'abc123', 'juan@', 'Maria Clara', '0917'])
      expect(c, secret).not.toContain(secret)
    expect(c).toContain('saw it turn pink')
  })

  it('keeps names that are page titles, not people', () => {
    expect(redactFreeText('Baking Soda fizzed', [], new Set(['baking', 'soda']))).toBe(
      'Baking Soda fizzed',
    )
    expect(redactFreeText('Juan Dela Cruz did it', [])).toBe('[…] did it')
  })

  it('cuts each reflection and keeps the whole summary under the hard limit', () => {
    const long = 'a'.repeat(500)
    const c = build({ reflections: [long] })
    const line = c.split('\n').find((l) => l.startsWith('- "a'))!
    expect(line.length).toBeLessThanOrEqual(REFLECTION_MAX + 4)

    const many = Array.from({ length: 200 }, (_, i) =>
      page({ id: `m${i}`, section: 'materials', title: `Material ${i}`, fact: 'x'.repeat(100) }),
    )
    const big = build({ pages: many })
    expect(big.length).toBeLessThanOrEqual(LABBOOK_CONTEXT_MAX)
    expect(big).toContain('(More pages are not shown.)')
  })

  it('is written in the chosen language', async () => {
    await ensureLocale('fil')
    const c = build({ t: i18n.getFixedT('fil'), locale: 'fil' })
    expect(c).toContain('Mga materyales na nahanap')
  })
})
