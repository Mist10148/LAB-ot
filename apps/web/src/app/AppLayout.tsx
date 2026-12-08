import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import {
  Award,
  Gamepad2,
  BookOpen,
  Home,
  Map,
  MoreHorizontal,
  Presentation,
  ScanSearch,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { OnlineBadge } from '@/components/OnlineBadge'
import { PrivacyNotice } from '@/components/PrivacyNotice'
import { Sheet } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/toast'
import { LabBookUnlocks } from '@/features/labbook/LabBookUnlocks'
import { useCapabilities } from '@/lib/capabilities'
import { flags } from '@/lib/flags'
import { useClassroom } from '@/features/classroom/store'
import { startAuth, useAuth } from '@/lib/auth'
import { startSync } from '@/lib/sync'
import { useApplyTheme } from '@/lib/theme'
import { useApplyUiTier } from '@/lib/ui-tier'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  key: string
  icon: LucideIcon
}

/** Every destination, in order. Challenge Mode pages disappear when the flag is off. */
const NAV: NavItem[] = [
  { to: '/', key: 'home', icon: Home },
  ...(flags.challenge ? [{ to: '/missions', key: 'missions', icon: Map }] : []),
  { to: '/finder', key: 'finder', icon: ScanSearch },
  { to: '/lessons', key: 'lessons', icon: BookOpen },
  ...(flags.challenge ? [{ to: '/badges', key: 'badges', icon: Award }] : []),
  ...(flags.challenge ? [{ to: '/games', key: 'games', icon: Gamepad2 }] : []),
  { to: '/teacher', key: 'teacher', icon: Presentation },
  { to: '/settings', key: 'settings', icon: Settings },
]

/** Phones show four tabs plus "More"; the rest live in a sheet. */
const PRIMARY = NAV.slice(0, 4)
const OVERFLOW = NAV.slice(4)

function Logo({ withName = true }: { withName?: boolean }) {
  const { t } = useTranslation()
  return (
    <NavLink to="/" className="flex items-center gap-2.5 rounded-xl" aria-label={t('app.name')}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sun-300 to-sun-500 shadow-soft">
        <img src="/favicon.svg" alt="" className="size-6" />
      </span>
      {withName && <span className="text-lg font-extrabold tracking-tight">{t('app.name')}</span>}
    </NavLink>
  )
}

function RailLink({ item, expanded }: { item: NavItem; expanded: boolean }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        cn(
          'group flex items-center rounded-2xl font-semibold transition-colors',
          expanded
            ? 'gap-3 px-3 py-2 text-sm'
            : 'flex-col justify-center gap-1 px-1 py-2 text-[11px]',
          isActive ? 'text-accent-ink' : 'text-ink-muted hover:bg-surface-2 hover:text-ink',
          isActive && expanded && 'bg-brand-50 dark:bg-surface-2',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'grid size-9 place-items-center rounded-xl transition-colors',
              isActive &&
                'bg-brand-600 text-white shadow-soft dark:bg-brand-400 dark:text-brand-950',
            )}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          <span className="text-center leading-tight">{t(`nav.${item.key}`)}</span>
        </>
      )}
    </NavLink>
  )
}

/**
 * Responsive shell:
 *  - phone (< 768 px): top bar + bottom tab bar (4 tabs + More)
 *  - tablet (768–1279 px): compact icon rail
 *  - desktop (≥ 1280 px): expanded rail with labels, wider content
 * The lesson player is immersive (no navigation) so the camera gets the room.
 */
export function AppLayout() {
  const { t } = useTranslation()
  const detect = useCapabilities((s) => s.detect)
  const { pathname } = useLocation()
  const immersive = pathname.startsWith('/play/')
  const [moreOpen, setMoreOpen] = useState(false)
  useApplyTheme()
  useApplyUiTier()

  useEffect(() => {
    void detect()
  }, [detect])
  useEffect(() => startSync(), [])
  useEffect(() => startAuth(), [])
  // Refresh the class's assignments and goal when the class changes or we come back online.
  const classId = useAuth((s) => s.classId)
  const authReady = useAuth((s) => s.ready)
  const cachedClassId = useClassroom((s) => s.classId)
  const refreshClass = useClassroom((s) => s.refresh)
  const clearClass = useClassroom((s) => s.clear)
  // Left or changed class (or signed out): drop the old class's assignments and goal.
  useEffect(() => {
    if (authReady && cachedClassId && cachedClassId !== classId) clearClass()
  }, [authReady, cachedClassId, classId, clearClass])
  useEffect(() => {
    if (!classId) return
    void refreshClass()
    const onWake = () => void refreshClass()
    window.addEventListener('online', onWake)
    window.addEventListener('focus', onWake)
    return () => {
      window.removeEventListener('online', onWake)
      window.removeEventListener('focus', onWake)
    }
  }, [classId, refreshClass])
  useEffect(() => {
    setMoreOpen(false)
    window.scrollTo({ top: 0 })
  }, [pathname])

  const overflowActive = OVERFLOW.some((i) => pathname.startsWith(i.to))

  return (
    <div className="min-h-dvh md:flex">
      <a
        href="#main"
        className="sr-only z-50 rounded-xl bg-brand-700 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t('nav.skip')}
      </a>

      {/* Tablet / desktop rail */}
      {!immersive && (
        <aside
          className="no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface/80 backdrop-blur md:flex md:w-24 xl:w-64"
          aria-label={t('nav.main')}
        >
          <div className="flex h-16 items-center justify-center px-3 xl:justify-start xl:px-5">
            <span className="xl:hidden">
              <Logo withName={false} />
            </span>
            <span className="hidden xl:block">
              <Logo />
            </span>
          </div>
          <nav className="flex-1 overflow-y-auto px-2 py-2 xl:px-3">
            <ul className="space-y-1">
              {NAV.map((item) => (
                <li key={item.to}>
                  <span className="block xl:hidden">
                    <RailLink item={item} expanded={false} />
                  </span>
                  <span className="hidden xl:block">
                    <RailLink item={item} expanded />
                  </span>
                </li>
              ))}
            </ul>
          </nav>
          <div className="hidden border-t border-line p-4 xl:block">
            <OnlineBadge />
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print pt-safe sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md phone-land:static">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 md:h-16 md:px-6">
            <span className={cn(!immersive && 'md:invisible')}>
              <Logo />
            </span>
            <div className="flex items-center gap-2">
              <OnlineBadge className={cn(!immersive && 'xl:hidden')} />
              <LanguageSwitcher />
            </div>
          </div>
        </header>

        <main
          id="main"
          className={cn(
            // A phone on its side has little height: the header scrolls away (P8-164).
            'mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-8 phone-land:py-3',
            !immersive && 'pb-28 md:pb-10',
          )}
        >
          <Outlet />
        </main>
      </div>

      <Toaster />
      {flags.challenge && <LabBookUnlocks />}

      {/* Phone bottom tab bar */}
      {!immersive && (
        <nav
          className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-md md:hidden"
          aria-label={t('nav.main')}
        >
          <ul className="grid grid-cols-5 px-1">
            {PRIMARY.map(({ to, key, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                      isActive ? 'text-accent-ink' : 'text-ink-soft',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          'grid h-8 w-14 place-items-center rounded-full transition-colors',
                          isActive && 'bg-brand-100 dark:bg-brand-900/60',
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                      </span>
                      {t(`nav.${key}`)}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
            <li>
              <button
                onClick={() => setMoreOpen(true)}
                aria-haspopup="dialog"
                className={cn(
                  'flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                  overflowActive ? 'text-accent-ink' : 'text-ink-soft',
                )}
              >
                <span
                  className={cn(
                    'grid h-8 w-14 place-items-center rounded-full',
                    overflowActive && 'bg-brand-100 dark:bg-brand-900/60',
                  )}
                >
                  <MoreHorizontal className="size-5" aria-hidden />
                </span>
                {t('nav.more')}
              </button>
            </li>
          </ul>
        </nav>
      )}

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('nav.more')}>
        <ul className="grid grid-cols-2 gap-2">
          {OVERFLOW.map(({ to, key, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-line p-3 font-semibold',
                    isActive ? 'bg-brand-50 text-accent-ink dark:bg-brand-950/60' : 'bg-surface-2',
                  )
                }
              >
                <Icon className="size-6" aria-hidden />
                {t(`nav.${key}`)}
              </NavLink>
            </li>
          ))}
        </ul>
      </Sheet>
      <PrivacyNotice />
    </div>
  )
}
