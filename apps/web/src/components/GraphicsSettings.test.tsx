import '@/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { DEFAULT_GRAPHICS, useSettings } from '@/lib/settings'
import { GraphicsSettings } from './GraphicsSettings'

describe('Graphics settings (P8-20)', () => {
  afterEach(() => useSettings.setState({ graphics: DEFAULT_GRAPHICS, benchView: 'auto' }))

  it('shows what Auto chose and saves a preset', () => {
    render(<GraphicsSettings />)
    expect(screen.getByText(/^Auto chose: (Low|Medium|High)$/)).toBeInTheDocument()
    const quality = screen.getByRole('group', { name: 'Quality' })
    fireEvent.click(within(quality).getByRole('button', { name: 'Low' }))
    expect(useSettings.getState().graphics.preset).toBe('low')
    expect(screen.getByText(/compatibility mode/)).toBeInTheDocument()
  })

  it('saves the bench view', () => {
    render(<GraphicsSettings />)
    const view = screen.getByRole('group', { name: 'Bench view' })
    fireEvent.click(within(view).getByRole('button', { name: '2D' }))
    expect(useSettings.getState().benchView).toBe('2d')
  })

  it('switches to Custom when an advanced toggle changes, keeping the other values', () => {
    useSettings.setState({ graphics: { ...DEFAULT_GRAPHICS, preset: 'high' } })
    render(<GraphicsSettings />)
    fireEvent.click(screen.getByLabelText('Smooth edges (antialiasing)'))
    const g = useSettings.getState().graphics
    expect(g.preset).toBe('custom')
    expect(g.antialias).toBe(false)
    expect(g.realisticGlass).toBe(true)
    expect(screen.getByText(/Custom: you changed/)).toBeInTheDocument()
  })
})
