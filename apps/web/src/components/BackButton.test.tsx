// P8-236: the Lab Book (and any page that uses it) can always go back.
import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { BackButton } from './BackButton'

const app = (entries: string[], index?: number) => (
  <MemoryRouter initialEntries={entries} initialIndex={index}>
    <Routes>
      <Route path="/lessons/x" element={<p>the lesson</p>} />
      <Route path="/labbook" element={<BackButton />} />
      <Route path="/" element={<p>home</p>} />
    </Routes>
  </MemoryRouter>
)

describe('BackButton (P8-236)', () => {
  it('returns to the page the person came from', () => {
    render(app(['/lessons/x', '/labbook'], 1))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('the lesson')).toBeInTheDocument()
  })

  it('goes Home when the page was opened directly', () => {
    render(app(['/labbook']))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('home')).toBeInTheDocument()
  })
})
