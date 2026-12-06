import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import axe from 'axe-core'
import '@/i18n'
import { useCapabilities } from '@/lib/capabilities'
import { useSettings } from '@/lib/settings'
import { SandboxPage } from './SandboxPage'

function renderAt(path: string) {
  const router = createMemoryRouter([{ path: '/sandbox/:kind', element: <SandboxPage /> }], {
    initialEntries: [path],
  })
  return render(<RouterProvider router={router} />)
}

const put = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name: `Put ${name} on the bench` }))

describe('Virtual sandbox page (P8-67)', () => {
  beforeEach(() => {
    localStorage.clear()
    // jsdom has no WebGL: the 2D bench, as on a low-end phone.
    useCapabilities.setState({ webgl: false })
    useSettings.setState({ benchView: '2d' })
  })

  it('puts a cup, extract and vinegar on the bench; pours turn the cup pink-red', async () => {
    const { container } = renderAt('/sandbox/virtual')
    expect(screen.getByText('Your bench is empty.', { exact: false })).toBeInTheDocument()
    // A student alone is asked about an adult before the extract opens.
    fireEvent.click(screen.getByRole('button', { name: 'Yes, an adult is here' }))
    put('Clear plastic cup')
    put('Red cabbage extract')
    put('Vinegar')
    expect(await screen.findByTestId('bench-2d')).toBeInTheDocument()
    const sources = screen.getByRole('radiogroup')
    fireEvent.click(within(sources).getByRole('radio', { name: /Red cabbage extract/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Clear plastic cup A/ }))
    fireEvent.click(within(sources).getByRole('radio', { name: /Vinegar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Clear plastic cup A/ }))
    expect(screen.getAllByText(/pink-red/i).length).toBeGreaterThan(0)
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    })
    expect(violations).toEqual([])
  })

  it('blocks bleach going into a cup of vinegar, with the reason', async () => {
    renderAt('/sandbox/virtual')
    put('Clear plastic cup')
    put('Vinegar')
    put('Bleach (Zonrox, Clorox)')
    await screen.findByTestId('bench-2d')
    const sources = screen.getByRole('radiogroup')
    fireEvent.click(within(sources).getByRole('radio', { name: /Vinegar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Clear plastic cup A/ }))
    fireEvent.click(within(sources).getByRole('radio', { name: /Bleach/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Clear plastic cup A/ }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Stop: never mix these')
    expect(alert).toHaveTextContent(/chlorine gas/)
    expect(alert).toHaveTextContent('LAB-ot did not pour it.')
  })

  it('keeps extract greyed out when no adult is with a student alone', () => {
    renderAt('/sandbox/virtual')
    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.getByRole('button', { name: 'Put Red cabbage extract on the bench' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Put Vinegar on the bench' })).toBeEnabled()
  })

  it('opens a card for a material', () => {
    renderAt('/sandbox/virtual')
    fireEvent.click(screen.getByRole('button', { name: 'What is Vinegar?' }))
    expect(screen.getByRole('dialog', { name: 'What is Vinegar?' })).toBeInTheDocument()
  })

  it('says so for an unknown sandbox', () => {
    renderAt('/sandbox/nope')
    expect(screen.getByText(/That sandbox doesn't exist/)).toBeInTheDocument()
  })
})
