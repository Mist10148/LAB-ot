// P8-234: the sun on the bench runs the same action as the "in the sun" button.
import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { BenchPour, BenchSource, BenchVessel } from './bench-shared'
import { SunButton } from './SunButton'

const dish = { id: 'dish', label: 'Dish' } as BenchVessel
const sun: BenchSource = { id: 'sun', label: 'Sun', action: 'sun', into: ['dish'] }
const water: BenchSource = { id: 'water', label: 'Water', into: ['cupA'] }
const pourOf = (over: Partial<BenchPour> = {}) =>
  ({ canPour: true, pour: vi.fn(() => true), ...over }) as unknown as BenchPour

describe('SunButton (P8-234)', () => {
  it('leaves the dish in the sun with the sun source, like the button does', () => {
    const pour = pourOf()
    render(<SunButton sources={[water, sun]} vessels={[dish]} pour={pour} />)
    fireEvent.click(screen.getByRole('button', { name: /under the sun/i }))
    expect(pour.pour).toHaveBeenCalledWith('dish', 'sun', 'tap')
  })

  it('can be reached and pressed from the keyboard (a real button)', () => {
    render(<SunButton sources={[sun]} vessels={[dish]} pour={pourOf()} />)
    const b = screen.getByTestId('bench-sun')
    expect(b.tagName).toBe('BUTTON')
    expect(b).toHaveAttribute('type', 'button')
  })

  it('is just a sun in the bench corner: no words on it, its name on hover (P8-257)', () => {
    render(<SunButton sources={[sun]} vessels={[dish]} pour={pourOf()} />)
    const b = screen.getByTestId('bench-sun')
    expect(b).toHaveAttribute('title', 'Sun')
    expect(b).toHaveTextContent('')
    expect(b.className).toMatch(/absolute/)
    expect(b.className).toMatch(/right-3/)
  })

  it('is a click, not a drag (P8-262)', () => {
    render(<SunButton sources={[sun]} vessels={[dish]} pour={pourOf()} />)
    expect(screen.getByTestId('bench-sun').style.touchAction).toBe('')
  })

  it('is disabled while nothing can be poured', () => {
    render(<SunButton sources={[sun]} vessels={[dish]} pour={pourOf({ canPour: false })} />)
    expect(screen.getByTestId('bench-sun')).toBeDisabled()
  })

  it('is not drawn in a step without a sun, or without its dish', () => {
    const { rerender } = render(<SunButton sources={[water]} vessels={[dish]} pour={pourOf()} />)
    expect(screen.queryByTestId('bench-sun')).toBeNull()
    rerender(<SunButton sources={[sun]} vessels={[]} pour={pourOf()} />)
    expect(screen.queryByTestId('bench-sun')).toBeNull()
  })
})
