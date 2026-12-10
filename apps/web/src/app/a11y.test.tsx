// Accessibility smoke tests (P8-08): axe-core over the main pages in jsdom.
// jsdom has no layout, so colour-contrast is checked in the Playwright e2e run instead.
import 'fake-indexeddb/auto'
import { render, waitFor } from '@testing-library/react'
import axe from 'axe-core'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/i18n'
import { BadgesPage } from '@/pages/BadgesPage'
import { BuilderPage } from '@/pages/BuilderPage'
import { HomePage } from '@/pages/HomePage'
import { JoinPage } from '@/pages/JoinPage'
import { KitGuidePage } from '@/pages/KitGuidePage'
import { LessonsPage } from '@/pages/LessonsPage'
import { LessonStartPage } from '@/pages/LessonStartPage'
import { MissionsPage } from '@/pages/MissionsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { LabBookPage } from '@/pages/LabBookPage'
import { GamesPage } from '@/pages/GamesPage'
import { KitChallengePage } from '@/pages/KitChallengePage'
import { DetectionCorrectionsPage } from '@/pages/DetectionCorrectionsPage'
import { TeacherPage } from '@/pages/TeacherPage'
import { PlayerPage } from '@/pages/PlayerPage'
import { getLesson } from '@/content'
import { createSession, emptyProgress, type PlayerProgress } from '@/features/lesson/session'
import { saveSession } from '@/lib/db'

// The bench has its own tests and needs WebGL; the player only has to lay out around it.
vi.mock('@/features/virtual/Bench', () => ({ Bench: () => <div data-testid="bench" /> }))

/** A Virtual red-cabbage session past the kit check, for the player route. */
let playId = ''
beforeAll(async () => {
  const s = await createSession(getLesson('red-cabbage-ph')!, 'virtual', {
    groupName: 'A11y',
    classCode: '',
  })
  const state: PlayerProgress = {
    ...emptyProgress(),
    ...(s.state as PlayerProgress),
    kitReady: true,
  }
  await saveSession({ ...s, state })
  playId = s.id
})

const routes = [
  { path: '/', element: <HomePage /> },
  { path: '/lessons', element: <LessonsPage /> },
  { path: '/lessons/:lessonId', element: <LessonStartPage /> },
  { path: '/lessons/:lessonId/kit', element: <KitGuidePage /> },
  { path: '/missions', element: <MissionsPage /> },
  { path: '/badges', element: <BadgesPage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '/settings/detection', element: <DetectionCorrectionsPage /> },
  { path: '/join', element: <JoinPage /> },
  { path: '/builder', element: <BuilderPage /> },
  { path: '/games', element: <GamesPage /> },
  { path: '/games/:gameId', element: <GamesPage /> },
  { path: '/kit', element: <KitChallengePage /> },
  { path: '/labbook', element: <LabBookPage /> },
  { path: '/teacher', element: <TeacherPage /> },
  { path: '/play/:sessionId', element: <PlayerPage /> },
]

async function violations(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const { container } = render(<RouterProvider router={router} />)
  // Pages are lazy-loaded; under a full parallel run the first render can take a few seconds.
  await waitFor(() => expect(container.querySelector('h1')).not.toBeNull(), { timeout: 8000 })
  const res = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  })
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

describe('accessibility (axe)', () => {
  it.each([
    '/',
    '/lessons',
    '/lessons/red-cabbage-ph',
    '/lessons/red-cabbage-ph/kit',
    '/missions',
    '/badges',
    '/settings',
    '/settings/detection',
    '/join',
    '/builder',
    '/games',
    '/games/safe-or-not',
    '/games/colour-detective',
    '/games/never-mix',
    '/kit',
    '/labbook',
    '/lessons/magnet-properties',
    '/teacher',
  ])(
    '%s has no axe violations',
    async (path) => {
      expect(await violations(path)).toEqual([])
    },
    20_000,
  )

  it('/play/:sessionId has no axe violations', async () => {
    expect(await violations(`/play/${playId}`)).toEqual([])
    // The real player was checked, not a "session not found" card.
    expect(document.body.textContent).not.toContain("couldn't find this lesson session")
  }, 20_000)
})
