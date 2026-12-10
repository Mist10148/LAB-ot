import { Camera, Check, Cpu, UserRound, type LucideIcon } from 'lucide-react'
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
 * With a `title` (the welcome page) Baso sits beside the page's h1 and a one-line pitch, and
 * everything is sized to fit one phone screen with the actions under it.
 */
export function WelcomeIntro({ title }: { title?: string }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const setLocale = useSettings((s) => s.setLocale)
  return (
    <>
      <div className="flex items-center gap-3">
        <Baso pose="hello" className={title ? 'w-14' : 'w-16'} />
        {title ? (
          <div className="min-w-0">
            <h1 className="font-display text-xl leading-tight font-extrabold text-balance sm:text-2xl">
              {title}
            </h1>
            <p className="mt-0.5 text-sm leading-snug text-ink-muted text-pretty">
              {t('welcome.pitch')}
            </p>
          </div>
        ) : (
          <p className="min-w-0 text-base leading-snug font-semibold text-pretty">
            {t('privacy.welcome')}
          </p>
        )}
      </div>

      {/* One segmented control. The chosen language is filled and ticked, not just coloured. */}
      <div
        role="group"
        aria-label={t('settings.language')}
        className="mt-4 grid grid-cols-2 gap-1 rounded-2xl border-2 border-line bg-surface-2 p-1"
      >
        {LOCALES.map((l) => {
          const on = locale === l
          return (
            <button
              key={l}
              type="button"
              onClick={() => setLocale(l)}
              aria-pressed={on}
              className={cn(
                'flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-2 font-bold transition-colors',
                on
                  ? 'border-ink bg-tint-sky text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink',
              )}
            >
              {on && <Check className="size-4 shrink-0" aria-hidden />}
              <span className="font-mono text-xs">{l.toUpperCase()}</span>
              <span className="min-w-0 truncate">{LANGUAGE_NAMES[l]}</span>
            </button>
          )
        })}
      </div>

      <ul className="mt-4 space-y-2 text-sm leading-snug">
        {POINTS.map(({ key, icon: Icon, tint }) => (
          <li key={key} className="flex items-center gap-3">
            <span
              className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-ink', tint)}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">{t(`privacy.${key}`)}</span>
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
