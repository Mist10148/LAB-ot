/**
 * One welcome and sign-in page for everyone (P8-312 to P8-317, VITE_FEATURE_WELCOME, on by
 * default since P8-331; docs/plans/sign-in-and-teacher-area.md). Baso, the language and the privacy points
 * come first (the first-run card's own block, Zneb's work), then "Who are you?": a student on
 * their own (LearnerAuthForm), a class group (JoinForm) or a teacher (AuthCard). The same
 * forms and auth functions as before, so a class is still a group account (AD-6). With no
 * backend, only the class code (kept on this phone) and Continue show.
 *
 *   /welcome?role=student|group|teacher&next=/path   /signin and /signup lead here too.
 *   /welcome?reset=1                                  the password reset link lands here.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import {
  ArrowRight,
  ChevronLeft,
  GraduationCap,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { WelcomeIntro } from '@/components/PrivacyNotice'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { input, LearnerAuthForm, authErrorText } from '@/features/account/LearnerAuthForm'
import { AuthCard } from '@/features/classroom/TeacherClassroom'
import { isSignedIn, safeNext } from '@/features/welcome/WelcomeGate'
import { useAuth } from '@/lib/auth'
import { isSupabaseConfigured } from '@/lib/backend'
import { setNewPassword } from '@/lib/learner'
import { useSettings } from '@/lib/settings'
import { JoinForm } from './JoinPage'

export type WelcomeRole = 'student' | 'group' | 'teacher'
const ROLES: { role: WelcomeRole; icon: LucideIcon; online: boolean }[] = [
  { role: 'student', icon: UserRound, online: true },
  { role: 'group', icon: Users, online: false },
  { role: 'teacher', icon: GraduationCap, online: true },
]

/** The roles offered: without a backend only the class code (kept on this phone) works. */
export function rolesOffered(configured: boolean): WelcomeRole[] {
  return ROLES.filter((r) => configured || !r.online).map((r) => r.role)
}

const asRole = (v: string | null): WelcomeRole | null =>
  v === 'student' || v === 'group' || v === 'teacher' ? v : null

export function WelcomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const update = useSettings((s) => s.update)
  const signedIn = useAuth(isSignedIn)
  const authRole = useAuth((a) => a.role)
  const configured = isSupabaseConfigured
  const offered = rolesOffered(configured)
  const wanted = asRole(params.get('role'))
  const role = wanted && offered.includes(wanted) ? wanted : null
  const reset = params.get('reset') === '1' && configured
  const next = safeNext(params.get('next'), authRole === 'teacher' ? '/teacher' : '/')

  const finish = (how: 'done' | 'skipped') => {
    update({ privacyAccepted: true, welcome: how })
    navigate(next, { replace: true })
  }

  // Signed in (here, or already): straight on to where they were going. Not while setting a
  // new password: the reset link signs the browser in first.
  useEffect(() => {
    if (signedIn && !reset) {
      update({ privacyAccepted: true, welcome: 'done' })
      navigate(next, { replace: true })
    }
  }, [signedIn, reset, next, navigate, update])

  const choose = (r: WelcomeRole | null) => {
    const p = new URLSearchParams(params)
    if (r) p.set('role', r)
    else p.delete('role')
    p.delete('mode')
    setParams(p)
  }

  if (reset) return <ResetPassword onDone={() => finish('done')} />

  if (role) {
    return (
      <div className="mx-auto max-w-md space-y-5" data-testid={`welcome-${role}`}>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => choose(null)}>
            <ChevronLeft className="size-4" aria-hidden />
            {t('welcome.back')}
          </Button>
          <h1 className="text-lg font-bold">{t(`welcome.${role}`)}</h1>
        </div>
        {role === 'student' && (
          <Card>
            <LearnerAuthForm
              initialMode={params.get('mode') === 'in' ? 'in' : 'up'}
              onDone={() => finish('done')}
            />
          </Card>
        )}
        {role === 'group' && <JoinForm onJoined={() => finish('done')} />}
        {role === 'teacher' && (
          <>
            <p className="rounded-2xl bg-sun-50 p-3 text-sm">{t('welcome.teacherNote')}</p>
            <AuthCard />
          </>
        )}
        {role !== 'teacher' && <ContinueLink onClick={() => finish('skipped')} />}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6" data-testid="welcome">
      <h1 className="text-2xl font-bold">{t('welcome.title')}</h1>
      <Card>
        <WelcomeIntro />
      </Card>
      <section className="space-y-3" aria-labelledby="welcome-who">
        <h2 id="welcome-who" className="text-lg font-bold">
          {t('welcome.who')}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {ROLES.filter((r) => offered.includes(r.role)).map(({ role: r, icon: Icon }) => (
            <li key={r}>
              <RoleCard icon={Icon} title={t(`welcome.${r}`)} onClick={() => choose(r)}>
                {t(`welcome.${r}Body`)}
              </RoleCard>
            </li>
          ))}
        </ul>
        {!configured && <p className="text-sm text-ink-soft">{t('welcome.noBackend')}</p>}
      </section>
      <ContinueLink onClick={() => finish('skipped')} />
    </div>
  )
}

function RoleCard({
  icon: Icon,
  title,
  children,
  onClick,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full min-h-24 w-full flex-col items-start gap-1 rounded-2xl border-2 border-line bg-surface p-4 text-start transition-colors hover:border-ink"
    >
      <Icon className="size-6 text-accent-ink" aria-hidden />
      <span className="font-bold">{title}</span>
      <span className="text-sm text-ink-muted">{children}</span>
    </button>
  )
}

function ContinueLink({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1 border-t border-line pt-4">
      <Button variant="outline" block onClick={onClick}>
        {t('welcome.continue')}
        <ArrowRight className="size-4" aria-hidden />
      </Button>
      <p className="text-center text-xs text-ink-soft">{t('welcome.continueBody')}</p>
    </div>
  )
}

/** After the reset link (P8-315): the new password, then on into the app. */
function ResetPassword({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <Card className="mx-auto max-w-md space-y-3" data-testid="welcome-reset">
      <h1 className="text-lg font-bold">{t('welcome.resetTitle')}</h1>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setBusy(true)
          setMsg(null)
          void setNewPassword(password).then((r) => {
            setBusy(false)
            if (r.ok) onDone()
            else setMsg(authErrorText(t, r.message))
          })
        }}
      >
        <label className="block space-y-1.5">
          <span className="block text-sm font-bold">{t('account.password')}</span>
          <input
            className={input}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {t('welcome.resetSave')}
        </Button>
        {msg && <p className="text-sm text-danger">{msg}</p>}
      </form>
    </Card>
  )
}
