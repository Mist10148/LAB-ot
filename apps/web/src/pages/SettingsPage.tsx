import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { LOCALES } from '@/content/types'
import { LANGUAGE_NAMES } from '@/i18n'
import { useCapabilities } from '@/lib/capabilities'
import { useSettings, type HintLevel } from '@/lib/settings'
import { cn } from '@/lib/utils'

const GRADES = [4, 5, 6, 7, 8, 9, 10]
const HINTS: HintLevel[] = ['strict', 'balanced', 'supportive']

/** A labelled form field. `group` is for button groups: a <label> would forward clicks to the first button. */
function Field({
  label,
  hint,
  group = false,
  children,
}: {
  label: string
  hint?: string
  group?: boolean
  children: React.ReactNode
}) {
  const id = useId()
  if (group)
    return (
      <div role="group" aria-labelledby={id} className="block space-y-1.5">
        <span id={id} className="block text-sm font-bold">
          {label}
        </span>
        {children}
        {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
      </div>
    )
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
    </label>
  )
}

const input = 'min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none'

export function SettingsPage() {
  const { t } = useTranslation()
  const s = useSettings()
  const caps = useCapabilities()

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{t('settings.title')}</h1>
      <Card className="space-y-4">
        <Field label={t('settings.language')} group>
          <div className="grid grid-cols-3 gap-2">
            {LOCALES.map((l) => (
              <button
                key={l}
                onClick={() => s.setLocale(l)}
                aria-pressed={s.locale === l}
                className={cn(
                  'min-h-12 rounded-xl border-2 font-semibold',
                  s.locale === l ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60 text-accent-ink' : 'border-line',
                )}
              >
                {LANGUAGE_NAMES[l]}
              </button>
            ))}
          </div>
        </Field>
        <Field label={t('settings.group')} hint={t('settings.groupHint')}>
          <input
            className={input}
            value={s.groupName}
            maxLength={30}
            placeholder="Grupo 3"
            onChange={(e) => s.update({ groupName: e.target.value })}
          />
        </Field>
        <Field label={t('settings.grade')}>
          <select
            className={input}
            value={s.grade ?? ''}
            onChange={(e) => s.update({ grade: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">—</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('settings.classCode')} hint={t('settings.classCodeHint')}>
          <input
            className={cn(input, 'uppercase tracking-widest')}
            value={s.classCode}
            maxLength={6}
            placeholder="K7P2QX"
            onChange={(e) => s.update({ classCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
          />
        </Field>
      </Card>

      <Card className="space-y-4">
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="size-6 accent-brand-700"
            checked={s.teacherSupervision}
            onChange={(e) => s.update({ teacherSupervision: e.target.checked })}
          />
          <span className="font-semibold">{t('settings.teacherMode')}</span>
        </label>
        <Field label={t('settings.hintLevel')} group>
          <div className="grid grid-cols-3 gap-2">
            {HINTS.map((h) => (
              <button
                key={h}
                onClick={() => s.update({ hintLevel: h })}
                aria-pressed={s.hintLevel === h}
                className={cn(
                  'min-h-12 rounded-xl border-2 text-sm font-semibold',
                  s.hintLevel === h ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60 text-accent-ink' : 'border-line',
                )}
              >
                {t(`settings.hint_${h}`)}
              </button>
            ))}
          </div>
        </Field>
      </Card>

      <Card className="space-y-2">
        <h2 className="font-bold">{t('settings.device')}</h2>
        <div className="flex flex-wrap gap-2">
          {(
            [
              [t('settings.capCamera'), caps.camera],
              ['WebGPU', caps.webgpu],
              [t('settings.capAr'), caps.webxrAR],
              [t('settings.capVoice'), caps.speechRecognition],
              [t('settings.capTts'), caps.speechSynthesis],
            ] as const
          ).map(([name, ok]) => (
            <Badge key={name} tone={ok ? 'ok' : 'neutral'}>
              {ok ? '✓' : '✗'} {name}
            </Badge>
          ))}
        </div>
        <button className="text-sm font-semibold text-accent-ink underline" onClick={() => s.update({ privacyAccepted: false })}>
          {t('settings.privacy')}
        </button>
      </Card>
    </div>
  )
}
