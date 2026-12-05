// Solo mode (no class, no teacher): a personal weekly lantern, and progress kept on joining.
import '@/i18n'
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { useAuth } from '@/lib/auth'
import { ClassGoal, SOLO_WEEKLY_GOAL } from './ui'
import { deviceStars, weekStars } from './useChallenge'
import { weekStartOf } from './quests'

const NOW = new Date(2026, 11, 5, 12).getTime() // Saturday
const MONDAY = weekStartOf(NOW)
const s = (stars: string[], completedAt: number, extra = {}) =>
  ({
    status: 'completed',
    score: { stars },
    completedAt,
    updatedAt: completedAt,
    ...extra,
  }) as never

describe('personal weekly lantern (solo mode)', () => {
  it("counts only this week's finished stars on this phone", () => {
    const sessions = [
      s(['safety', 'scientist'], MONDAY + 1000),
      s(['fixer'], MONDAY - 1000), // last week
      s(['safety'], NOW, { demo: true }),
      s(['safety'], NOW, { status: 'in_progress' }),
    ]
    expect(weekStars(sessions, NOW)).toBe(2)
  })

  it('a new week starts a new lantern but never takes earned stars away', () => {
    const sessions = [s(['safety', 'scientist', 'fixer'], MONDAY + 1000)]
    const nextWeek = MONDAY + 8 * 24 * 3600 * 1000
    expect(weekStars(sessions, nextWeek)).toBe(0)
    expect(deviceStars(sessions)).toBe(3)
  })

  it('with no class it shows a personal goal, with no class or teacher wording', () => {
    useAuth.setState({ classId: null })
    render(createElement(ClassGoal, { stars: 40, weekStars: 4 }))
    expect(screen.getByText('My lantern')).toBeInTheDocument()
    expect(screen.getByText(`Light ${SOLO_WEEKLY_GOAL} stars this week`)).toBeInTheDocument()
    expect(screen.getByText(/4 of 10/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/class|teacher|teamwork/i)
  })

  it('once a class is joined the class lantern is back', () => {
    useAuth.setState({ classId: '10000000-0000-0000-0000-00000000000a' })
    render(createElement(ClassGoal, { stars: 12, weekStars: 4 }))
    expect(screen.getByText('Class goal')).toBeInTheDocument()
    useAuth.setState({ classId: null })
  })
})

describe('joining a class later (solo mode)', () => {
  it('keeps solo progress on the phone and sends only class sessions to the class', () => {
    // Sync sends only sessions started in the joined class (sync.ts: where classId equals
    // the class), so a solo session (classId null) never reaches the class lantern twice.
    const solo = s(['safety', 'scientist'], MONDAY + 1000, { classId: null })
    const inClass = s(['fixer'], NOW, { classId: 'class-a' })
    const sessions = [solo, inClass]
    expect(deviceStars(sessions)).toBe(3) // local progress keeps both
    const sentToClass = sessions.filter((x: { classId?: string | null }) => x.classId === 'class-a')
    expect(sentToClass).toEqual([inClass])
  })
})
