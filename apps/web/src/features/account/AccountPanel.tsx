/**
 * Settings → Account (docs/plans/student-accounts.md §4, P8-110): an optional learner
 * account that keeps a learner's own progress. Create one (the phone's anonymous user is
 * upgraded in place), wait for the email link, set the password; or sign in and get the
 * progress back; sign out; delete the account. Loaded only with a backend configured.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Button, ButtonLink } from '@/components/ui/button'
import { useAuth, type AuthResult } from '@/lib/auth'
import { flags } from '@/lib/flags'
import { deleteMyAccount, learnerSignOut, useLearnerPending } from '@/lib/learner'
import { flushOutbox } from '@/lib/sync'
import { authErrorText, LearnerAuthForm } from './LearnerAuthForm'

function useMessage() {
  const { t } = useTranslation()
  const [msg, setMsg] = useState<string | null>(null)
  const show = (r: AuthResult) => setMsg(r.ok ? null : authErrorText(t, r.message))
  return [msg, show, setMsg] as const
}

export function AccountPanel() {
  const { t } = useTranslation()
  const { role, email } = useAuth()
  const pending = useLearnerPending((p) => p.email)
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [msg, show, setMsg] = useMessage()
  const [done, setDone] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [clearPhone, setClearPhone] = useState(false)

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

  // The welcome page has the one sign-in and sign-up form (P8-316).
  if (flags.welcome && !pending)
    return (
      <div className="space-y-2">
        <p className="text-sm text-ink-muted">{t('account.welcomeBody')}</p>
        <ButtonLink to="/welcome?role=student&next=/settings" size="sm">
          {t('account.welcomeLink')}
        </ButtonLink>
      </div>
    )

  // The signed-in view replaces the form, so it keeps the form's "Welcome back" line.
  return (
    <LearnerAuthForm
      initialMode={params.get('account') === 'signin' ? 'in' : 'up'}
      onDone={(message) => message && setDone(message)}
    />
  )
}

export default AccountPanel
