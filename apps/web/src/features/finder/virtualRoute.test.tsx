// P5-13: a virtual-only Finder option starts a supported Virtual lesson; it never presents
// a virtual item as a physical stand-in, and never promises Virtual when the lesson lacks
// it or the teacher's assignment does not allow it.
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import '@/i18n'
import { getLesson } from '@/content'
import type { CatalogEntry } from '@/content/types'
import type { Suggestion } from './score'
import { SuggestionCard } from './SuggestionCard'
import { canStartVirtual, routeVirtualTier, suggestionHref } from './virtualRoute'

const entry = (id: string): CatalogEntry =>
  ({
    id,
    title: { en: id },
    summary: { en: '' },
    competency: { en: '' },
    grades: [5],
    safety: 'S1',
    durationMinutes: 20,
    required: ['container_clear'],
    optional: [],
    hasLesson: true,
  }) as unknown as CatalogEntry

const suggestion = (id: string, tier: Suggestion['tier']): Suggestion => ({
  entry: entry(id),
  tier,
  score: 0,
  coverage: 0.5,
  fit: 1,
  required: [{ materialId: 'container_clear', a: 0.5, how: 'virtual' }],
  missing: [{ materialId: 'container_clear', a: 0.5, how: 'virtual' }],
  optionalHave: [],
})

describe('canStartVirtual', () => {
  it('needs a lesson with Virtual mode', () => {
    expect(canStartVirtual(getLesson('red-cabbage-ph'))).toBe(true)
    expect(canStartVirtual(getLesson('separating-mixtures'))).toBe(false)
    expect(canStartVirtual(undefined)).toBe(false)
  })

  it("respects the teacher's assignment", () => {
    const cabbage = getLesson('red-cabbage-ph')
    expect(canStartVirtual(cabbage, ['improvised'])).toBe(false)
    expect(canStartVirtual(cabbage, ['virtual'])).toBe(true)
    expect(canStartVirtual(cabbage, null)).toBe(true)
  })
})

describe('routeVirtualTier', () => {
  it('drops virtual-tier cards that cannot start in Virtual, and keeps the others', () => {
    const list = [
      suggestion('ok', 'virtual'),
      suggestion('no', 'virtual'),
      suggestion('real', 'almost'),
    ]
    const out = routeVirtualTier(list, (id) => id === 'ok')
    expect(out.map((s) => s.entry.id)).toEqual(['ok', 'real'])
  })
})

describe('suggestionHref', () => {
  it('preselects Virtual only when it can start', () => {
    expect(suggestionHref(suggestion('x', 'virtual'), true)).toBe('/lessons/x?tier=virtual')
    expect(suggestionHref(suggestion('x', 'virtual'), false)).toBe('/lessons/x')
    expect(suggestionHref(suggestion('x', 'almost'), true)).toBe('/lessons/x')
  })
})

describe('SuggestionCard', () => {
  it('offers to start the lesson in Virtual mode without calling items virtual stand-ins', () => {
    render(
      <MemoryRouter>
        <SuggestionCard s={suggestion('red-cabbage-ph', 'virtual')} canVirtual />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: /Try it in Virtual Mode/ })
    expect(link).toHaveAttribute('href', '/lessons/red-cabbage-ph?tier=virtual')
    expect(screen.getByText(/runs in Virtual mode/)).toBeInTheDocument()
    expect(screen.queryByText(/added virtually/)).toBeNull()
  })

  it('never promises Virtual when it is not allowed', () => {
    render(
      <MemoryRouter>
        <SuggestionCard s={suggestion('red-cabbage-ph', 'virtual')} canVirtual={false} />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/Virtual/)).toBeNull()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/lessons/red-cabbage-ph')
  })
})
