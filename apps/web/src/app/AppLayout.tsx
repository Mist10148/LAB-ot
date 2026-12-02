import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { BookOpen, Home, Presentation, ScanSearch, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { OnlineBadge } from '@/components/OnlineBadge'
import { PrivacyNotice } from '@/components/PrivacyNotice'
import { useCapabilities } from '@/lib/capabilities'
import { startSync } from '@/lib/sync'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/', key: 'home', icon: Home },
  { to: '/finder', key: 'finder', icon: ScanSearch },
  { to: '/lessons', key: 'lessons', icon: BookOpen },
  { to: '/teacher', key: 'teacher', icon: Presentation },
  { to: '/settings', key: 'settings', icon: Settings },
] as const

export function AppLayout() {
  const { t } = useTranslation()
  const detect = useCapabilities((s) => s.detect)
  const { pathname } = useLocation()
  const immersive = pathname.startsWith('/play/')

  useEffect(() => {
    void detect()
  }, [detect])
  useEffect(() => startSync(), [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-brand-700 px-4 py-3 text-white shadow">
        <NavLink to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-7" />
          {t('app.name')}
        </NavLink>
        <div className="flex items-center gap-2">
          <OnlineBadge />
          <LanguageSwitcher />
        </div>
      </header>

      <main className={cn('flex-1 px-4 py-4', !immersive && 'pb-24')}>
        <Outlet />
      </main>

      {!immersive && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur"
          aria-label="Main"
        >
          <ul className="mx-auto grid max-w-3xl grid-cols-5">
            {NAV.map(({ to, key, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold',
                      isActive ? 'text-brand-700' : 'text-slate-500',
                    )
                  }
                >
                  <Icon className="size-5" aria-hidden />
                  {t(`nav.${key}`)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <PrivacyNotice />
    </div>
  )
}
