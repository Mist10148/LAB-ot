import { lazy, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, useParams, useSearchParams } from 'react-router'
import { AppLayout } from './AppLayout'
import { lazyRetry } from './lazyRetry'
import { RouteError } from './RouteError'
import { NotFoundCard } from '@/components/NotFoundCard'
import { HomePage } from '@/pages/HomePage'
import { SettingsPage } from '@/pages/SettingsPage'
import { LessonsPage } from '@/pages/LessonsPage'
import { LessonStartPage } from '@/pages/LessonStartPage'
import { JoinPage } from '@/pages/JoinPage'
import { KitGuidePage } from '@/pages/KitGuidePage'
import { flags } from '@/lib/flags'
import { legacyPaperRedirect } from '@/features/paper/lessons'

// Heavy pages (camera/ONNX, three.js, charts) are code-split.
// The summary is the only eager-route user of the animation library: lazy keeps it off start-up.
const SummaryPage = lazy(
  lazyRetry(() => import('@/pages/SummaryPage').then((m) => ({ default: m.SummaryPage }))),
)
const FinderPage = lazy(
  lazyRetry(() => import('@/pages/FinderPage').then((m) => ({ default: m.FinderPage }))),
)
const PlayerPage = lazy(
  lazyRetry(() => import('@/pages/PlayerPage').then((m) => ({ default: m.PlayerPage }))),
)
const MissionsPage = lazy(
  lazyRetry(() => import('@/pages/MissionsPage').then((m) => ({ default: m.MissionsPage }))),
)
const BadgesPage = lazy(
  lazyRetry(() => import('@/pages/BadgesPage').then((m) => ({ default: m.BadgesPage }))),
)
const BugHuntPage = lazy(
  lazyRetry(() => import('@/pages/BugHuntPage').then((m) => ({ default: m.BugHuntPage }))),
)
const GamesPage = lazy(
  lazyRetry(() => import('@/pages/GamesPage').then((m) => ({ default: m.GamesPage }))),
)
const KitChallengePage = lazy(
  lazyRetry(() =>
    import('@/pages/KitChallengePage').then((m) => ({ default: m.KitChallengePage })),
  ),
)
// The journal Lab Book (P8-301) in builds with VITE_FEATURE_LAB_JOURNAL on; today's page
// otherwise. Only the chosen one is in the build's chunks.
const LabBookPage = lazy(
  lazyRetry(() =>
    flags.labJournal
      ? import('@/features/labbook/journal/LabJournal').then((m) => ({ default: m.LabJournal }))
      : import('@/pages/LabBookPage').then((m) => ({ default: m.LabBookPage })),
  ),
)
const DetectionCorrectionsPage = lazy(
  lazyRetry(() =>
    import('@/pages/DetectionCorrectionsPage').then((m) => ({
      default: m.DetectionCorrectionsPage,
    })),
  ),
)
// The hidden Demo list (P8-214): lazy, so it costs nothing for everyone else.
const DemoPage = lazy(
  lazyRetry(() => import('@/pages/DemoPage').then((m) => ({ default: m.DemoPage }))),
)
const BuilderPage = lazy(
  lazyRetry(() => import('@/pages/BuilderPage').then((m) => ({ default: m.BuilderPage }))),
)
// Sandbox mode (P8-63–79, on by default since P8-114): compared with the raw env value like
// Paper Mode's panel in PlayerPage (the build plugin always defines it, B-168), so its
// pages, shelf data and matcher are dropped from the build while the flag is off.
const SANDBOX_ON = import.meta.env.VITE_FEATURE_SANDBOX === 'true'
const SandboxStartPage = SANDBOX_ON
  ? lazy(
      lazyRetry(() =>
        import('@/pages/SandboxStartPage').then((m) => ({ default: m.SandboxStartPage })),
      ),
    )
  : () => null
const SandboxPage = SANDBOX_ON
  ? lazy(lazyRetry(() => import('@/pages/SandboxPage').then((m) => ({ default: m.SandboxPage }))))
  : () => null
// The bench gallery exists in development builds only (P8-39): the bundler drops it.
const BenchGalleryPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/pages/dev/BenchGalleryPage').then((m) => ({ default: m.BenchGalleryPage })),
    )
  : () => null
// Synthetic training pictures (P8-141), development builds only as well.
const SynthPage = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/SynthPage').then((m) => ({ default: m.SynthPage })))
  : () => null

// The print page draws the mat's ArUco markers (the marker dictionary, about 30 kB):
// lazy, so the start-up bundle doesn't carry it.
const PrintPage = lazy(
  lazyRetry(() => import('@/pages/PrintPage').then((m) => ({ default: m.PrintPage }))),
)
// The welcome and sign-in page (P8-312): compared with the raw env value, so a build with
// VITE_FEATURE_WELCOME off has neither its routes nor its chunk.
const WELCOME_ON = import.meta.env.VITE_FEATURE_WELCOME === 'true'
const WelcomePage = WELCOME_ON
  ? lazy(lazyRetry(() => import('@/pages/WelcomePage').then((m) => ({ default: m.WelcomePage }))))
  : () => null

/** /signin and /signup: the welcome page's student form, keeping where to go next. */
function AuthRedirect({ mode }: { mode: 'in' | 'up' }) {
  const [params] = useSearchParams()
  const p = new URLSearchParams(params)
  if (!p.get('role')) p.set('role', 'student')
  p.set('mode', mode)
  return <Navigate to={`/welcome?${p}`} replace />
}

const TeacherPage = lazy(
  lazyRetry(() => import('@/pages/TeacherPage').then((m) => ({ default: m.TeacherPage }))),
)
// The Teacher area (P8-318): its own pages under /teacher/*, compared with the raw env value
// so a build with VITE_FEATURE_TEACHER_AREA off keeps today's Teacher page and no area chunk.
const TEACHER_AREA_ON = import.meta.env.VITE_FEATURE_TEACHER_AREA === 'true'
const TeacherArea = TEACHER_AREA_ON
  ? lazy(
      lazyRetry(() =>
        import('@/pages/teacher/TeacherArea').then((m) => ({ default: m.TeacherArea })),
      ),
    )
  : () => null

/** A new lesson gets a fresh start page: its mode and adult answer never carry over (P8-161). */
function LessonStartRoute() {
  const { lessonId = '' } = useParams()
  return <LessonStartPage key={lessonId} />
}

function LegacyPaperRedirect() {
  const { lessonId = '' } = useParams()
  return <Navigate to={legacyPaperRedirect(lessonId)} replace />
}

/** The old in-session Paper Mode page: Paper Mode now lives in the lesson's steps (P7-21). */
function PaperSessionRedirect() {
  const { sessionId = '' } = useParams()
  return <Navigate to={`/play/${sessionId}`} replace />
}

/**
 * Lazy pages share the one Suspense boundary around the outlet in AppLayout, so a click
 * keeps the old page on screen while the next one loads (no blank "…" in between).
 */
const page = (node: ReactNode) => node

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'finder', element: page(<FinderPage />) },
      { path: 'lessons', element: <LessonsPage /> },
      { path: 'lessons/:lessonId', element: <LessonStartRoute /> },
      { path: 'lessons/:lessonId/kit', element: <KitGuidePage /> },
      ...(flags.paperMode
        ? [
            // Old links: the lesson with Virtual picked (P5-14), and the same session's
            // player, where Paper Mode is offered at the steps that support it (P7-21).
            { path: 'lessons/:lessonId/paper', element: <LegacyPaperRedirect /> },
            { path: 'play/:sessionId/paper', element: <PaperSessionRedirect /> },
          ]
        : []),
      { path: 'play/:sessionId', element: page(<PlayerPage />) },
      { path: 'summary/:sessionId', element: page(<SummaryPage />) },
      ...(flags.challenge
        ? [
            { path: 'missions', element: page(<MissionsPage />) },
            { path: 'badges', element: page(<BadgesPage />) },
            { path: 'challenge/:lessonId/:challengeId', element: page(<BugHuntPage />) },
            { path: 'games', element: page(<GamesPage />) },
            { path: 'games/:gameId', element: page(<GamesPage />) },
            { path: 'kit', element: page(<KitChallengePage />) },
            { path: 'labbook', element: page(<LabBookPage />) },
            // The Lab Almanac became the Lab Book (P8-189): old links and bookmarks still work.
            { path: 'almanac', element: <Navigate to="/labbook" replace /> },
          ]
        : []),
      ...(SANDBOX_ON
        ? [
            { path: 'sandbox', element: page(<SandboxStartPage />) },
            { path: 'sandbox/:kind', element: page(<SandboxPage />) },
          ]
        : []),
      TEACHER_AREA_ON
        ? { path: 'teacher/*', element: page(<TeacherArea />) }
        : { path: 'teacher', element: page(<TeacherPage />) },
      ...(flags.lessonBuilder ? [{ path: 'builder', element: page(<BuilderPage />) }] : []),
      { path: 'settings', element: <SettingsPage /> },
      { path: 'settings/detection', element: page(<DetectionCorrectionsPage />) },
      { path: 'demo', element: page(<DemoPage />) },
      { path: 'join', element: <JoinPage /> },
      ...(WELCOME_ON
        ? [
            { path: 'welcome', element: page(<WelcomePage />) },
            { path: 'signin', element: <AuthRedirect mode="in" /> },
            { path: 'signup', element: <AuthRedirect mode="up" /> },
          ]
        : []),
      { path: 'print', element: page(<PrintPage />) },
      ...(import.meta.env.DEV
        ? [
            { path: 'dev/bench-gallery', element: page(<BenchGalleryPage />) },
            { path: 'dev/synth', element: page(<SynthPage />) },
          ]
        : []),
      { path: '*', element: <NotFoundCard /> },
    ],
  },
])
