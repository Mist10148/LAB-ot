import 'fake-indexeddb/auto'
import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/i18n'
import { flags } from '@/lib/flags'
import { HomePage } from './HomePage'
import { LessonsPage } from './LessonsPage'
import { SandboxStartPage } from './SandboxStartPage'

const mutable = flags as { -readonly [K in keyof typeof flags]: (typeof flags)[K] }

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomePage /> },
      { path: '/lessons', element: <LessonsPage /> },
      { path: '/sandbox', element: <SandboxStartPage /> },
      { path: '/sandbox/:kind', element: <p>opened sandbox</p> },
      { path: '/lessons/:lessonId', element: <p>lesson start</p> },
    ],
    { initialEntries: [path] },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

describe('sandbox entry and picker (P8-68)', () => {
  const saved = { ...flags }
  afterEach(() => Object.assign(mutable, saved))

  it('shows no sandbox entry while the flag is off (the default)', () => {
    mutable.sandbox = false
    renderAt('/')
    expect(screen.queryByText('Sandbox: free play')).toBeNull()
  })

  it('shows a sandbox entry on Home and Lessons when the flag is on', () => {
    mutable.sandbox = true
    const home = renderAt('/')
    expect(screen.getByText('Sandbox: free play')).toBeInTheDocument()
    home.unmount()
    renderAt('/lessons')
    expect(screen.getByRole('link', { name: 'Sandbox' })).toHaveAttribute('href', '/sandbox')
  })

  it('picks a kind of sandbox and opens it', async () => {
    const { router } = renderAt('/sandbox')
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Virtual sandbox'),
      expect.stringContaining('Real-lab sandbox'),
      expect.stringContaining('Mixed sandbox'),
    ])
    fireEvent.click(screen.getByRole('radio', { name: /Real-lab sandbox/ }))
    expect(screen.getByRole('radio', { name: /Real-lab sandbox/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open the sandbox' }))
    expect(await screen.findByText('opened sandbox')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sandbox/real')
  })

  it('offers Paper Mode under Virtual only when its flag is on', () => {
    mutable.paperMode = false
    const off = renderAt('/sandbox')
    expect(screen.queryByText('Or draw it on paper')).toBeNull()
    off.unmount()
    mutable.paperMode = true
    renderAt('/sandbox')
    expect(screen.getByText('Or draw it on paper')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Paper Mode:/ })).toHaveAttribute(
      'href',
      '/lessons/separating-mixtures?paper=1',
    )
    fireEvent.click(screen.getByRole('radio', { name: /Mixed sandbox/ }))
    expect(screen.queryByText('Or draw it on paper')).toBeNull()
  })
})
