import { Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import {
  Award,
  BookMarked,
  Gamepad2,
  BookOpen,
  Flag,
  Home,
  LayoutGrid,
  Presentation,
  ScanLine,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { OnlineBadge } from '@/components/OnlineBadge'
import { PrivacyNotice } from '@/components/PrivacyNotice'
import { WELCOME_PATHS, WelcomeGate } from '@/features/welcome/WelcomeGate'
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

const HOME: NavItem = { to: '/', key: 'home', icon: Home }
const MISSIONS: NavItem = { to: '/missions', key: 'missions', icon: Flag }
const LESSONS: NavItem = { to: '/lessons', key: 'lessons', icon: BookOpen }
const FINDER: NavItem = { to: '/finder', key: 'finder', icon: ScanLine }
const BADGES: NavItem = { to: '/badges', key: 'badges', icon: Award }
const GAMES: NavItem = { to: '/games', key: 'games', icon: Gamepad2 }
/** The Lab Book in the nav (P8-305), with the journal flag: the demo build's nav is unchanged. */
const LABBOOK: NavItem = { to: '/labbook', key: 'labbook', icon: BookMarked }
const TEACHER: NavItem = { to: '/teacher', key: 'teacher', icon: Presentation }
const SETTINGS: NavItem = { to: '/settings', key: 'settings', icon: Settings }

/**
 * Every destination stays (none is removed, every route is unchanged); Challenge Mode pages
 * disappear when the flag is off, as before. The laptop top bar shows all of them around the
 * raised Scan button (the Finder): these sit to its left, the rest to its right.
 */
const DESK_LEFT: NavItem[] = [HOME, ...(flags.challenge ? [MISSIONS] : []), LESSONS]
const DESK_RIGHT: NavItem[] = [
  ...(flags.labJournal ? [LABBOOK] : []),
  ...(flags.challenge ? [BADGES, GAMES] : []),
  TEACHER,
]

/** Phones and tablets: Home, Lessons, Scan, one more tab, then More with everything else. */
const BAR: NavItem[] = [HOME, LESSONS, FINDER, flags.challenge ? MISSIONS : TEACHER]
const OVERFLOW: NavItem[] = [...DESK_LEFT, ...DESK_RIGHT, SETTINGS].filter((i) => !BAR.includes(i))

/** The team's hand-drawn wordmark on a white tag, shown as drawn. */
function Logo({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <NavLink
      to="/"
      aria-label={t('app.name')}
      className={cn(
        'clay grid shrink-0 place-items-center overflow-hidden rounded-[14px] bg-white',
        compact ? 'h-11 w-[104px]' : 'h-11 w-[118px]',
      )}
    >
      <img
        src="/brand/lab-ot-wordmark.png"
        alt=""
        width={compact ? 92 : 104}
        height={compact ? 34 : 38}
        className="object-contain"
      />
    </NavLink>
  )
}

/** The raised yellow rounded-square Scan button: the Finder, on every size. */
function ScanButton({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <NavLink
      to={FINDER.to}
      aria-label={t(`nav.${FINDER.key}`)}
      // No "current page" ring: the raised yellow square already stands out, and NavLink's
      // aria-current still tells screen readers it is the page they are on.
      className={cn(
        // Computer vision is powder blue everywhere: the Scan key is its one raised clay button.
        'clay clay-press grid size-[76px] shrink-0 place-items-center rounded-[26px_26px_26px_10px] bg-clay-blue text-[#303342]',
        // Marker Notebook: the sun-yellow Scan key with a heavier outline.
        'mkr:rounded-[22px] mkr:border-[3px] mkr:bg-sun-300 mkr:text-[#1b1b2f]',
        className,
      )}
    >
      <ScanLine className="size-8" strokeWidth={2.4} aria-hidden />
    </NavLink>
  )
}

/** A labelled tab (tablet bottom bar, laptop top bar): the current icon fills sky, its name turns blue. */
function LabelledTab({ item, row = false }: { item: NavItem; row?: boolean }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        cn(
          'flex min-h-12 min-w-12 items-center justify-center rounded-[12px] font-extrabold transition-colors',
          row
            ? 'gap-1.5 px-1.5 text-[15px] whitespace-nowrap min-[1400px]:gap-2 min-[1400px]:px-2.5 min-[1400px]:text-base'
            : 'w-full flex-col gap-1 text-[15px]',
          isActive ? 'text-accent-ink' : 'text-ink hover:bg-surface-2',
          isActive && row && 'shadow-[inset_0_-4px_0_var(--accent-ink)]',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn('size-6 shrink-0 text-ink', isActive && 'fill-tint-sky')}
            strokeWidth={2.4}
            aria-hidden
          />
          <span className="leading-tight">{t(`nav.${item.key}`)}</span>
        </>
      )}
    </NavLink>
  )
}

/** A phone tab: icon only, with its name for screen readers; the current one sits on a blue tile. */
function IconTab({ item }: { item: NavItem }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      aria-label={t(`nav.${item.key}`)}
      className={({ isActive }) =>
        cn(
          'grid size-12 place-items-center rounded-[14px] border-[2.5px] transition-colors',
          isActive
            ? 'clay-recessed border-transparent bg-tint-sky text-blue-ink dark:text-brand-100 mkr:text-accent-ink'
            : 'border-transparent text-ink',
        )
      }
    >
      <Icon className="size-6" strokeWidth={2.4} aria-hidden />
    </NavLink>
  )
}

/**
 * Laptop bar: Settings as a round 48 px gear at the trailing end. The language switch sits by the
 * wordmark, where the bar has room, so every tab still fits at 1280 with Scan in the centre.
 */
function SettingsGear() {
  const { t } = useTranslation()
  return (
    <NavLink
      to={SETTINGS.to}
      aria-label={t(`nav.${SETTINGS.key}`)}
      title={t(`nav.${SETTINGS.key}`)}
      className={({ isActive }) =>
        cn(
          'grid size-12 shrink-0 place-items-center rounded-full border-[1.5px] border-ink/15 transition-colors',
          isActive ? 'bg-tint-sky text-accent-ink' : 'bg-surface text-ink hover:bg-surface-2',
        )
      }
    >
      <Settings className="size-[22px]" strokeWidth={2.4} aria-hidden />
    </NavLink>
  )
}

/**
 * Responsive shell (Direction E):
 *  - phone (< 768 px): wordmark header + F2's floating card, icon-only, the raised Scan in the middle
 *  - tablet and iPad (768 px and up, touch): the same card along the bottom with names under the icons
 *  - laptop / PC (1280 px and a mouse): one top bar with every destination around Scan
 * The lesson player is immersive (no navigation) so the camera gets the room. The welcome
 * page has no navigation either: until a way in is chosen every route leads back to it,
 * so tabs there would change the address and nothing else.
 */
const WELCOME_ON = import.meta.env.VITE_FEATURE_WELCOME === 'true'

export function AppLayout() {
  const { t } = useTranslation()
  const detect = useCapabilities((s) => s.detect)
  const { pathname } = useLocation()
  const immersive = pathname.startsWith('/play/') || WELCOME_PATHS.test(pathname)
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
  // Before paint, so a new page never shows for a frame at the old scroll position.
  useLayoutEffect(() => {
    setMoreOpen(false)
    window.scrollTo({ top: 0 })
  }, [pathname])

  const overflowActive = OVERFLOW.some((i) => pathname.startsWith(i.to))
  const moreLabel = t('nav.more')

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-[12px] border-[1.5px] border-ink/15 bg-brand-600 px-4 py-2 font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t('nav.skip')}
      </a>

      {/* Laptop / PC: one floating top bar with every destination around the raised Scan */}
      {!immersive && (
        <div className="no-print sticky top-0 z-30 hidden px-8 pt-5 desk:block">
          <nav
            aria-label={t('nav.main')}
            className="mx-auto grid h-[76px] max-w-[1376px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-[24px] border border-line bg-surface pl-5 pr-3.5 shadow-clay mkr:border-[3px] mkr:border-edge mkr:shadow-[5px_5px_0_var(--drop)]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Logo compact />
              <LanguageSwitcher />
              <ul className="flex min-w-0 flex-1 justify-end gap-0.5">
                {DESK_LEFT.map((item) => (
                  <li key={item.to}>
                    <LabelledTab item={item} row />
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex w-[112px] justify-center">
              <ScanButton className="-mb-9" />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <ul className="flex min-w-0 flex-1 gap-0.5">
                {DESK_RIGHT.map((item) => (
                  <li key={item.to}>
                    <LabelledTab item={item} row />
                  </li>
                ))}
              </ul>
              <SettingsGear />
            </div>
          </nav>
          {/* Offline only: floats under the bar's end so it never pushes the page down */}
          <OnlineBadge offlineOnly className="absolute end-8 top-full mt-3" />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            'no-print pt-safe sticky top-0 z-30 bg-canvas/95 phone-land:static',
            !immersive && 'desk:hidden',
          )}
        >
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:h-20 md:px-6">
            <Logo />
            <div className="flex items-center gap-2">
              <OnlineBadge />
              <LanguageSwitcher />
            </div>
          </div>
        </header>

        <main
          id="main"
          className={cn(
            // A phone on its side has little height: the header scrolls away (P8-164).
            'mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-8 phone-land:py-3',
            !immersive && 'pb-36 md:pb-40 desk:max-w-[1376px] desk:px-8 desk:pb-10 desk:pt-12',
          )}
        >
          {/* One boundary for every lazy page: on a click the router keeps the old page on
              screen until the next one has loaded, instead of blanking it to a placeholder.
              The welcome step (P8-312) redirects before a page paints, never after. */}
          <Suspense fallback={<div className="min-h-[60dvh]" aria-busy="true" />}>
            {WELCOME_ON ? (
              <WelcomeGate>
                <Outlet />
              </WelcomeGate>
            ) : (
              <Outlet />
            )}
          </Suspense>
        </main>
      </div>

      <Toaster />
      {flags.challenge && <LabBookUnlocks />}

      {/* Phones and tablets: the floating card with the raised Scan in the middle */}
      {!immersive && (
        <nav
          className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 px-4 pb-3 md:px-6 md:pb-5 desk:hidden"
          aria-label={t('nav.main')}
        >
          <ul className="mx-auto flex h-[70px] max-w-[1376px] items-center justify-around rounded-[26px] border border-line bg-surface px-1.5 shadow-clay md:h-20 md:rounded-[24px] md:px-4 mkr:border-[2.5px] mkr:border-edge mkr:md:border-[3px] mkr:md:shadow-[5px_5px_0_var(--drop)]">
            {BAR.map((item) =>
              item === FINDER ? (
                <li key={item.to} className="flex flex-1 justify-center">
                  <ScanButton className="-mt-9 md:-mt-10" />
                </li>
              ) : (
                <li key={item.to} className="flex flex-1 justify-center">
                  <span className="md:hidden">
                    <IconTab item={item} />
                  </span>
                  <span className="hidden w-full md:flex">
                    <LabelledTab item={item} />
                  </span>
                </li>
              ),
            )}
            <li className="flex flex-1 justify-center">
              <button
                onClick={() => setMoreOpen(true)}
                aria-haspopup="dialog"
                aria-label={moreLabel}
                className={cn(
                  'grid size-12 place-items-center rounded-[14px] border-[2.5px] md:flex md:h-auto md:min-h-12 md:w-full md:flex-col md:items-center md:gap-1 md:rounded-[12px] md:border-0 md:text-[15px] md:font-extrabold',
                  overflowActive
                    ? 'clay-recessed border-transparent bg-tint-sky text-blue-ink dark:text-brand-100 md:bg-transparent md:text-accent-ink md:shadow-none mkr:border-edge mkr:bg-brand-600 mkr:text-white mkr:md:border-transparent mkr:md:bg-transparent mkr:md:text-accent-ink'
                    : 'border-transparent text-ink',
                )}
              >
                <LayoutGrid
                  className={cn('size-6', overflowActive && 'md:fill-tint-sky md:text-ink')}
                  strokeWidth={2.4}
                  aria-hidden
                />
                <span className="hidden md:inline" aria-hidden>
                  {moreLabel}
                </span>
              </button>
            </li>
          </ul>
        </nav>
      )}

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={moreLabel}>
        <ul className="grid gap-2.5 md:grid-cols-2">
          {OVERFLOW.map(({ to, key, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-16 items-center gap-3.5 rounded-[18px] border border-line px-3 py-2 text-lg font-bold mkr:border-[2.5px] mkr:border-edge mkr:font-extrabold',
                    isActive ? 'bg-tint-sky text-accent-ink' : 'bg-surface text-ink',
                  )
                }
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-surface-2 text-ink">
                  <Icon className="size-6" strokeWidth={2.4} aria-hidden />
                </span>
                {t(`nav.${key}`)}
              </NavLink>
            </li>
          ))}
        </ul>
      </Sheet>
      {/* The welcome page replaces the first-run card where it is on (P8-312). */}
      {!WELCOME_ON && <PrivacyNotice />}
    </div>
  )
}
