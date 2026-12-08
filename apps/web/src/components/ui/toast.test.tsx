import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import axe from 'axe-core'
import { toast, Toaster, TOAST_MS, useToasts } from './toast'

afterEach(() => {
  useToasts.setState({ toasts: [] })
  vi.useRealTimers()
})

const renderToaster = () =>
  render(
    <MemoryRouter>
      <Toaster />
    </MemoryRouter>,
  )

describe('Toaster (P8-179)', () => {
  it('reads a note out politely and closes it after six seconds', () => {
    vi.useFakeTimers()
    renderToaster()
    act(() => void toast('Hand mode is too slow on this phone'))
    expect(screen.getByRole('status')).toHaveTextContent('Hand mode is too slow')
    act(() => vi.advanceTimersByTime(TOAST_MS))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
  it('closes on the close button and follows its link', async () => {
    const { container } = renderToaster()
    act(() => void toast('New in your Lab Book: Beaker', { to: '/labbook', label: 'Open' }))
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/labbook')
    const res = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(/Beaker/)).toBeNull()
  })
  it('keeps at most three notes', () => {
    renderToaster()
    act(() => {
      for (const n of [1, 2, 3, 4]) toast(`note ${n}`)
    })
    expect(screen.queryByText('note 1')).toBeNull()
    expect(screen.getByText('note 4')).toBeInTheDocument()
  })
})
