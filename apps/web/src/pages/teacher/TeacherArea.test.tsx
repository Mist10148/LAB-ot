import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import '@/i18n'
import { useAuth } from '@/lib/auth'
import type { ClassRow } from '@/features/classroom/api'

const backend = vi.hoisted(() => ({ configured: true }))
vi.mock('@/lib/backend', async (orig) => ({
  ...(await orig<typeof import('@/lib/backend')>()),
  get isSupabaseConfigured() {
    return backend.configured
  },
}))

const api = vi.hoisted(() => ({
  classes: [] as ClassRow[],
  setClassSettings: vi.fn(async () => undefined),
}))
vi.mock('@/features/classroom/api', async (orig) => ({
  ...(await orig<typeof import('@/features/classroom/api')>()),
  listClasses: async () => api.classes,
  listAssignments: async () => [],
  listGoals: async () => [],
  setClassSettings: api.setClassSettings,
}))
vi.mock('@/features/classroom/useClassDashboard', async (orig) => ({
  ...(await orig<typeof import('@/features/classroom/useClassDashboard')>()),
  useClassDashboard: () => ({ sessions: [], events: [], live: true, error: null }),
}))

const { TeacherArea, areaView, sections } = await import('./TeacherArea')

const CLASS: ClassRow = {
  id: 'c1',
  name: '7-Rizal',
  gradeLevel: 7,
  joinCode: 'K7P2QX',
  joinOpen: true,
  aiEnabled: true,
  defaultHintLevel: 'balanced',
}

const at = async (url: string) => {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/teacher/*" element={<TeacherArea />} />
        <Route path="*" element={<p data-testid="elsewhere" />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => undefined)
}

beforeEach(() => {
  backend.configured = true
  api.classes = []
  api.setClassSettings.mockClear()
  useAuth.setState({ ready: true, role: null, classId: null, userId: null, email: null })
})

describe('who sees what (P8-318)', () => {
  it('a teacher the area, a learner or class group the note, anyone else the landing', () => {
    expect(areaView({ role: 'teacher', classId: null })).toBe('teacher')
    expect(areaView({ role: 'learner', classId: null })).toBe('learner')
    expect(areaView({ role: 'group', classId: 'c1' })).toBe('group')
    expect(areaView({ role: 'group', classId: null })).toBe('guest')
    expect(areaView({ role: null, classId: null })).toBe('guest')
  })
  it('lists the builder only where the builder is on', () => {
    expect(sections(true).map((s) => s.path)).toContain('builder')
    expect(sections(false).map((s) => s.path)).not.toContain('builder')
  })
})

describe('TeacherArea', () => {
  it('signed out: the landing, with sign-in and the demo', async () => {
    await at('/teacher')
    expect(screen.getByTestId('teacher-landing')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sign in as teacher' }).getAttribute('href')).toBe(
      '/welcome?role=teacher&next=/teacher',
    )
    expect(screen.getByRole('link', { name: 'Try the demo dashboard' })).toBeTruthy()
  })
  it('signed out with no class server: no sign-in, and says why', async () => {
    backend.configured = false
    await at('/teacher')
    expect(screen.queryByRole('link', { name: 'Sign in as teacher' })).toBeNull()
    expect(screen.getByText(/no class server/)).toBeTruthy()
  })
  it('a page for teachers sends a guest back to the landing', async () => {
    await at('/teacher/results')
    expect(screen.getByTestId('teacher-landing')).toBeTruthy()
  })
  it('a learner sees the note and a way back', async () => {
    useAuth.setState({ role: 'learner' })
    await at('/teacher')
    expect(screen.getByTestId('teacher-area-note').textContent).toMatch(/learner account/)
  })
  it('a teacher lands on the overview, with the nav', async () => {
    useAuth.setState({ role: 'teacher' })
    api.classes = [CLASS]
    await at('/teacher')
    expect(screen.getByTestId('teacher-overview')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Teacher area' })).toBeTruthy()
    expect(screen.getByText('7-Rizal')).toBeTruthy()
  })
  it('a teacher with no class yet is sent to make one', async () => {
    useAuth.setState({ role: 'teacher' })
    await at('/teacher/overview')
    const overview = screen.getByTestId('teacher-overview')
    expect(overview.textContent).toMatch(/Make your first class|class/i)
    expect(within(overview).getByRole('link', { name: 'Classes' })).toBeTruthy()
  })
  it('class settings turn the AI off for the class', async () => {
    useAuth.setState({ role: 'teacher' })
    api.classes = [CLASS]
    await at('/teacher/settings')
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: /AI for this class/ }))
    })
    expect(api.setClassSettings).toHaveBeenCalledWith('c1', { aiEnabled: false })
  })
})
