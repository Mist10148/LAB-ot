import { createBrowserRouter } from 'react-router'
import { AppLayout } from './AppLayout'
import { HomePage } from '@/pages/HomePage'
import { SettingsPage } from '@/pages/SettingsPage'
import { FinderPage } from '@/pages/FinderPage'
import { LessonsPage } from '@/pages/LessonsPage'
import { LessonStartPage } from '@/pages/LessonStartPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'finder', element: <FinderPage /> },
      { path: 'lessons', element: <LessonsPage /> },
      { path: 'lessons/:lessonId', element: <LessonStartPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
])
