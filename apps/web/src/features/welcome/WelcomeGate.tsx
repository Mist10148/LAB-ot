/**
 * In builds with VITE_FEATURE_WELCOME (P8-312): the first start goes to the welcome page,
 * and comes back to where it was going afterwards. Never again once a way in was chosen
 * or skipped (`settings.welcome`), and never for someone already signed in (a learner, a
 * teacher or a class group). It replaces the first-run card in those builds.
 */
import type { ReactNode } from 'react'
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

/**
 * Where the welcome step sends this page: a `/welcome?next=…` path, `'wait'` while a
 * saved sign-in is still loading (show nothing yet, so a page never paints and then
 * jumps away), or `null` to show the page.
 */
export function useWelcomeRedirect(): string | 'wait' | null {
  const welcome = useSettings((s) => s.welcome)
  const signedIn = useAuth(isSignedIn)
  // With a backend, wait for the saved session: someone signed in never passes through.
  const ready = useAuth((a) => a.ready)
  const { pathname, search } = useLocation()
  if (welcome || signedIn || WELCOME_PATHS.test(pathname)) return null
  if (!ready) return 'wait'
  const here = pathname + search
  return here === '/' ? '/welcome' : `/welcome?next=${encodeURIComponent(here)}`
}

/** Renders the page, or goes to the welcome step first, before the page ever paints. */
export function WelcomeGate({ children = null }: { children?: ReactNode }) {
  const to = useWelcomeRedirect()
  if (to === 'wait') return null
  if (to) return <Navigate to={to} replace />
  return <>{children}</>
}
