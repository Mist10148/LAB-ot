import '@/i18n'
import { act, render, screen } from '@testing-library/react'
import { useCapabilities } from '@/lib/capabilities'
import { DEFAULT_GRAPHICS, useSettings } from '@/lib/settings'
import { vessel } from './fixtures.test-utils'
import { Bench } from './Bench'

const props = {
  vessels: [vessel('A')],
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

describe('engine events play once (B-139)', () => {
  const event = (seq: number) => ({
    vessel: 'A',
    source: 'vinegar',
    addedMl: 10,
    state: null,
    volumeMl: 10,
    effects: [],
    timing: { delayMs: 0, durationMs: 300, settleMs: 0 },
    seq,
  })
  afterEach(() => useCapabilities.setState({ webgl: true }))

  it('a bench that mounts after a pour does not replay it, and shows the next one', () => {
    useCapabilities.setState({ webgl: false })
    const { rerender } = render(<Bench {...props} event={event(3)} />)
    expect(screen.queryByTestId('pour-stream')).toBeNull()
    rerender(<Bench {...props} event={event(4)} />)
    expect(screen.getByTestId('pour-stream')).toBeInTheDocument()
  })
})
