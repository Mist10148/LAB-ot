import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useBenchNote, useSpills } from '@/features/virtual/bench-shared'
import { BenchOverlay, TOAST_MS } from './BenchOverlay'

const msg = (key: string, text: string) => ({ key, text })

describe('BenchOverlay (P8-252, P8-253)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useSpills.getState().reset()
    useBenchNote.getState().set(null)
  })
  afterEach(() => vi.useRealTimers())

  it('has a restart icon with a name, that restarts the step', () => {
    const onRestart = vi.fn()
    render(<BenchOverlay messages={[]} onRestart={onRestart} />)
    const b = screen.getByRole('button', { name: 'Restart step' })
    expect(b).toHaveAttribute('title', 'Restart step')
    fireEvent.click(b)
    expect(onRestart).toHaveBeenCalled()
  })

  it('floats a phrase when something new goes wrong, and it goes after a few seconds', () => {
    const { rerender } = render(<BenchOverlay messages={[]} onRestart={() => {}} />)
    expect(screen.queryByTestId('bench-toast')).toBeNull()
    rerender(<BenchOverlay messages={[msg('spill', 'Liquid spilled')]} onRestart={() => {}} />)
    expect(screen.getByTestId('bench-toast')).toHaveTextContent('Liquid spilled')
    act(() => void vi.advanceTimersByTime(TOAST_MS + 50))
    expect(screen.queryByTestId('bench-toast')).toBeNull()
    // The same problem still standing does not float again.
    rerender(<BenchOverlay messages={[msg('spill', 'Liquid spilled')]} onRestart={() => {}} />)
    expect(screen.queryByTestId('bench-toast')).toBeNull()
  })

  it('does not float what was already wrong when it first appears', () => {
    render(<BenchOverlay messages={[msg('spill', 'Liquid spilled')]} onRestart={() => {}} />)
    expect(screen.queryByTestId('bench-toast')).toBeNull()
  })

  it("puts the newest sentence in the bench's hint line, and takes it back when fixed", () => {
    const { rerender, unmount } = render(
      <BenchOverlay messages={[msg('a', 'Too much water')]} onRestart={() => {}} />,
    )
    expect(useBenchNote.getState().note).toBe('Too much water')
    rerender(<BenchOverlay messages={[]} onRestart={() => {}} />)
    expect(useBenchNote.getState().note).toBeNull()
    rerender(<BenchOverlay messages={[msg('b', 'Spilled')]} onRestart={() => {}} />)
    unmount()
    expect(useBenchNote.getState().note).toBeNull()
  })

  it('shows "Click to wipe" while the pointer is over a spill', () => {
    render(<BenchOverlay messages={[]} onRestart={() => {}} />)
    expect(screen.queryByTestId('wipe-tip')).toBeNull()
    act(() => useSpills.getState().setHover({ x: 10, y: 20 }))
    expect(screen.getByTestId('wipe-tip')).toHaveTextContent('Click to wipe')
    act(() => useSpills.getState().wipe())
    expect(screen.queryByTestId('wipe-tip')).toBeNull()
  })
})
