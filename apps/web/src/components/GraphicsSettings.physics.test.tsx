import '@/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useCapabilities } from '@/lib/capabilities'
import { DEFAULT_GRAPHICS, useSettings } from '@/lib/settings'
import { GraphicsSettings } from './GraphicsSettings'

// The physics settings show only with VITE_FEATURE_PHYSICS on.
vi.mock('@/lib/flags', async (orig) => {
  const m = await orig<typeof import('@/lib/flags')>()
  return { flags: { ...m.flags, physics: true } }
})

describe('Model detail and physics style settings (P8-58)', () => {
  afterEach(() =>
    useSettings.setState({ graphics: DEFAULT_GRAPHICS, benchView: 'auto', deviceCheck: null }),
  )

  it('a preset sets the model detail', () => {
    render(<GraphicsSettings />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Quality' })).getByText('Medium'))
    expect(useSettings.getState().graphics).toMatchObject({ preset: 'medium', modelDetail: 'mid' })
  })

  it('model detail by hand switches the preset to Custom; High-poly brings real glass', () => {
    render(<GraphicsSettings />)
    const detail = screen.getByRole('group', { name: 'Model detail' })
    fireEvent.click(within(detail).getByText('High-poly (realistic)'))
    expect(useSettings.getState().graphics).toMatchObject({
      preset: 'custom',
      modelDetail: 'high',
      realisticGlass: true,
    })
  })

  it('physics style is always selectable and never changes the preset', () => {
    useSettings.setState({ graphics: { ...DEFAULT_GRAPHICS, preset: 'low', modelDetail: 'low' } })
    render(<GraphicsSettings />)
    const physics = screen.getByRole('group', { name: 'Physics style' })
    fireEvent.click(within(physics).getByText('Realistic'))
    expect(useSettings.getState().graphics).toMatchObject({ preset: 'low', physics: 'realistic' })
    fireEvent.click(within(physics).getByText('Quirky'))
    expect(useSettings.getState().graphics.physics).toBe('quirky')
  })

  it('says what Auto chose, and tests the device again on request', () => {
    useSettings.setState({
      deviceCheck: { v: 1, hintsKey: 'old', fps: { high: 60 }, at: 1 },
    })
    render(<GraphicsSettings />)
    expect(screen.getByTestId('bench-auto-chose')).toHaveTextContent(/Auto chose: .*-poly/)
    fireEvent.click(screen.getByRole('button', { name: 'Test my device again' }))
    expect(useSettings.getState().deviceCheck).toBeNull()
  })

  it('says why Realistic falls back on a device that cannot run it', () => {
    // A 3D view on a device with no WebAssembly: Realistic chosen by hand is unavailable.
    const wasm = globalThis.WebAssembly
    // @ts-expect-error -- simulate a browser without WebAssembly
    delete globalThis.WebAssembly
    try {
      useSettings.setState({
        benchView: '3d',
        graphics: { ...DEFAULT_GRAPHICS, physics: 'realistic' },
      })
      useCapabilities.setState({ webgl: true })
      render(<GraphicsSettings />)
      expect(screen.getByTestId('physics-notice')).toHaveTextContent(
        "This device can't run Realistic physics, so Quirky is used.",
      )
    } finally {
      globalThis.WebAssembly = wasm
    }
  })
})
