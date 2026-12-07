// P5-14: with the Paper Mode flag on, Paper Mode is reached from the Virtual lesson
// choice (not a lesson-level link), respects the teacher's assignment, and starts one
// Virtual session that opens in Paper Mode.
import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { useClassroom } from '@/features/classroom/store'
import type { Assignment } from '@/features/classroom/api'
import { useCapabilities } from '@/lib/capabilities'
import { db } from '@/lib/db'
import { LessonStartPage } from './LessonStartPage'

vi.mock('@/lib/flags', async (orig) => {
  const real = await orig<typeof import('@/lib/flags')>()
  return { flags: { ...real.flags, paperMode: true } }
})

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/lessons/:lessonId', element: <LessonStartPage /> },
      { path: '/play/:sessionId', element: <p>Player</p> },
      { path: '/play/:sessionId/paper', element: <p>Paper page</p> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const assignment = (allowedModes: Assignment['allowedModes']): Assignment => ({
  id: 'a1',
  classId: 'c1',
  lessonId: 'separating-mixtures',
  allowedModes,
  aiLanguage: 'en' as Assignment['aiLanguage'],
  hintLevel: 'guided' as Assignment['hintLevel'],
  allowVoice: true,
  opensAt: null,
  closesAt: null,
})

beforeEach(async () => {
  await db.sessions.clear()
  useCapabilities.setState({ checked: true, camera: true })
  useClassroom.setState({ assignments: [], classId: null })
})

describe('LessonStartPage and Paper Mode', () => {
  it('does not allow a shared invite to bypass an assignment that forbids Virtual', () => {
    useClassroom.setState({
      assignments: [{ ...assignment(['improvised']), lessonId: 'red-cabbage-ph' }],
      classId: null,
    })
    renderAt('/lessons/red-cabbage-ph?shared=join&helper=192.168.1.5&code=123456')
    expect(screen.queryByRole('button', { name: 'Join room' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Host a room' })).toBeNull()
  })

  it('has no lesson-level Paper Mode link; Paper appears only once Virtual is chosen', () => {
    renderAt('/lessons/separating-mixtures')
    expect(screen.queryByRole('link', { name: /Paper Mode/ })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: /in Virtual mode/ })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /^Virtual/ }))
    expect(screen.getByRole('radiogroup', { name: /in Virtual mode/ })).toBeInTheDocument()
  })

  it('starts one Virtual session and opens it in Paper Mode', async () => {
    const router = renderAt('/lessons/separating-mixtures')
    fireEvent.click(screen.getByRole('radio', { name: /^Virtual/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Draw the setup on paper/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('Paper page')).toBeInTheDocument()
    const sessions = await db.sessions.toArray()
    expect(sessions).toHaveLength(1)
    expect(sessions[0].mode).toBe('virtual')
    expect(router.state.location.pathname).toBe(`/play/${sessions[0].id}/paper`)
  })

  it('keeps the regular Virtual route: On screen starts the player', async () => {
    renderAt('/lessons/separating-mixtures')
    fireEvent.click(screen.getByRole('radio', { name: /^Virtual/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('Player')).toBeInTheDocument()
  })

  it('an old Paper Mode link (?paper=1) arrives with Virtual and Paper picked', () => {
    renderAt('/lessons/separating-mixtures?paper=1')
    expect(screen.getByRole('radio', { name: /^Virtual/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: /Draw the setup on paper/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('is not offered when the assignment does not allow Virtual', async () => {
    useClassroom.setState({ assignments: [assignment(['improvised'])], classId: null })
    renderAt('/lessons/separating-mixtures?paper=1')
    expect(screen.queryByRole('radio', { name: /^Virtual/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /Draw the setup on paper/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].mode).toBe('improvised')
    expect(await screen.findByText('Player')).toBeInTheDocument()
  })

  it('is not offered for lessons without Paper Mode support', () => {
    for (const id of ['red-cabbage-ph', 'simple-circuits']) {
      const { unmount } = render(
        <RouterProvider
          router={createMemoryRouter(
            [{ path: '/lessons/:lessonId', element: <LessonStartPage /> }],
            {
              initialEntries: [`/lessons/${id}?paper=1`],
            },
          )}
        />,
      )
      expect(screen.getByRole('radio', { name: /^Virtual/ })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      expect(screen.queryByRole('radio', { name: /Draw the setup on paper/ })).toBeNull()
      unmount()
    }
  })
})
