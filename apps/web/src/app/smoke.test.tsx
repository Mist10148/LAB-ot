import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/i18n'
import { HomePage } from '@/pages/HomePage'
import { LessonsPage } from '@/pages/LessonsPage'
import { LessonStartPage } from '@/pages/LessonStartPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useSettings } from '@/lib/settings'

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomePage /> },
      { path: '/lessons', element: <LessonsPage /> },
      { path: '/lessons/:lessonId', element: <LessonStartPage /> },
      { path: '/settings', element: <SettingsPage /> },
    ],
    { initialEntries: [path] },
  )
  return render(<RouterProvider router={router} />)
}

describe('page smoke tests', () => {
  it('home shows the finder call to action', () => {
    renderAt('/')
    expect(screen.getByText('What can we do with what we have?')).toBeInTheDocument()
  })

  it('lessons lists both bundled lessons', () => {
    renderAt('/lessons')
    expect(screen.getByText('Natural pH Indicator: Red Cabbage')).toBeInTheDocument()
    expect(screen.getByText('Baking Soda Balloon')).toBeInTheDocument()
  })

  it('lesson start offers virtual mode even without a camera', () => {
    renderAt('/lessons/red-cabbage-ph')
    expect(screen.getByRole('radio', { name: /Virtual/ })).toBeInTheDocument()
  })

  it('switching language translates the UI', () => {
    renderAt('/lessons')
    useSettings.getState().setLocale('fil')
    return screen.findByText('Mga Aralin')
  })

  it('settings renders language options', () => {
    renderAt('/settings')
    expect(screen.getAllByText('Filipino').length).toBeGreaterThan(0)
    expect(screen.queryByText('Hiligaynon')).toBeNull()
  })
})
