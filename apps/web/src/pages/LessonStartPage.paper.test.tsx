// P5-14, P7-21: with the Paper Mode flag on, the lesson page only mentions Paper Mode
// under Virtual (it is offered at the steps whose setup can be drawn, inside the lesson),
// respects the teacher's assignment, and always starts the lesson player.
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  it('offers the selected lesson mat only for a Virtual marker-compatible bench', () => {
    const { unmount } = render(
      <RouterProvider
        router={createMemoryRouter([{ path: '/lessons/:lessonId', element: <LessonStartPage /> }], {
          initialEntries: ['/lessons/baking-soda-balloon'],
        })}
      />,
    )
    expect(screen.queryByRole('link', { name: /Print this lesson.s AR mat/ })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /^Virtual/ }))
    expect(screen.getByRole('link', { name: /Print this lesson.s AR mat/ })).toHaveAttribute(
      'href',
      '/print?lesson=baking-soda-balloon',
    )
    unmount()
    const redCabbage = renderAt('/lessons/red-cabbage-ph?tier=virtual')
    expect(screen.getByRole('link', { name: /Print this lesson.s AR mat/ })).toHaveAttribute(
      'href',
      '/print?lesson=red-cabbage-ph',
    )
    redCabbage.dispose()
    // Remove the first rendered route before testing a lesson with no AR bench.
    cleanup()
    renderAt('/lessons/simple-circuits?tier=virtual')
    expect(screen.queryByRole('link', { name: /Print this lesson.s AR mat/ })).toBeNull()
  })
  it('does not allow a shared invite to bypass an assignment that forbids Virtual', () => {
    useClassroom.setState({
      assignments: [{ ...assignment(['improvised']), lessonId: 'red-cabbage-ph' }],
      classId: null,
    })
    renderAt('/lessons/red-cabbage-ph?shared=join&helper=192.168.1.5&code=123456')
    expect(screen.queryByRole('button', { name: 'Join room' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Host a room' })).toBeNull()
  })

  it('has no lesson-level Paper Mode link or choice; Virtual only mentions it', () => {
    renderAt('/lessons/separating-mixtures')
    expect(screen.queryByRole('link', { name: /Paper Mode/ })).toBeNull()
    expect(screen.queryByText(/draw some setups on paper/)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /^Virtual/ }))
    expect(screen.getByText(/draw some setups on paper/)).toBeInTheDocument()
    // The students never pick paper or a setup step here (P7-21).
    expect(screen.queryByRole('radio', { name: /on paper/ })).toBeNull()
  })

  it('starts one Virtual session in the lesson player, never a separate Paper page', async () => {
    const router = renderAt('/lessons/separating-mixtures')
    fireEvent.click(screen.getByRole('radio', { name: /^Virtual/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('Player')).toBeInTheDocument()
    const sessions = await db.sessions.toArray()
    expect(sessions).toHaveLength(1)
    expect(sessions[0].mode).toBe('virtual')
    expect(router.state.location.pathname).toBe(`/play/${sessions[0].id}`)
  })

  it('an old Paper Mode link (?paper=1) arrives with Virtual picked', () => {
    renderAt('/lessons/separating-mixtures?paper=1')
    expect(screen.getByRole('radio', { name: /^Virtual/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/draw some setups on paper/)).toBeInTheDocument()
  })

  it('is not mentioned when the assignment does not allow Virtual', async () => {
    useClassroom.setState({ assignments: [assignment(['improvised'])], classId: null })
    renderAt('/lessons/separating-mixtures?paper=1')
    expect(screen.queryByRole('radio', { name: /^Virtual/ })).toBeNull()
    expect(screen.queryByText(/draw some setups on paper/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].mode).toBe('improvised')
    expect(await screen.findByText('Player')).toBeInTheDocument()
  })

  it('is not mentioned for lessons without Paper Mode support', () => {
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
      expect(screen.queryByText(/draw some setups on paper/)).toBeNull()
      unmount()
    }
  })
})
