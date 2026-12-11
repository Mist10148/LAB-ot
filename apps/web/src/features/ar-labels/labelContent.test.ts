import { describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { getLesson } from '@/content'
import type { Lesson } from '@/content/types'
import type { BenchSource, BenchVessel } from '@/features/virtual/bench-shared'
import { benchCards, cardLine, firstSentence, sourceCard, vesselCard } from './labelContent'

// Keys and their values, so the tests read the sentences (i18n is checked elsewhere).
const t = ((key: string, v: Record<string, unknown> = {}) =>
  `${key}(${Object.entries(v)
    .map(([k, x]) => `${k}=${x}`)
    .join(',')})`) as unknown as TFunction

const cupB: BenchVessel = {
  id: 'B',
  label: 'Cup B',
  item: 'cup',
  volumeMl: 0,
  capacityMl: 200,
  state: null,
  liquid: null,
  stateName: null,
}
const vinegar: BenchSource = {
  id: 'acid1',
  label: 'Vinegar',
  item: 'bottle',
  into: ['B'],
  pourMl: 10,
}

describe('labelContent (P8-289)', () => {
  it('a source says what it is and what to do with it', () => {
    const lesson = getLesson('red-cabbage-ph')!
    const c = sourceCard(vinegar, { lesson, vessels: [cupB], locale: 'en', t })
    expect(c.name).toBe('Vinegar')
    expect(c.kind).toBe('plastic bottle')
    expect(c.todo).toBe('labels.todoPour(ml=10,into=Cup B,name=Vinegar)')
    expect(c.active).toBe(true)
  })

  it('the line about a lesson material comes from the almanac, one sentence long', () => {
    const lesson = getLesson('red-cabbage-ph')!
    const withFact = lesson.materials.find((m) => m.materialIds.length)
    expect(withFact).toBeDefined()
    const c = sourceCard(
      { id: withFact!.id, label: 'x', item: 'bottle', pourMl: 5 },
      { lesson, vessels: [], locale: 'en', t },
    )
    if (c.about) expect(c.about).not.toMatch(/[.!?]\s+\S/)
  })

  it('a spoon or sun source uses its own verb', () => {
    const lesson = { materials: [] } as unknown as Lesson
    expect(
      sourceCard({ ...vinegar, action: 'spoon' }, { lesson, vessels: [cupB], locale: 'en', t })
        .todo,
    ).toMatch(/^labels\.todoSpoon/)
    expect(
      sourceCard({ ...vinegar, into: undefined }, { lesson, vessels: [cupB], locale: 'en', t })
        .todo,
    ).toContain('into=labels.aCup()')
  })

  it('a vessel says what it holds and which sources go in', () => {
    const empty = vesselCard(cupB, { sources: [vinegar], locale: 'en', t })
    expect(empty.about).toBe('labels.empty()')
    expect(empty.todo).toBe('labels.todoInto(names=Vinegar)')
    expect(empty.active).toBe(true)
    const full = vesselCard(
      { ...cupB, state: 'pink', stateName: 'Pink-red' },
      { sources: [], locale: 'en', t },
    )
    expect(full.about).toBe('labels.holds(what=pink-red)')
    expect(full.todo).toBeNull()
    expect(full.active).toBe(false)
  })

  it('a cup labelled with a bare letter is named "Cup A", as on the pour buttons', () => {
    const cupA = { ...cupB, id: 'A', label: 'A' }
    expect(vesselCard(cupA, { sources: [], locale: 'en', t }).name).toBe('player.cup() A')
    const lesson = { materials: [] } as unknown as Lesson
    expect(
      sourceCard({ ...vinegar, into: ['A'] }, { lesson, vessels: [cupA], locale: 'en', t }).todo,
    ).toContain('into=player.cup() A')
  })

  it('sources that move a cup are not cards of their own', () => {
    const lesson = { materials: [] } as unknown as Lesson
    const decant: BenchSource = { id: 'decant', label: 'Cup A', from: 'A', into: ['B'] }
    const cards = benchCards({
      lesson,
      sources: [vinegar, decant],
      vessels: [cupB],
      locale: 'en',
      t,
    })
    expect(cards.map((c) => c.id)).toEqual(['acid1', 'B'])
  })

  it('a source poured where the step asks stops asking, and its cup stops waiting', () => {
    const lesson = { materials: [] } as unknown as Lesson
    const done = new Set(['acid1'])
    const cards = benchCards({ lesson, sources: [vinegar], vessels: [cupB], locale: 'en', t, done })
    expect(cards.map((c) => [c.id, c.active, c.todo])).toEqual([
      ['acid1', false, null],
      ['B', false, null],
    ])
  })

  it('cardLine joins the parts for screen readers and the 2D bench', () => {
    expect(
      cardLine({ id: 'B', name: 'Cup B', kind: 'cup', about: 'Empty', todo: null, active: false }),
    ).toBe('Cup B (cup). Empty')
  })

  it('firstSentence keeps one sentence and cuts long ones', () => {
    expect(firstSentence('A weak acid. It is sour.')).toBe('A weak acid.')
    expect(firstSentence('x'.repeat(200), 20)).toHaveLength(20)
  })
})
