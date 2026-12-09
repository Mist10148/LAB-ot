/**
 * In builds with VITE_FEATURE_WELCOME (P8-312): the first start goes to the welcome page,
 * and comes back to where it was going afterwards. Never again once a way in was chosen
 * or skipped (`settings.welcome`), and never for someone already signed in (a learner, a
 * teacher or a class group). It replaces the first-run card in those builds.
 */
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '@/lib/auth'
import { useSettings } from '@/lib/settings'

/** The pages that are the way in themselves. */
export const WELCOME_PATHS = /^\/(welcome|signin|signup)(\/|\?|#|$)/

export function isSignedIn(a: { role: string | null; classId: string | null }): boolean {
  return a.role === 'learner' || a.role === 'teacher' || !!a.classId
}

/** Where to go after the welcome page: a path in this app only, never another site. */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return fallback
  return WELCOME_PATHS.test(next) ? fallback : next
}

export function WelcomeGate() {
  const welcome = useSettings((s) => s.welcome)
  const signedIn = useAuth(isSignedIn)
  // With a backend, wait for the saved session: someone signed in never passes through.
  const ready = useAuth((a) => a.ready)
  const { pathname, search } = useLocation()
  if (!ready || welcome || signedIn || WELCOME_PATHS.test(pathname)) return null
  const here = pathname + search
  return (
    <Navigate
      to={here === '/' ? '/welcome' : `/welcome?next=${encodeURIComponent(here)}`}
      replace
    />
  )
}
