import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/i18n'
import { db, type SessionRecord } from '@/lib/db'
import { useAuth } from '@/lib/auth'
import { ACCOUNT_SNOOZE_MS, useSettings } from '@/lib/settings'

// A backend is configured in these tests (the no-backend case is covered by e2e).
vi.mock('@/lib/backend', () => ({
  isSupabaseConfigured: true,
  loadSupabase: async () => null,
  functionsUrl: () => null,
}))
vi.mock('@/lib/supabase', () => ({
  supabase: null,
  isSupabaseConfigured: true,
  functionsUrl: () => null,
  getAccessToken: async () => null,
}))

const { SaveProgressCard } = await import('./SaveProgressCard')

const done: SessionRecord = {
  id: 'done-1',
  lessonId: 'red-cabbage-ph',
  mode: 'virtual',
  groupName: '',
  classCode: null,
  status: 'completed',
  currentStepId: null,
  flag: null,
  startedAt: 0,
  updatedAt: 1,
  completedAt: 1,
  state: null,
  score: null,
}

const show = () =>
  render(
    <MemoryRouter>
      <SaveProgressCard />
    </MemoryRouter>,
  )

describe('"Save your progress?" (P8-110)', () => {
  beforeEach(async () => {
    await db.sessions.clear()
    useSettings.setState({ accountPromptSnoozedUntil: null })
    useAuth.setState({ role: null, anonymous: false, userId: null })
  })

  it('is offered after the first finished lesson, with what is saved and the adult-help line', async () => {
    await db.sessions.put(done)
    show()
    expect(await screen.findByTestId('save-progress')).toBeInTheDocument()
    expect(screen.getByText(/under 18/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/settings?account=signup#account',
    )
  })

  it('"Not now" hides it for 7 days', async () => {
    await db.sessions.put(done)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(screen.queryByTestId('save-progress')).toBeNull())
    const until = useSettings.getState().accountPromptSnoozedUntil!
    expect(until - Date.now()).toBeGreaterThan(ACCOUNT_SNOOZE_MS - 5000)
  })

  it('is not offered before a finished lesson, nor to a learner who has an account', async () => {
    show()
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByTestId('save-progress')).toBeNull()
    await db.sessions.put(done)
    act(() => useAuth.setState({ role: 'learner', userId: 'u1' }))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByTestId('save-progress')).toBeNull()
  })
})
