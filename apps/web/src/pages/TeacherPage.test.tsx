import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/i18n'
import { db, type SessionRecord } from '@/lib/db'
import { useAuth } from '@/lib/auth'
import { teacherView } from '@/features/dashboard/teacherView'
import type { ClassDashboard } from '@/features/classroom/useClassDashboard'

// The page reads `isSupabaseConfigured` once per render; flip it per test.
const env = vi.hoisted(() => ({
  backend: true,
  classes: [] as object[],
  dash: { sessions: [], events: [], loading: false, error: null, live: false } as ClassDashboard,
}))
// The welcome flag (on by default since P8-331) changes where sign-in goes; tests pick it.
const flagState = vi.hoisted(() => ({ welcome: false }))
vi.mock('@/lib/flags', async (orig) => {
  const m = await orig<typeof import('@/lib/flags')>()
  return {
    ...m,
    flags: new Proxy(m.flags, {
      get: (t, k) => (k === 'welcome' ? flagState.welcome : t[k as keyof typeof t]),
    }),
  }
})
vi.mock('@/lib/backend', () => ({
  get isSupabaseConfigured() {
    return env.backend
  },
  loadSupabase: async () => null,
  functionsUrl: () => null,
}))
vi.mock('@/lib/supabase', () => ({
  supabase: null,
  get isSupabaseConfigured() {
    return env.backend
  },
  functionsUrl: () => null,
  getAccessToken: async () => null,
}))
vi.mock('@/features/classroom/api', () => ({
  listClasses: async () => env.classes,
  listAssignments: async () => [],
  listGoals: async () => [],
  goalProgress: async () => [],
  createClass: async () => ({}),
  createAssignment: async () => ({}),
  createGoal: async () => ({}),
  deleteAssignment: async () => {},
  setJoinOpen: async () => {},
  fetchSessionEvents: async () => [],
}))
vi.mock('@/features/classroom/useClassDashboard', async (orig) => ({
  ...(await orig<object>()),
  useClassDashboard: () => env.dash,
}))

const { TeacherPage } = await import('./TeacherPage')

const session = (id: string, extra: Partial<SessionRecord> = {}): SessionRecord => ({
  id,
  lessonId: 'red-cabbage-ph',
  mode: 'virtual',
  groupName: `Group ${id}`,
  classCode: null,
  status: 'in_progress',
  currentStepId: null,
  flag: null,
  startedAt: 0,
  updatedAt: 1,
  completedAt: null,
  state: null,
  score: null,
  ...extra,
})

const show = () =>
  render(
    <MemoryRouter>
      <TeacherPage />
    </MemoryRouter>,
  )

describe('teacherView (P8-223)', () => {
  it('picks one state from the backend, the role and the class', () => {
    expect(teacherView({ backend: false, role: 'teacher', classId: 'c' })).toBe('A')
    expect(teacherView({ backend: true, role: null, classId: null })).toBe('B')
    expect(teacherView({ backend: true, role: 'group', classId: null })).toBe('B')
    expect(teacherView({ backend: true, role: 'learner', classId: null })).toBe('C')
    expect(teacherView({ backend: true, role: 'teacher', classId: null })).toBe('D')
    expect(teacherView({ backend: true, role: 'teacher', classId: 'c' })).toBe('E')
  })
})

describe('Teacher page states (P8-224 to P8-227)', () => {
  beforeEach(async () => {
    flagState.welcome = false
    env.backend = true
    env.classes = []
    env.dash = { sessions: [], events: [], loading: false, error: null, live: false }
    useAuth.setState({ role: null, email: null })
    await db.sessions.clear()
    await db.events.clear()
  })
  afterEach(() => {
    expect(document.body.textContent).not.toMatch(/supabase/i)
  })

  it('A: no server, this phone only, with whose data the export holds', async () => {
    env.backend = false
    await db.sessions.put(session('g1'))
    show()
    expect(screen.getByText(/Sessions saved on this phone/)).toBeInTheDocument()
    expect(await screen.findByText('Group g1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: "Export this phone's CSV" })).toBeEnabled()
    expect(screen.queryByText('Teacher sign-in')).toBeNull()
  })

  it('B: sign-in first, this phone below it, collapsed when empty', async () => {
    const { container } = show()
    expect(await screen.findByText('Teacher sign-in')).toBeInTheDocument()
    const section = container.querySelector('[data-on-this-phone]') as HTMLDetailsElement
    expect(section).not.toBeNull()
    expect(section.open).toBe(false)
    expect(section.querySelector('summary')).toHaveTextContent('On this device')
    // The sign-in card comes before the phone section.
    const signIn = screen.getByText('Teacher sign-in')
    expect(signIn.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('B with the welcome page on: one sign-in link to it, back to the Teacher page', async () => {
    flagState.welcome = true
    show()
    expect(await screen.findByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/welcome?role=teacher&next=/teacher',
    )
    expect(screen.queryByText('Teacher sign-in')).toBeNull()
  })

  it('B: starts collapsed even with sessions; opened, it lists them but never demo-path runs', async () => {
    await db.sessions.bulkPut([session('g1'), session('demo-abc', { demo: true })])
    const { container } = show()
    const section = container.querySelector('[data-on-this-phone]') as HTMLDetailsElement
    await waitFor(() => expect(section.querySelector('summary')).toHaveTextContent('1'))
    expect(section.open).toBe(false)
    expect(screen.queryByText('Group g1')).toBeNull()
    fireEvent.click(section.querySelector('summary')!)
    expect(await screen.findByText('Group g1')).toBeInTheDocument()
    expect(screen.queryByText('Group demo-abc')).toBeNull()
  })

  it('clears only demo sessions, after a confirm', async () => {
    env.backend = false
    await db.sessions.bulkPut([session('real'), session('fake', { demo: true })])
    show()
    expect(await screen.findByText('Group fake')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear demo sessions' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('Real group sessions stay')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await db.sessions.count()).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Clear demo sessions' }))
    const confirm = screen.getAllByRole('button', { name: 'Clear demo sessions' })
    fireEvent.click(confirm[0])
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect(await db.sessions.get('real')).toBeTruthy()
  })

  it('C: a learner sees only the pointer to Settings', async () => {
    useAuth.setState({ role: 'learner', email: null })
    await db.sessions.put(session('g1'))
    show()
    expect(screen.getByRole('link', { name: /account/i })).toBeInTheDocument()
    expect(screen.queryByText('Group g1')).toBeNull()
    expect(screen.queryByText('On this device')).toBeNull()
    expect(screen.queryByText(/Sessions saved on this device/)).toBeNull()
    expect(screen.queryByText(/Sessions saved on this phone/)).toBeNull()
  })

  it('D: a teacher with no class gets the first step and no phone data', async () => {
    useAuth.setState({ role: 'teacher', email: 't@school.test' })
    await db.sessions.put(session('g1'))
    show()
    expect(await screen.findByText(/Create your first class/)).toBeInTheDocument()
    expect(screen.queryByText('Group g1')).toBeNull()
    expect(screen.queryByRole('button', { name: /Load demo data/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Clear demo sessions/ })).toBeNull()
  })
})

describe('Teacher page state E (P8-225)', () => {
  beforeEach(async () => {
    flagState.welcome = false
    env.backend = true
    env.classes = [{ id: 'c1', name: '7-Rizal', gradeLevel: 7, joinCode: 'ABC123', joinOpen: true }]
    useAuth.setState({ role: 'teacher', email: 't@school.test' })
    await db.sessions.clear()
    await db.sessions.put(session('local'))
  })
  afterEach(() => {
    expect(document.body.textContent).not.toMatch(/supabase/i)
  })

  it('shows the class live, never this phone, with a class export', async () => {
    env.dash = { sessions: [session('srv')], events: [], loading: false, error: null, live: true }
    show()
    expect(await screen.findByText('Group srv')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export class CSV' })).toBeEnabled()
    expect(screen.queryByText('Group local')).toBeNull()
    expect(screen.queryByRole('button', { name: /Load demo data/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Clear demo sessions/ })).toBeNull()
    // This phone's tools sit below the class, folded away.
    const section = document.querySelector('[data-on-this-phone]') as HTMLDetailsElement
    expect(section).not.toBeNull()
    expect(section.open).toBe(false)
  })

  it('lists a safety-flagged group under Safety alerts', async () => {
    env.dash = {
      sessions: [session('srv', { flag: 'safety' } as Partial<SessionRecord>)],
      events: [],
      loading: false,
      error: null,
      live: true,
    }
    const { container } = show()
    expect(await screen.findByText('Safety alerts')).toBeInTheDocument()
    const alerts = container.querySelector('[data-safety-alerts]') as HTMLElement
    expect(alerts).toHaveTextContent('Group srv')
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('says it is loading instead of falling back to this phone', async () => {
    env.dash = { sessions: [], events: [], loading: true, error: null, live: false }
    show()
    expect(await screen.findByText('Loading the class…')).toBeInTheDocument()
    expect(screen.queryByText('Group local')).toBeNull()
  })
})
