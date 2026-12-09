import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, KeyRound, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { useClassroom } from '@/features/classroom/store'
import { joinClass, looksLikeFullName, useAuth, type JoinError } from '@/lib/auth'
import { useSettings } from '@/lib/settings'
import { isSupabaseConfigured } from '@/lib/backend'
import { cn } from '@/lib/utils'

const input =
  'min-h-14 w-full rounded-2xl border border-line bg-surface px-4 text-lg focus:border-brand-600 focus:outline-none'

/**
 * The class code and group name form (P6-04): on /join, and on the welcome page as the
 * class group's way in (P8-313). Groups stay anonymous: no student names.
 */
export function JoinForm({ onJoined }: { onJoined: () => void }) {
  const { t } = useTranslation()
  const settings = useSettings()
  const refreshClass = useClassroom((s) => s.refresh)
  const [code, setCode] = useState(settings.classCode)
  const [name, setName] = useState(settings.groupName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<JoinError | null>(null)
  const nameWarning = looksLikeFullName(name)
  const valid = code.length === 6 && name.trim().length > 0

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setError(null)
    setBusy(true)
    settings.update({ classCode: code, groupName: name.trim() })
    if (!isSupabaseConfigured) {
      // Offline build: keep the code on the device so exports and sessions are labelled.
      setBusy(false)
      onJoined()
      return
    }
    const r = await joinClass(code, name.trim())
    setBusy(false)
    if (!r.ok) return setError(r.reason)
    await refreshClass()
    onJoined()
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-5">
        <label className="block space-y-1.5">
          <span className="flex items-center gap-2 text-sm font-bold">
            <KeyRound className="size-4 text-accent-ink" aria-hidden /> {t('settings.classCode')}
          </span>
          <input
            className={cn(input, 'text-center font-mono text-2xl uppercase tracking-[0.4em]')}
            value={code}
            maxLength={6}
            autoComplete="off"
            autoCapitalize="characters"
            inputMode="text"
            placeholder="K7P2QX"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
          <span className="block text-xs text-ink-soft">{t('settings.classCodeHint')}</span>
        </label>
        <label className="block space-y-1.5">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Users className="size-4 text-accent-ink" aria-hidden /> {t('settings.group')}
          </span>
          <input
            className={input}
            value={name}
            maxLength={30}
            placeholder="Grupo 3"
            onChange={(e) => setName(e.target.value)}
          />
          <span
            className={cn(
              'block text-xs',
              nameWarning ? 'font-semibold text-amber-700 dark:text-amber-300' : 'text-ink-soft',
            )}
          >
            {nameWarning ? t('join.nameWarning') : t('settings.groupHint')}
          </span>
        </label>
        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-2xl border-2 border-danger bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{' '}
            {t(`join.error_${error}`)}
          </p>
        )}
        <Button type="submit" size="lg" block disabled={!valid || busy}>
          {busy ? t('join.joining') : t('settings.join')}
        </Button>
        {!isSupabaseConfigured && (
          <p className="text-center text-xs text-ink-soft">{t('join.offline')}</p>
        )}
      </form>
    </Card>
  )
}

/** Join a class with the teacher's code (P6-04). Groups stay anonymous: no student names. */
export function JoinPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const classId = useAuth((s) => s.classId)

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader title={t('join.title')} subtitle={t('join.subtitle')} />
      {classId && (
        <Card className="flex items-center gap-3 border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40">
          <CheckCircle2 className="size-6 shrink-0 text-emerald-600" aria-hidden />
          <p className="text-sm font-semibold">{t('join.already')}</p>
        </Card>
      )}
      <JoinForm onJoined={() => navigate('/')} />
    </div>
  )
}
