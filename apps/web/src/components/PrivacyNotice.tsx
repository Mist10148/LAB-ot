import { Camera, Cpu, UserRound, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Baso } from '@/components/mascot/Baso'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { LOCALES } from '@/content/types'
import { LANGUAGE_NAMES } from '@/i18n'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const POINTS: { key: 'body1' | 'body2' | 'body3'; icon: LucideIcon; tint: string }[] = [
  { key: 'body1', icon: Camera, tint: 'bg-tint-pink' },
  { key: 'body2', icon: Cpu, tint: 'bg-tint-lilac' },
  { key: 'body3', icon: UserRound, tint: 'bg-tint-mint' },
]

/**
 * Baso's hello, the language choice and the three privacy points: the first-run card's
 * opening, and the welcome page's first block (P8-314) in builds with VITE_FEATURE_WELCOME.
 */
export function WelcomeIntro() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const setLocale = useSettings((s) => s.setLocale)
  return (
    <>
      <div className="flex items-center gap-3">
        <Baso pose="hello" className="w-16" />
        <p className="min-w-0 text-base leading-snug font-semibold text-pretty">
          {t('privacy.welcome')}
        </p>
      </div>

      <div role="group" aria-label={t('settings.language')} className="mt-5 grid grid-cols-2 gap-2">
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLocale(l)}
            aria-pressed={locale === l}
            className={cn(
              'flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3 text-start font-bold transition-colors',
              locale === l
                ? 'border-ink bg-tint-sky text-ink'
                : 'border-line bg-surface text-ink-muted hover:border-ink hover:text-ink',
            )}
          >
            <span className="font-mono text-xs">{l.toUpperCase()}</span>
            <span className="min-w-0">{LANGUAGE_NAMES[l]}</span>
          </button>
        ))}
      </div>

      <ul className="mt-5 space-y-3 text-base">
        {POINTS.map(({ key, icon: Icon, tint }) => (
          <li key={key} className="flex items-start gap-3">
            <span
              className={cn('grid size-9 shrink-0 place-items-center rounded-xl text-ink', tint)}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 pt-1">{t(`privacy.${key}`)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * First launch (P1-12, NPC child transparency; S1 first run): Baso says hello, the group picks
 * a language, reads the required privacy notice (same words as before) and starts. Two side
 * doors take a class with a code to Join and a teacher to the Teacher page, after the same
 * acceptance.
 */
export function PrivacyNotice() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const accepted = useSettings((s) => s.privacyAccepted)
  const update = useSettings((s) => s.update)
  const start = (to?: string) => {
    // Past the card is a way in: the welcome page never shows to them once its flag is on
    // (as the v8 migration does for older cards, B-233).
    update({ privacyAccepted: true, welcome: 'done' })
    if (to) navigate(to)
  }
  return (
    <Sheet
      open={!accepted}
      onClose={() => undefined}
      title={t('privacy.title')}
      dismissable={false}
    >
      <WelcomeIntro />

      <Button className="mt-6" block size="lg" onClick={() => start()}>
        {t('privacy.accept')}
      </Button>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => start('/join')}>
          {t('privacy.classCode')}
        </Button>
        <Button variant="outline" onClick={() => start('/teacher')}>
          {t('privacy.teacher')}
        </Button>
      </div>
    </Sheet>
  )
}
