import { lazy, Suspense, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { flags } from '@/lib/flags'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Check,
  Clapperboard,
  CloudUpload,
  KeyRound,
  Monitor,
  Moon,
  MonitorCog,
  Palette,
  PencilRuler,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { GraphicsSettings } from '@/components/GraphicsSettings'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { Segmented } from '@/components/ui/segmented'
import { LOCALES } from '@/content/types'
import { LANGUAGE_NAMES } from '@/i18n'
import { useAuth } from '@/lib/auth'
import { useCapabilities, useWebgl } from '@/lib/capabilities'
import { db } from '@/lib/db'
import { useSettings, type DesignPref, type HintLevel, type ThemePref } from '@/lib/settings'
import { flushOutbox, retryDeadLetters, uploadableCount } from '@/lib/sync'
import { isSupabaseConfigured } from '@/lib/backend'

// Optional learner accounts (P8-110): their code loads only when Settings shows them.
const AccountPanel = lazy(() => import('@/features/account/AccountPanel'))
import { cn } from '@/lib/utils'

const GRADES = [4, 5, 6, 7, 8, 9, 10]
const HINTS: HintLevel[] = ['strict', 'balanced', 'supportive']
const THEMES: { value: ThemePref; icon: LucideIcon }[] = [
  { value: 'system', icon: Monitor },
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
]

const DESIGNS: readonly DesignPref[] = ['clay', 'marker']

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
  children: ReactNode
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

function Section({
  icon: Icon,
  title,
  children,
  id,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  id?: string
}) {
  return (
    <Card className="scroll-mt-24 space-y-4 desk:scroll-mt-36" id={id}>
      <h2 className="flex items-center gap-2 font-bold">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border-2 border-edge bg-tint-sky text-ink">
          <Icon className="size-4" aria-hidden />
        </span>
        {title}
      </h2>
      {children}
    </Card>
  )
}

const input =
  'min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none'

function SyncCard() {
  const { t } = useTranslation()
  const role = useAuth((a) => a.role)
  const classId = useAuth((a) => a.classId)
  // Only rows that can upload count as waiting; solo work stays on the phone (B-165).
  const pending = useLiveQuery(() => uploadableCount(), [role, classId], null)
  const dead = useLiveQuery(() => db.deadletter.count(), [], 0)
  const [busy, setBusy] = useState(false)

  async function retry() {
    setBusy(true)
    try {
      await retryDeadLetters()
      await flushOutbox()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section icon={CloudUpload} title={t('settings.sync')}>
      <dl className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-2xl bg-surface-2 p-3">
          <dt className="text-xs text-ink-soft">{t('settings.syncPending')}</dt>
          <dd className="text-2xl font-extrabold">{pending ?? 0}</dd>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <dt className="text-xs text-ink-soft">{t('settings.syncFailed')}</dt>
          <dd className={cn('text-2xl font-extrabold', dead > 0 && 'text-danger')}>{dead}</dd>
        </div>
      </dl>
      <p className="text-xs text-ink-soft">
        {pending === null ? t('settings.syncLocalOnly') : t('settings.syncHint')}
      </p>
      {dead > 0 && (
        <Button variant="outline" size="sm" onClick={retry} disabled={busy}>
          {t('settings.syncRetry')}
        </Button>
      )}
    </Section>
  )
}

const JUMPS = ['profile', 'theme', 'teaching', 'graphics', 'device'] as const

export function SettingsPage() {
  const webgl = useWebgl()
  const { t } = useTranslation()
  const s = useSettings()
  const caps = useCapabilities()
  const classId = useAuth((a) => a.classId)

  return (
    <div className="space-y-6">
      <PageHeader title={t('settings.title')} />
      {/* Phones and tablets: one long column, so the sections are a tap away */}
      <nav aria-label={t('settings.jumpTo')} className="lg:hidden">
        <ul className="flex flex-wrap gap-2">
          {JUMPS.map((k) => (
            <li key={k}>
              <a
                href={`#${k}`}
                className="inline-flex min-h-12 items-center rounded-full border-2 border-edge bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-2"
              >
                {t(`settings.${k}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section icon={UserRound} title={t('settings.profile')} id="profile">
            <Field label={t('settings.language')} group>
              <Segmented
                options={LOCALES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }))}
                value={s.locale}
                onChange={s.setLocale}
              />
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('settings.grade')}>
                <select
                  className={input}
                  value={s.grade ?? ''}
                  onChange={(e) =>
                    s.update({ grade: e.target.value ? Number(e.target.value) : null })
                  }
                >
                  <option value="">—</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="space-y-1.5">
                <span className="block text-sm font-bold">{t('settings.classCode')}</span>
                <div className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3">
                  <span className="truncate text-sm">
                    {classId ? (
                      t('settings.classJoined')
                    ) : s.classCode ? (
                      <span className="font-mono tracking-widest">{s.classCode}</span>
                    ) : (
                      t('settings.classNone')
                    )}
                  </span>
                  <ButtonLink to="/join" size="sm" variant="ghost">
                    {t('settings.join')}
                  </ButtonLink>
                </div>
              </div>
            </div>
          </Section>

          {isSupabaseConfigured && (
            <Section icon={KeyRound} title={t('account.title')} id="account">
              <Suspense fallback={null}>
                <AccountPanel />
              </Suspense>
            </Section>
          )}

          <Section icon={Palette} title={t('settings.theme')} id="theme">
            <Segmented
              options={THEMES.map(({ value, icon: Icon }) => ({
                value,
                label: (
                  <>
                    <Icon className="size-4" aria-hidden /> {t(`settings.theme_${value}`)}
                  </>
                ),
              }))}
              value={s.theme}
              onChange={(theme) => s.update({ theme })}
            />
            <Field label={t('settings.design')} hint={t('settings.designHint')} group>
              <Segmented
                options={DESIGNS.map((value) => ({ value, label: t(`settings.design_${value}`) }))}
                value={s.design}
                onChange={(design) => s.update({ design })}
              />
            </Field>
          </Section>
        </div>

        <div className="space-y-4">
          <Section icon={ShieldCheck} title={t('settings.teaching')} id="teaching">
            <label className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
              <input
                type="checkbox"
                className="size-6 shrink-0 accent-brand-700"
                checked={s.teacherSupervision}
                onChange={(e) => s.update({ teacherSupervision: e.target.checked })}
              />
              <span className="font-semibold">{t('settings.teacherMode')}</span>
            </label>
            <label className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3">
              <input
                type="checkbox"
                className="mt-0.5 size-6 shrink-0 accent-brand-700"
                checked={s.voice}
                onChange={(e) => s.update({ voice: e.target.checked })}
              />
              <span>
                <span className="block font-semibold">{t('settings.voice')}</span>
                <span className="block text-xs text-ink-soft">{t('settings.voiceHint')}</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3">
              <input
                type="checkbox"
                className="mt-0.5 size-6 shrink-0 accent-brand-700"
                checked={s.sounds}
                onChange={(e) => s.update({ sounds: e.target.checked })}
              />
              <span>
                <span className="block font-semibold">{t('settings.sounds')}</span>
                <span className="block text-xs text-ink-soft">{t('settings.soundsHint')}</span>
              </span>
            </label>
            <Field label={t('settings.hintLevel')} group>
              <Segmented
                options={HINTS.map((h) => ({ value: h, label: t(`settings.hint_${h}`) }))}
                value={s.hintLevel}
                onChange={(hintLevel) => s.update({ hintLevel })}
              />
            </Field>
            <label className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3">
              <input
                type="checkbox"
                className="mt-0.5 size-6 shrink-0 accent-brand-700"
                checked={s.demoList}
                onChange={(e) => s.update({ demoList: e.target.checked })}
              />
              <span>
                <span className="block font-semibold">{t('settings.demoList')}</span>
                <span className="block text-xs text-ink-soft">{t('settings.demoListHint')}</span>
              </span>
            </label>
            {s.demoList && (
              <ButtonLink to="/demo" size="sm" variant="outline">
                <Clapperboard className="size-4" aria-hidden /> {t('demo.open')}
              </ButtonLink>
            )}
            {flags.lessonBuilder && (
              <ButtonLink to="/builder" size="sm" variant="outline">
                <PencilRuler className="size-4" aria-hidden /> {t('builder.open')}
              </ButtonLink>
            )}
          </Section>

          <SyncCard />
          <ButtonLink to="/settings/detection" size="sm" variant="outline">
            <ScanLine className="size-4" aria-hidden /> {t('corrections.open')}
          </ButtonLink>

          <Section icon={MonitorCog} title={t('settings.graphics')} id="graphics">
            <GraphicsSettings />
          </Section>

          <Section icon={Smartphone} title={t('settings.device')} id="device">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  [t('settings.capCamera'), caps.camera],
                  [t('settings.capWebgl'), webgl],
                  ['WebGPU', caps.webgpu],
                  [t('settings.capAr'), caps.webxrAR],
                  [t('settings.capVoice'), caps.speechRecognition],
                  [t('settings.capTts'), caps.speechSynthesis],
                ] as const
              ).map(([name, ok]) => (
                <Badge key={name} tone={ok ? 'ok' : 'neutral'}>
                  {ok ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <X className="size-3.5" aria-hidden />
                  )}{' '}
                  {name}
                </Badge>
              ))}
            </div>
            <button
              className="min-h-12 text-sm font-semibold text-accent-ink underline"
              onClick={() => s.update({ privacyAccepted: false })}
            >
              {t('settings.privacy')}
            </button>
          </Section>
        </div>
      </div>
    </div>
  )
}
