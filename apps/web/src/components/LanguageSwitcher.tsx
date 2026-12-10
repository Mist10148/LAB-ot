import { useTranslation } from 'react-i18next'
import { LOCALES, type Locale } from '@/content/types'
import { LANGUAGE_NAMES } from '@/i18n'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const SHORT: Record<Locale, string> = { en: 'EN', fil: 'FIL' }

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useSettings((s) => s.locale)
  const setLocale = useSettings((s) => s.setLocale)
  const { t } = useTranslation()
  return (
    <div
      // The ink outline is a ring, outside the box, so each language keeps a full 48 px target.
      className={cn(
        'inline-flex shrink-0 rounded-full bg-surface ring-[2.5px] ring-edge',
        className,
      )}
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
            'min-h-12 min-w-12 rounded-full px-2 text-[15px] font-extrabold transition-colors',
            locale === l ? 'bg-ink text-surface' : 'text-ink hover:bg-surface-2',
          )}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  )
}
