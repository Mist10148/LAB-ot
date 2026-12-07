/**
 * Settings → Account (docs/plans/student-accounts.md §4, P8-110): an optional learner
 * account that keeps a learner's own progress. Create one (the phone's anonymous user is
 * upgraded in place), wait for the email link, set the password; or sign in and get the
 * progress back; sign out; delete the account. Loaded only with a backend configured.
 */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { looksLikeFullName, useAuth, type AuthResult } from '@/lib/auth'
import {
  adoptLocalProgress,
  deleteMyAccount,
  learnerSetPassword,
  learnerSignIn,
  learnerSignOut,
  learnerSignUp,
  unownedSessions,
  useLearnerPending,
} from '@/lib/learner'
import { flushOutbox } from '@/lib/sync'
import { AccountNotice } from './AccountNotice'

const input =
  'min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none'

function useMessage() {
  const { t } = useTranslation()
  const [msg, setMsg] = useState<string | null>(null)
  const show = (r: AuthResult) => {
    if (r.ok) return setMsg(null)
    const key = `account.err_${r.message}`
    setMsg(t(key, { defaultValue: r.message }))
  }
  return [msg, show, setMsg] as const
}

export function AccountPanel() {
  const { t } = useTranslation()
  const { role, email } = useAuth()
  const pending = useLearnerPending((p) => p.email)
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'up' | 'in'>(params.get('account') === 'signin' ? 'in' : 'up')
  const [form, setForm] = useState({ email: '', password: '', name: '' })
  const [adopt, setAdopt] = useState(true)
  const [unowned, setUnowned] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, show, setMsg] = useMessage()
  const [done, setDone] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [clearPhone, setClearPhone] = useState(false)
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

  // ---------------------------------------------------------------- signed in
  if (role === 'learner') {
    return (
      <div className="space-y-3" data-testid="account-signed-in">
        <p className="text-sm">{t('account.signedInAs', { email: email ?? '' })}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await flushOutbox()
                setDone(t('account.synced'))
                return { ok: true }
              })
            }
          >
            {t('account.syncNow')}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void learnerSignOut()}>
            {t('account.signOut')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
            {t('account.delete')}
          </Button>
        </div>
        {confirmDelete && (
          <div
            className="space-y-2 rounded-2xl border border-danger p-3 text-sm"
            role="alertdialog"
          >
            <p className="font-semibold">{t('account.deleteConfirm')}</p>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-5 accent-brand-700"
                checked={clearPhone}
                onChange={(e) => setClearPhone(e.target.checked)}
              />
              {t('account.alsoClearPhone')}
            </label>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={() => void run(() => deleteMyAccount(clearPhone))}
              >
                {t('account.deleteYes')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        )}
        {done && <p className="text-sm text-ok">{done}</p>}
        {msg && <p className="text-sm text-danger">{msg}</p>}
      </div>
    )
  }

  if (role === 'teacher')
    return <p className="text-sm text-ink-muted">{t('account.teacherHere')}</p>

  // ---------------------------------------------------------------- waiting for the email
  if (pending) {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          void run(() => learnerSetPassword(form.password), adoptNow)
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
            if (r.ok) setDone(t('account.restored', { count: r.restored ?? 0 }))
            return r
          })
        else
          void run(async () => {
            const r = await learnerSignUp(form.email, form.password, form.name)
            if (r.ok && !r.pending) await adoptNow()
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
      <Button type="submit" disabled={busy}>
        {mode === 'up' ? t('account.createButton') : t('account.signInButton')}
      </Button>
      {done && <p className="text-sm text-ok">{done}</p>}
      {msg && <p className="text-sm text-danger">{msg}</p>}
    </form>
  )
}

export default AccountPanel
