import '@/i18n'
import { render, screen } from '@testing-library/react'
import validatorScript from '../../../../../scripts/validate-lessons.mjs?raw'
import { catalog, getLesson, lessons } from '@/content'
import { useAuth } from '@/lib/auth'
import { StepCard } from './components/StepCard'
import {
  lessonSafety,
  needsAdultCheck,
  safeAlternatives,
  saveAdultAnswer,
  savedAdultAnswer,
} from './adult'

const memory = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  }
}

describe('safety with no teacher (solo mode)', () => {
  it('asks for an adult only for S2 lessons and only with no class', () => {
    expect(needsAdultCheck('S2', false)).toBe(true)
    expect(needsAdultCheck('S2', true)).toBe(false)
    expect(needsAdultCheck('S1', false)).toBe(false)
  })

  it('red cabbage (hot water) and the starch test need an adult; the balloon does not', () => {
    expect(lessonSafety(getLesson('red-cabbage-ph')!, catalog)).toBe('S2')
    expect(lessonSafety(getLesson('starch-iodine-test')!, catalog)).toBe('S2')
    expect(lessonSafety(getLesson('baking-soda-balloon')!, catalog)).toBe('S1')
  })

  it('suggests fully safe lessons instead, same subject first', () => {
    const red = getLesson('red-cabbage-ph')!
    const alt = safeAlternatives(red, catalog)
    expect(alt.length).toBeGreaterThan(0)
    expect(alt.every((e) => e.safety === 'S1' && e.hasLesson && e.id !== red.id)).toBe(true)
    expect(alt[0].subject).toBe(red.subject)
  })

  it('remembers the answer per lesson, so it asks once', () => {
    const s = memory()
    expect(savedAdultAnswer('red-cabbage-ph', s)).toBeNull()
    saveAdultAnswer('red-cabbage-ph', 'yes', s)
    expect(savedAdultAnswer('red-cabbage-ph', s)).toBe('yes')
    expect(savedAdultAnswer('starch-iodine-test', s)).toBeNull()
  })

  it('S3 stays impossible: no lesson or catalog entry has it and the validator rejects it', () => {
    expect(catalog.some((e) => (e.safety as string) === 'S3')).toBe(false)
    expect(lessons.length).toBeGreaterThan(0)
    expect(validatorScript).toMatch(/S3 is never allowed/)
  })

  it('marks adult steps for the adult with no class, for the teacher in a class', () => {
    const first = getLesson('red-cabbage-ph')!.stages[0].steps[0]
    const step = { ...first, teacherOnly: true }
    useAuth.setState({ classId: null })
    const { unmount } = render(<StepCard step={step} stage="prepare" />)
    expect(screen.getByText('An adult does this step')).toBeInTheDocument()
    unmount()
    useAuth.setState({ classId: 'class-a' })
    render(<StepCard step={step} stage="prepare" />)
    expect(screen.getByText('Teacher does this step')).toBeInTheDocument()
    useAuth.setState({ classId: null })
  })
})
