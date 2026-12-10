/**
 * One welcome and sign-in page for everyone (P8-312 to P8-317, VITE_FEATURE_WELCOME, on by
 * default since P8-331; docs/plans/sign-in-and-teacher-area.md). It fits one screen: Baso, the
 * language and three short privacy points (the first-run card's own block, Zneb's work), then
 * Start (no account) and a row of other ways in: a class group (JoinForm), a student on their
 * own (LearnerAuthForm) or a teacher (AuthCard). The same forms and auth functions as before,
 * so a class is still a group account (AD-6). With no backend, only the class code (kept on
 * this phone) and Start show.
 *
 *   /welcome?role=student|group|teacher&next=/path   /signin and /signup lead here too.
 *   /welcome?reset=1                                  the password reset link lands here.
 */
import { useEffect, useState } from 'react'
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
import { Baso } from '@/components/mascot/Baso'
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
import { cn } from '@/lib/utils'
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
      <div className="mx-auto max-w-md space-y-4" data-testid={`welcome-${role}`}>
        <header className="flex items-center gap-2">
          <Button variant="ghost" className="-ms-2 px-2" onClick={() => choose(null)}>
            <ChevronLeft className="size-5" aria-hidden />
            {t('welcome.back')}
          </Button>
          <Baso pose="hello" className="ms-auto w-10" />
          <h1 className="font-display text-lg leading-tight font-extrabold">
            {t(`welcome.${role}`)}
          </h1>
        </header>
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

  // Joining a class is the common way in, so it comes first in the row.
  const ways = [...ROLES]
    .sort((a, b) => Number(b.role === 'group') - Number(a.role === 'group'))
    .filter((r) => offered.includes(r.role))
  // One screen, no scrolling (360x740 up): the intro, then Start and the other ways in. On a
  // laptop the two halves sit side by side in one card.
  return (
    <div className="mx-auto max-w-md lg:max-w-4xl" data-testid="welcome">
      <Card className="sm:p-6 lg:grid lg:grid-cols-2 lg:gap-10 lg:p-8">
        <div>
          <WelcomeIntro title={t('welcome.title')} />
        </div>
        <div className="mt-5 flex flex-col justify-center lg:mt-0 lg:border-s-2 lg:border-line lg:ps-10">
          <Button block size="lg" onClick={() => finish('skipped')}>
            {t('welcome.start')}
            <ArrowRight className="size-5" aria-hidden />
          </Button>
          <p className="mt-1.5 text-center text-xs text-ink-soft">{t('welcome.startBody')}</p>
          <section className="mt-4 border-t-2 border-line pt-3" aria-labelledby="welcome-more">
            <h2 id="welcome-more" className="text-center text-sm font-bold text-ink-muted">
              {t('welcome.more')}
            </h2>
            <ul
              className={cn(
                'mt-2 grid gap-2',
                ways.length === 3 ? 'grid-cols-3' : ways.length === 2 ? 'grid-cols-2' : '',
              )}
            >
              {ways.map(({ role: r, icon: Icon }) => (
                <li key={r}>
                  <button
                    type="button"
                    onClick={() => choose(r)}
                    className={cn(
                      'flex h-full min-h-12 w-full items-center justify-center gap-2 rounded-[14px] border-2 border-edge bg-surface px-2 py-2 text-sm leading-tight font-bold text-ink transition-colors hover:bg-surface-2',
                      ways.length === 3 && 'flex-col gap-1 text-center',
                    )}
                  >
                    <Icon className="size-5 shrink-0 text-accent-ink" aria-hidden />
                    {t(`welcome.${r}Short`)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Card>
    </div>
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
