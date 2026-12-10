import '@/i18n'
import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { isStageMuted, setStageMuted } from '@/lib/stageMute'
import { speak } from '@/lib/speech'
import { StageChrome, StageLessonProvider, type StageLesson } from './StageChrome'

function setup(lesson: StageLesson | null) {
  const onExit = vi.fn()
  render(
    <StageLessonProvider value={lesson}>
      <StageChrome onExit={onExit} exitRef={createRef()} />
    </StageLessonProvider>,
  )
  return onExit
}

const lesson = (over: Partial<StageLesson> = {}): StageLesson => ({
  stages: ['prepare', 'predict', 'do', 'observe', 'explain'],
  current: 'do',
  onGoToStage: vi.fn(),
  stepNumber: 6,
  total: 11,
  title: 'Cup A: add calamansi juice',
  text: 'Add 1 spoon to Cup A.',
  onReadAloud: vi.fn(),
  ...over,
})

afterEach(() => setStageMuted(false))

describe('StageChrome (board F8)', () => {
  it('Exit leaves the stage', () => {
    const onExit = setup(null)
    fireEvent.click(screen.getByRole('button', { name: 'Exit camera' }))
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('without a lesson it shows only Exit, Sound and Labels', () => {
    setup(null)
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getByRole('button', { name: /Labels:/ })).toBeVisible()
  })

  it('Sound mutes for this session only, and read-aloud stays quiet', () => {
    setup(null)
    const sound = screen.getByRole('button', { name: /Sound on/ })
    expect(sound).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(sound)
    expect(isStageMuted()).toBe(true)
    expect(screen.getByRole('button', { name: /Sound off/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(speak('hello', 'en')).not.toBe('no_voice')
  })

  it('done stages go back; the current and later stages do nothing', () => {
    const l = lesson()
    setup(l)
    expect(screen.getByRole('navigation', { name: /2 of 5 done/ })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Predict, done/ }))
    expect(l.onGoToStage).toHaveBeenCalledWith('predict')
    fireEvent.click(screen.getByRole('button', { name: /Do, you are here/ }))
    fireEvent.click(screen.getByRole('button', { name: /Observe, not open yet/ }))
    expect(l.onGoToStage).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /Observe/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: /Do, you are here/ })).toHaveAttribute(
      'aria-current',
      'step',
    )
  })

  it('shows the step and opens its full text', () => {
    setup(lesson())
    expect(screen.getByText('Cup A: add calamansi juice')).toBeVisible()
    expect(screen.queryByText('Add 1 spoon to Cup A.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Show the whole step/ }))
    expect(screen.getByText('Add 1 spoon to Cup A.')).toBeVisible()
  })
})
