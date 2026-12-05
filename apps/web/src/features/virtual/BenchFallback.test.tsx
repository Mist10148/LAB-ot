import '@/i18n'
import { render, screen } from '@testing-library/react'
import { useCapabilities } from '@/lib/capabilities'
import { DEFAULT_GRAPHICS, useSettings } from '@/lib/settings'
import { vessel } from './fixtures.test-utils'
import { Bench, resetBenchFailure } from './Bench'

// The 3D bench fails to start (as when WebGL can't create a context).
vi.mock('./VirtualBench', () => ({
  VirtualBench: () => {
    throw new Error('Error creating WebGL context.')
  },
}))

const props = {
  vessels: [vessel('A')],
  sources: [{ id: 'vinegar', label: 'Vinegar' }],
  onPour: () => undefined,
  stepId: 's1',
  cameraOverlay: false,
  onCameraOverlayChange: () => undefined,
}

describe('runtime fallback to 2D (P8-16)', () => {
  beforeEach(() => {
    resetBenchFailure()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    useCapabilities.setState({ webgl: true })
    useSettings.setState({ benchView: '3d', graphics: DEFAULT_GRAPHICS })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    useSettings.setState({ benchView: 'auto' })
  })

  it('switches to the 2D bench with a notice when 3D fails', async () => {
    render(<Bench {...props} />)
    expect(await screen.findByTestId('bench-2d')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent("3D isn't available on this device")
    // The 2D/3D toggle is gone: 3D would only fail again.
    expect(screen.queryByRole('group', { name: 'Bench view' })).toBeNull()
  })

  it('stays in 2D for the rest of the session', async () => {
    const first = render(<Bench {...props} />)
    await screen.findByTestId('bench-2d')
    first.unmount()
    render(<Bench {...props} stepId="s2" />)
    expect(screen.getByTestId('bench-2d')).toBeInTheDocument()
  })
})
