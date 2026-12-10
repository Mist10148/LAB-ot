import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import '@/i18n'
import { useAuth } from '@/lib/auth'
import { useSettings } from '@/lib/settings'
import { safeNext, WelcomeGate } from '@/features/welcome/WelcomeGate'

const backend = vi.hoisted(() => ({ configured: false }))
vi.mock('@/lib/backend', async (orig) => ({
  ...(await orig<typeof import('@/lib/backend')>()),
  get isSupabaseConfigured() {
    return backend.configured
  },
}))

// The welcome page's extras (forgot password) come with its flag.
vi.mock('@/lib/flags', async (orig) => {
  const m = await orig<typeof import('@/lib/flags')>()
  return { ...m, flags: { ...m.flags, welcome: true } }
})

const { WelcomePage, rolesOffered } = await import('./WelcomePage')

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <WelcomeGate />
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  backend.configured = false
  useSettings.setState({ welcome: undefined, privacyAccepted: false })
  useAuth.setState({
    ready: true,
    role: null,
    classId: null,
    userId: null,
    anonymous: false,
    email: null,
  })
})

describe('where to go next (P8-312)', () => {
  it('only ever goes to a page of this app', () => {
    expect(safeNext('/lessons')).toBe('/lessons')
    expect(safeNext('/teacher?x=1')).toBe('/teacher?x=1')
    expect(safeNext('//evil.example')).toBe('/')
    expect(safeNext('https://evil.example')).toBe('/')
    expect(safeNext('/welcome?role=student')).toBe('/')
    expect(safeNext(null, '/teacher')).toBe('/teacher')
  })
  it('offers only the class code with no backend', () => {
    expect(rolesOffered(false)).toEqual(['group'])
    expect(rolesOffered(true)).toEqual(['student', 'group', 'teacher'])
  })
})

describe('WelcomeGate', () => {
  it('sends a first start to the welcome page, keeping where it was going', () => {
    at('/lessons/red-cabbage-ph')
    expect(screen.getByTestId('welcome')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByTestId('where').textContent).toBe('/lessons/red-cabbage-ph')
    expect(useSettings.getState()).toMatchObject({ welcome: 'skipped', privacyAccepted: true })
  })
  it('never shows again once chosen, and never to someone signed in', () => {
    useSettings.setState({ welcome: 'done' })
    at('/lessons')
    expect(screen.getByTestId('where').textContent).toBe('/lessons')
    useSettings.setState({ welcome: undefined })
    useAuth.setState({ role: 'learner' })
    at('/badges')
    expect(screen.getAllByTestId('where').at(-1)!.textContent).toBe('/badges')
  })
})

describe('WelcomePage', () => {
  it('shows the language and privacy block, Start and, with no backend, only the class code', () => {
    at('/welcome')
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome to LAB-ot' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
    expect(screen.getByText(/No account needed/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join my class' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Student' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Teacher' })).toBeNull()
  })
  it('offers a student, a class group and a teacher with a backend', () => {
    backend.configured = true
    at('/welcome')
    for (const name of ['Join my class', 'Student', 'Teacher'])
      expect(screen.getByRole('button', { name })).toBeTruthy()
  })
  it('opens each way in with its own form, and Back returns', () => {
    backend.configured = true
    at('/welcome?role=student&mode=in')
    expect(screen.getByTestId('welcome-student')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Forgot password?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Teacher' }))
    expect(screen.getByText(/This is for teachers/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Join my class' }))
    expect(screen.getByTestId('welcome-group')).toBeTruthy()
  })
  it('a class code with no backend is kept on this phone and goes on', () => {
    at('/welcome?role=group&next=/missions')
    fireEvent.change(screen.getByPlaceholderText('K7P2QX'), { target: { value: 'k7p2qx' } })
    fireEvent.change(screen.getByPlaceholderText('Grupo 3'), { target: { value: 'Grupo 3' } })
    fireEvent.submit(screen.getByPlaceholderText('K7P2QX').closest('form')!)
    expect(useSettings.getState()).toMatchObject({
      classCode: 'K7P2QX',
      groupName: 'Grupo 3',
      welcome: 'done',
    })
    expect(screen.getByTestId('where').textContent).toBe('/missions')
  })
  it('a signed-in teacher goes straight on, to the Teacher page by default', () => {
    backend.configured = true
    useAuth.setState({ role: 'teacher' })
    useSettings.setState({ welcome: 'done' })
    at('/welcome?role=teacher')
    expect(screen.getByTestId('where').textContent).toBe('/teacher')
  })
})
