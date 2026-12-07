import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import axe from 'axe-core'
import '@/i18n'
import { useCapabilities } from '@/lib/capabilities'
import { useSettings } from '@/lib/settings'
import { useFinderStore } from '@/features/finder/store'
import { db } from '@/lib/db'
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
    fireEvent.click(screen.getByRole('button', { name: /Pour into Cup A/ }))
    fireEvent.click(within(sources).getByRole('radio', { name: /Vinegar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Cup A/ }))
    expect(screen.getAllByText(/pink-red/i).length).toBeGreaterThan(0)
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    })
    expect(violations).toEqual([])
    // axe walks the whole page: allow for a busy test run.
  }, 30_000)

  // Many renders: under a full parallel run it took over the default 5 s (B-166).
  it(
    'shows the guide once it can tell what the student is doing, and lets them dismiss it',
    { timeout: 15_000 },
    async () => {
      sessionStorage.clear()
      renderAt('/sandbox/virtual')
      fireEvent.click(screen.getByRole('button', { name: 'Yes, an adult is here' }))
      put('Clear plastic cup')
      put('Clear plastic cup')
      put('Red cabbage extract')
      put('Vinegar')
      put('Baking soda solution')
      await screen.findByTestId('bench-2d')
      const pour = (source: RegExp, cup: string) => {
        fireEvent.click(within(screen.getByRole('radiogroup')).getByRole('radio', { name: source }))
        fireEvent.click(screen.getByRole('button', { name: new RegExp(`Pour into Cup ${cup}`) }))
      }
      pour(/Red cabbage extract/, 'A')
      // One pour is never enough to guess.
      expect(screen.queryByText(/It looks like you're trying/)).toBeNull()
      pour(/Vinegar/, 'A')
      pour(/Red cabbage extract/, 'B')
      pour(/Baking soda solution/, 'B')
      const guide = screen.getByRole('complementary', {
        name: /It looks like you're trying: Natural pH indicator/,
      })
      fireEvent.click(within(guide).getByRole('button', { name: 'Next step' }))
      expect(guide).toHaveTextContent(/in a cup with Red cabbage extract/)
      expect(within(guide).getByRole('link', { name: 'Start the guided lesson' })).toHaveAttribute(
        'href',
        '/lessons/red-cabbage-ph',
      )
      expect(screen.getByText(/Found: Natural pH indicator/)).toBeInTheDocument()
      // Saved like a lesson session, with an event per material and the found experiment.
      await waitFor(async () => {
        const saved = await db.sessions.where('lessonId').equals('sandbox').toArray()
        expect(saved.at(-1)?.mode).toBe('virtual')
        const events = await db.events.where('sessionId').equals(saved.at(-1)!.id).toArray()
        expect(events.some((e) => e.type === 'sandbox_found')).toBe(true)
        expect(events.filter((e) => e.type === 'sandbox_explored').length).toBeGreaterThan(1)
      })
      fireEvent.click(within(guide).getByRole('button', { name: "Don't ask again" }))
      expect(screen.queryByText(/It looks like you're trying/)).toBeNull()
      expect(sessionStorage.getItem('sinag-sandbox-guide-off')).toBe('1')
    },
  )

  it('blocks bleach going into a cup of vinegar, with the reason', async () => {
    renderAt('/sandbox/virtual')
    put('Clear plastic cup')
    put('Vinegar')
    put('Bleach (Zonrox, Clorox)')
    await screen.findByTestId('bench-2d')
    const sources = screen.getByRole('radiogroup')
    fireEvent.click(within(sources).getByRole('radio', { name: /Vinegar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Cup A/ }))
    fireEvent.click(within(sources).getByRole('radio', { name: /Bleach/ }))
    fireEvent.click(screen.getByRole('button', { name: /Pour into Cup A/ }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Stop: never mix these')
    expect(alert).toHaveTextContent(/chlorine gas/)
    expect(alert).toHaveTextContent('LAB-ot did not pour it.')
  })

  it('keeps extract greyed out when no adult is with a student alone', () => {
    renderAt('/sandbox/virtual')
    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(
      screen.getByRole('button', { name: 'Put Red cabbage extract on the bench' }),
    ).toBeDisabled()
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

describe('Real-lab sandbox page (P8-69)', () => {
  beforeEach(() => {
    localStorage.clear()
    useFinderStore.setState({ added: [], removed: [], nearby: [] })
  })

  it('reports pours by hand and says what the lesson data expects, never what it saw', () => {
    useFinderStore.setState({ added: ['red_cabbage', 'vinegar'] })
    renderAt('/sandbox/real')
    fireEvent.click(screen.getByRole('button', { name: 'Yes, an adult is here' }))
    expect(screen.getByText(/Explored:/)).toHaveTextContent('Red cabbage')
    const poured = screen.getByRole('combobox', { name: 'I poured' })
    fireEvent.change(poured, { target: { value: 'cabbage_extract' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record it' }))
    // The extract alone is a lesson reaction too: it shows purple.
    expect(screen.getByText(/this usually turns Purple/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'The same' }))
    fireEvent.change(poured, { target: { value: 'vinegar' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record it' }))
    expect(
      screen.getByText(/From the lesson data, this usually turns Pink-red/i),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'The same' }))
    expect(screen.queryByText(/From the lesson data/)).toBeNull()
    expect(screen.getByText(/never claims to have seen/)).toBeInTheDocument()
  })

  it('gives a stop warning before a report of bleach going into vinegar', () => {
    useFinderStore.setState({ added: ['vinegar'], nearby: ['bleach'] })
    renderAt('/sandbox/real')
    const poured = screen.getByRole('combobox', { name: 'I poured' })
    fireEvent.change(poured, { target: { value: 'vinegar' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record it' }))
    fireEvent.change(poured, { target: { value: 'hazard_bleach' } })
    const alerts = screen.getAllByRole('alert')
    expect(alerts.some((a) => /Stop: never mix these/.test(a.textContent ?? ''))).toBe(true)
    expect(screen.getByRole('button', { name: 'Record it' })).toBeDisabled()
  })
})

describe('Mixed sandbox page (P8-70)', () => {
  beforeEach(() => {
    localStorage.clear()
    useCapabilities.setState({ webgl: false })
    useSettings.setState({ benchView: '2d' })
    useFinderStore.setState({ added: ['vinegar'], removed: [], nearby: [] })
  })

  it('marks what the group has for real on the shelf and logs a real pour onto the bench', () => {
    renderAt('/sandbox/mixed')
    const vinegarRow = screen
      .getByRole('button', { name: 'Put Vinegar on the bench' })
      .closest('li')!
    expect(within(vinegarRow).getByText('You have this')).toBeInTheDocument()
    const calamansiRow = screen
      .getByRole('button', { name: 'Put Calamansi juice on the bench' })
      .closest('li')!
    expect(within(calamansiRow).queryByText('You have this')).toBeNull()
    put('Clear plastic cup')
    fireEvent.change(screen.getByRole('combobox', { name: 'I poured' }), {
      target: { value: 'vinegar' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Record it' }))
    expect(screen.getByText(/Saved\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take Vinegar off the bench' })).toBeInTheDocument()
  })
})
