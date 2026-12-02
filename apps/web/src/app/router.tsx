import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter } from 'react-router'
import { AppLayout } from './AppLayout'
import { lazyRetry } from './lazyRetry'
import { RouteError } from './RouteError'
import { NotFoundCard } from '@/components/NotFoundCard'
import { HomePage } from '@/pages/HomePage'
import { SettingsPage } from '@/pages/SettingsPage'
import { LessonsPage } from '@/pages/LessonsPage'
import { LessonStartPage } from '@/pages/LessonStartPage'
import { SummaryPage } from '@/pages/SummaryPage'

// Heavy pages (camera/ONNX, three.js, charts) are code-split.
const FinderPage = lazy(lazyRetry(() => import('@/pages/FinderPage').then((m) => ({ default: m.FinderPage }))))
const PlayerPage = lazy(lazyRetry(() => import('@/pages/PlayerPage').then((m) => ({ default: m.PlayerPage }))))
const TeacherPage = lazy(lazyRetry(() => import('@/pages/TeacherPage').then((m) => ({ default: m.TeacherPage }))))

const page = (node: ReactNode) => <Suspense fallback={<p className="p-4 text-slate-500">…</p>}>{node}</Suspense>

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'finder', element: page(<FinderPage />) },
      { path: 'lessons', element: <LessonsPage /> },
      { path: 'lessons/:lessonId', element: <LessonStartPage /> },
      { path: 'play/:sessionId', element: page(<PlayerPage />) },
      { path: 'summary/:sessionId', element: <SummaryPage /> },
      { path: 'teacher', element: page(<TeacherPage />) },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundCard /> },
    ],
  },
])
