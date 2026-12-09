/**
 * A learner's own account: create one (the phone's anonymous user is upgraded in place),
 * wait for the email link and set the password, or sign in and get the progress back
 * (docs/plans/student-accounts.md §4). Settings → Account uses it, and so does the welcome
 * page (P8-313) in builds with VITE_FEATURE_WELCOME. Forgot password and the clearer
 * errors (P8-315) come with that flag too; with it off, Settings shows what it always did.
 */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { looksLikeFullName, useAuth, type AuthResult } from '@/lib/auth'
import { flags } from '@/lib/flags'
import {
  adoptLocalProgress,
  learnerSetPassword,
  learnerSignIn,
  learnerSignUp,
  requestPasswordReset,
  unownedSessions,
  useLearnerPending,
} from '@/lib/learner'
import { flushOutbox } from '@/lib/sync'
import { AccountNotice } from './AccountNotice'

export const input =
  'min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none'

/**
 * What to tell the learner for a failed sign-in, sign-up or reset: the app's own codes
 * (`account.err_*`), the common Supabase answers in plain words, or the message as it came.
 */
export function authErrorText(t: TFunction, message: string, plain = flags.welcome): string {
  if (!plain) return t(`account.err_${message}`, { defaultValue: message })
  if (typeof navigator !== 'undefined' && !navigator.onLine) return t('account.err_offline')
  if (/invalid login credentials/i.test(message)) return t('account.err_wrong-password')
  if (/rate limit|too many|429/i.test(message)) return t('account.err_rate')
  if (/failed to fetch|network/i.test(message)) return t('account.err_offline')
  return t(`account.err_${message}`, { defaultValue: message })
}

function useMessage() {
  const { t } = useTranslation()
  const [msg, setMsg] = useState<string | null>(null)
  const show = (r: AuthResult) => setMsg(r.ok ? null : authErrorText(t, r.message))
  return [msg, show, setMsg] as const
}

export function LearnerAuthForm({
  initialMode = 'up',
  onDone,
}: {
  initialMode?: 'up' | 'in'
  /**
   * After a sign-in or a finished sign-up (not while waiting for the email). A sign-in
   * passes its "Welcome back" line, so a parent that swaps this form out can keep showing it.
   */
  onDone?: (message?: string) => void
}) {
  const { t } = useTranslation()
  const role = useAuth((a) => a.role)
  const pending = useLearnerPending((p) => p.email)
  const [mode, setMode] = useState<'up' | 'in' | 'reset'>(initialMode)
  const [form, setForm] = useState({ email: '', password: '', name: '' })
  const [adopt, setAdopt] = useState(true)
  const [unowned, setUnowned] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, show, setMsg] = useMessage()
  const [done, setDone] = useState<string | null>(null)
  const nameWarnId = useId()

  useEffect(() => {
    void unownedSessions().then(setUnowned)
  }, [role])

  async function run(fn: () => Promise<AuthResult>, after?: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    setDone(null)
    try {
      const r = await fn()
      show(r)
      if (r.ok && after) await after()
    } finally {
      setBusy(false)
    }
  }
  const adoptNow = async () => {
    const uid = useAuth.getState().userId
    if (adopt && uid) await adoptLocalProgress(uid)
    void flushOutbox()
  }

  // ---------------------------------------------------------------- waiting for the email
  if (pending) {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          void run(
            () => learnerSetPassword(form.password),
            async () => {
              await adoptNow()
              onDone?.()
            },
          )
        }}
      >
        <p className="text-sm">{t('account.checkEmail', { email: pending })}</p>
        <label className="block space-y-1.5">
          <span className="block text-sm font-bold">{t('account.password')}</span>
          <input
            className={input}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {t('account.setPassword')}
        </Button>
        {msg && <p className="text-sm text-danger">{msg}</p>}
      </form>
    )
  }

  // ---------------------------------------------------------------- forgot password
  if (mode === 'reset') {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            const r = await requestPasswordReset(form.email)
            if (r.ok) setDone(t('account.resetSent', { email: form.email.trim() }))
            return r
          })
        }}
      >
        <p className="text-sm">{t('account.resetBody')}</p>
        <label className="block space-y-1.5">
          <span className="block text-sm font-bold">{t('account.email')}</span>
          <input
            className={input}
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {t('account.resetSend')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode('in')}>
            {t('account.resetBack')}
          </Button>
        </div>
        {done && (
          <p role="status" className="text-sm text-ok">
            {done}
          </p>
        )}
        {msg && <p className="text-sm text-danger">{msg}</p>}
      </form>
    )
  }

  // ---------------------------------------------------------------- create or sign in
  const fullName = mode === 'up' && looksLikeFullName(form.name)
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (mode === 'in')
          void run(async () => {
            const r = await learnerSignIn(form.email, form.password)
            if (r.ok) {
              const message = t('account.restored', { count: r.restored ?? 0 })
              setDone(message)
              onDone?.(message)
            }
            return r
          })
        else
          void run(async () => {
            const r = await learnerSignUp(form.email, form.password, form.name)
            if (r.ok && !r.pending) {
              await adoptNow()
              onDone?.()
            }
            return r
          })
      }}
    >
      <Segmented
        options={[
          { value: 'up', label: t('account.create') },
          { value: 'in', label: t('account.signIn') },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'up' && <AccountNotice />}
      <label className="block space-y-1.5">
        <span className="block text-sm font-bold">{t('account.email')}</span>
        <input
          className={input}
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="block text-sm font-bold">{t('account.password')}</span>
        <input
          className={input}
          type="password"
          autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
          minLength={8}
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </label>
      {mode === 'up' && (
        <>
          <label className="block space-y-1.5">
            <span className="block text-sm font-bold">{t('account.displayName')}</span>
            <input
              className={input}
              maxLength={30}
              value={form.name}
              aria-describedby={fullName ? nameWarnId : undefined}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <span className="block text-xs text-ink-soft">{t('account.displayNameHint')}</span>
          </label>
          {fullName && (
            <p id={nameWarnId} role="status" className="text-sm text-danger">
              {t('join.nameWarning')}
            </p>
          )}
          {unowned > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-brand-700"
                checked={adopt}
                onChange={(e) => setAdopt(e.target.checked)}
              />
              {t('account.adopt', { count: unowned })}
            </label>
          )}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>
          {mode === 'up' ? t('account.createButton') : t('account.signInButton')}
        </Button>
        {mode === 'in' && flags.welcome && (
          <Button type="button" variant="ghost" onClick={() => setMode('reset')}>
            {t('account.forgot')}
          </Button>
        )}
      </div>
      {done && <p className="text-sm text-ok">{done}</p>}
      {msg && <p className="text-sm text-danger">{msg}</p>}
    </form>
  )
}
