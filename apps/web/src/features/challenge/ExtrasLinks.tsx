import { useTranslation } from 'react-i18next'
import { BookMarked, ChevronRight, Gamepad2 } from 'lucide-react'
import { Link } from 'react-router'
import { useChallenge } from './useChallenge'

/** Shortcuts to the Lab Almanac and the mini-games. */
export function ExtrasLinks() {
  const { t } = useTranslation()
  const { almanac } = useChallenge()
  const items = [
    {
      to: '/almanac',
      icon: BookMarked,
      title: t('almanac.title'),
      note: t('almanac.short', { n: almanac.size }),
    },
    { to: '/games', icon: Gamepad2, title: t('games.title'), note: t('games.short') },
  ]
  return (
    <nav className="grid gap-2" aria-label={t('games.title')}>
      {items.map(({ to, icon: Icon, title, note }) => (
        <Link
          key={to}
          to={to}
          className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-soft transition hover:border-sun-400"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-sun-100 text-sun-700 dark:bg-sun-950/50 dark:text-sun-300">
            <Icon className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{title}</span>
            <span className="block text-xs text-ink-soft">{note}</span>
          </span>
          <ChevronRight className="size-4 text-ink-soft" aria-hidden />
        </Link>
      ))}
    </nav>
  )
}
