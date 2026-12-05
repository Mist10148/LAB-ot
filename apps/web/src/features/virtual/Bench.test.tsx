import '@/i18n'
import { act, render, screen } from '@testing-library/react'
import { useCapabilities } from '@/lib/capabilities'
import { DEFAULT_GRAPHICS, useSettings } from '@/lib/settings'
import { Bench } from './Bench'

const props = {
  cups: [{ id: 'A', label: 'A', color: 'rgb(1,1,1)', colorName: null }],
  sources: [{ id: 'vinegar', label: 'Vinegar' }],
  onPour: () => undefined,
  stepId: 's1',
  cameraOverlay: false,
  onCameraOverlayChange: () => undefined,
}

describe('Bench view choice (P8-15)', () => {
  afterEach(() => {
    useSettings.setState({ benchView: 'auto', graphics: DEFAULT_GRAPHICS })
    useCapabilities.setState({ webgl: true })
  })

  it('shows the 2D bench without WebGL 2 and hides the 2D/3D toggle', () => {
    useCapabilities.setState({ webgl: false })
    render(<Bench {...props} />)
    expect(screen.getByTestId('bench-2d')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Bench view' })).toBeNull()
  })

  it('shows 2D on the compatibility preset and lets the user switch', () => {
    useSettings.setState({ graphics: { ...DEFAULT_GRAPHICS, preset: 'low' } })
    render(<Bench {...props} />)
    expect(screen.getByTestId('bench-2d')).toBeInTheDocument()
    const toggle = screen.getByRole('group', { name: 'Bench view' })
    expect(toggle).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: '3D' }).click())
    expect(useSettings.getState().benchView).toBe('3d')
  })
})
