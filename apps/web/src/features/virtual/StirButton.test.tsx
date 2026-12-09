import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { StirButton } from './StirButton'
import { vessel } from './fixtures.test-utils'
import type { BenchPour, BenchSource } from './bench-shared'

const sources = [
  { id: 'water', label: 'Water' },
  { id: 'stir', label: 'Stir the mixture', action: 'stir', into: ['A'] },
] as BenchSource[]
const pourFor = (canPour = true) =>
  ({ source: 'water', canPour, pour: vi.fn(), setSource: vi.fn() }) as unknown as BenchPour

describe('StirButton (P8-256)', () => {
  it('is grey, and says why, until the amounts are right', () => {
    const pour = pourFor()
    render(<StirButton sources={sources} vessels={[vessel('A', 'A')]} pour={pour} ready={false} />)
    const b = screen.getByTestId('bench-stir')
    expect(b).toBeDisabled()
    expect(screen.getByText(/first, then stir/)).toBeInTheDocument()
    fireEvent.click(b)
    expect(pour.pour).not.toHaveBeenCalled()
  })

  it('stirs the cup through the engine once ready', () => {
    const pour = pourFor()
    render(<StirButton sources={sources} vessels={[vessel('A', 'A')]} pour={pour} ready />)
    fireEvent.click(screen.getByTestId('bench-stir'))
    expect(pour.pour).toHaveBeenCalledWith('A', 'stir', 'button')
  })

  it('is absent when the step has no stir source', () => {
    render(
      <StirButton sources={[sources[0]]} vessels={[vessel('A', 'A')]} pour={pourFor()} ready />,
    )
    expect(screen.queryByTestId('bench-stir')).toBeNull()
  })
})
