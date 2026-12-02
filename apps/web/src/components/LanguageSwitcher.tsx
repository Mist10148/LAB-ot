import { useTranslation } from 'react-i18next'
import { LOCALES, type Locale } from '@/content/types'
import { LANGUAGE_NAMES } from '@/i18n'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const SHORT: Record<Locale, string> = { en: 'EN', fil: 'FIL', hil: 'HIL' }

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useSettings((s) => s.locale)
  const setLocale = useSettings((s) => s.setLocale)
  const { t } = useTranslation()
  return (
    <div
      className={cn('inline-flex rounded-full bg-surface/20 p-0.5', className)}
      role="group"
      aria-label={t('settings.language')}
    >
      {LOCALES.map((l) => (
        <button
          key={l}
          onClick={() => setLocale(l)}
          aria-pressed={locale === l}
          title={LANGUAGE_NAMES[l]}
          className={cn(
            'min-h-8 rounded-full px-2.5 text-xs font-bold transition-colors',
            locale === l
              ? 'bg-surface text-accent-ink shadow-soft'
              : 'text-ink-muted hover:text-ink',
          )}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  )
}
