import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { BenchCoach } from './BenchCoach'

const names = {
  cupName: (id: string) => (id === 'cupA' ? 'Cup A' : 'Cup B'),
  liquidName: (id: string) => (id === 'water' ? 'water' : id),
}
const handlers = () => ({ onStandUp: vi.fn(), onWipe: vi.fn(), onRestart: vi.fn() })

describe('BenchCoach (P8-245, P8-247)', () => {
  it('is an empty polite live region when nothing is wrong', () => {
    render(<BenchCoach problems={[]} spilled={false} {...names} {...handlers()} />)
    const region = screen.getByRole('status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toBeEmptyDOMElement()
  })

  it('says a cup is tipped and stands it up', () => {
    const h = handlers()
    render(
      <BenchCoach
        problems={[{ kind: 'tipped', vessel: 'cupA' }]}
        spilled={false}
        {...names}
        {...h}
      />,
    )
    expect(screen.getByText(/Cup A is tipped over/)).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coach-standup-cupA'))
    expect(h.onStandUp).toHaveBeenCalledWith('cupA')
    expect(screen.queryByTestId('coach-restart')).toBeNull()
  })

  it('says a spill happened and wipes it', () => {
    const h = handlers()
    render(<BenchCoach problems={[]} spilled {...names} {...h} />)
    expect(screen.getByText(/spilled on the table/)).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coach-wipe'))
    expect(h.onWipe).toHaveBeenCalled()
  })

  it('says too much was poured, with the amounts, and offers to start the step again', () => {
    const h = handlers()
    render(
      <BenchCoach
        problems={[{ kind: 'too_much', vessel: 'cupA', liquid: 'water', ml: 240, max: 200 }]}
        spilled={false}
        {...names}
        {...h}
      />,
    )
    expect(screen.getByText(/Cup A has too much water \(240 mL/)).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coach-restart'))
    expect(h.onRestart).toHaveBeenCalled()
  })

  it('calls onWrong when a new problem appears, not on first show or when one clears', () => {
    const onWrong = vi.fn()
    const tipped = { kind: 'tipped', vessel: 'cupA' } as const
    const h = handlers()
    const { rerender } = render(
      <BenchCoach problems={[tipped]} spilled={false} onWrong={onWrong} {...names} {...h} />,
    )
    expect(onWrong).not.toHaveBeenCalled() // already wrong when it first showed
    rerender(<BenchCoach problems={[]} spilled={false} onWrong={onWrong} {...names} {...h} />)
    expect(onWrong).not.toHaveBeenCalled() // fixed
    rerender(<BenchCoach problems={[]} spilled onWrong={onWrong} {...names} {...h} />)
    expect(onWrong).toHaveBeenCalledTimes(1) // a spill
    rerender(<BenchCoach problems={[tipped]} spilled onWrong={onWrong} {...names} {...h} />)
    expect(onWrong).toHaveBeenCalledTimes(2) // and a tipped cup
  })
})
