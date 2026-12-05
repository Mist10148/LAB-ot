import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { ArPanel } from './ArPanel'

const handlers = () => ({
  onPlace: vi.fn(),
  onMoveTray: vi.fn(),
  onResetTray: vi.fn(),
  onExit: vi.fn(),
})

describe('AR panel (P8-24)', () => {
  it('while placing: Place here waits for a surface, and there is no Move tray', () => {
    const h = handlers()
    const { rerender } = render(<ArPanel placing surface={false} direct controls={null} {...h} />)
    expect(screen.getByRole('button', { name: 'Place here' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Move tray' })).toBeNull()
    rerender(<ArPanel placing surface direct controls={null} {...h} />)
    fireEvent.click(screen.getByRole('button', { name: 'Place here' }))
    expect(h.onPlace).toHaveBeenCalled()
  })

  it('once placed: Move tray, Reset and Exit, with the pour controls', () => {
    const h = handlers()
    render(
      <ArPanel placing={false} surface direct controls={<button>Pour into Cup A</button>} {...h} />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/Drag a bottle over a cup/)
    expect(screen.getByRole('button', { name: 'Pour into Cup A' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Move tray' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset size and turn' }))
    fireEvent.click(screen.getByRole('button', { name: 'Exit AR' }))
    expect(h.onMoveTray).toHaveBeenCalled()
    expect(h.onResetTray).toHaveBeenCalled()
    expect(h.onExit).toHaveBeenCalled()
  })

  it('Buttons only: the status line does not promise gestures', () => {
    render(<ArPanel placing={false} surface direct={false} controls={null} {...handlers()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Choose a liquid and a cup below.')
  })
})
