import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { LogOut, Plus, Target, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { isBundledLesson, lessons, tr } from '@/content'
import type { Mode } from '@/content/types'
import { LEARNER_ACCOUNT, signOut, teacherSignIn, teacherSignUp, useAuth } from '@/lib/auth'
import { flags } from '@/lib/flags'
import { useSettings, type HintLevel } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { LANGUAGE_NAMES } from '@/i18n'
import { errorKey } from './errors'
import {
  createAssignment,
  createClass,
  createGoal,
  deleteAssignment,
  goalProgress,
  listAssignments,
  listClasses,
  listGoals,
  setJoinOpen,
  type AiLanguage,
  type Assignment,
  type ClassRow,
  type Goal,
  type GoalMetric,
} from './api'

const input =
  'min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none'
const MODES: Mode[] = ['full_kit', 'improvised', 'virtual']

/** A teacher's sign-in and sign-up card; the welcome page reuses it (P8-313). */
export function AuthCard() {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const r =
      mode === 'in'
        ? await teacherSignIn(email, password)
        : await teacherSignUp(email, password, name)
    setBusy(false)
    if (!r.ok) setMsg(r.message === LEARNER_ACCOUNT ? t('teacherx.learnerAccount') : r.message)
    else if (mode === 'up' && !useAuth.getState().userId) setMsg(t('teacherx.checkEmail'))
  }

  return (
    <Card className="mx-auto max-w-md space-y-4">
      <div>
        <h2 className="text-lg font-bold">{t('teacherx.signInTitle')}</h2>
        <p className="text-sm text-ink-muted">{t('teacherx.signInBody')}</p>
      </div>
      <Segmented
        options={[
          { value: 'in', label: t('teacherx.signIn') },
          { value: 'up', label: t('teacherx.signUp') },
        ]}
        value={mode}
        onChange={setMode}
      />
      <form onSubmit={submit} className="space-y-3">
        {mode === 'up' && (
          <input
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('teacherx.displayName')}
            aria-label={t('teacherx.displayName')}
          />
        )}
        <input
          className={input}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('teacherx.email')}
          aria-label={t('teacherx.email')}
        />
        <input
          className={input}
          type="password"
          required
          minLength={8}
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('teacherx.password')}
          aria-label={t('teacherx.password')}
        />
        {msg && (
          <p role="alert" className="text-sm text-ink-muted">
            {msg}
          </p>
        )}
        <Button type="submit" block disabled={busy}>
          {mode === 'in' ? t('teacherx.signIn') : t('teacherx.signUp')}
        </Button>
      </form>
    </Card>
  )
}

function AssignmentForm({
  classId,
  onCreated,
  defaultHint = 'balanced',
}: {
  classId: string
  onCreated: (a: Assignment) => void
  /** The class's default hint level (P8-323). */
  defaultHint?: HintLevel
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  // Custom lessons exist only on this device, so students could not open them.
  const assignable = lessons.filter((l) => isBundledLesson(l.id))
  const [lessonId, setLessonId] = useState(assignable[0]?.id ?? '')
  const [modes, setModes] = useState<Mode[]>(MODES)
  const [hint, setHint] = useState<HintLevel>(defaultHint)
  const [lang, setLang] = useState<AiLanguage>('auto')
  const [voice, setVoice] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!modes.length) return
    setBusy(true)
    setErr(null)
    try {
      onCreated(
        await createAssignment({
          classId,
          lessonId,
          allowedModes: modes,
          hintLevel: hint,
          aiLanguage: lang,
          allowVoice: voice,
          opensAt: null,
          closesAt: null,
        }),
      )
    } catch (e2) {
      setErr(t(errorKey(e2)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-surface-2 p-3">
      <select
        className={input}
        value={lessonId}
        onChange={(e) => setLessonId(e.target.value)}
        aria-label={t('teacherx.lesson')}
      >
        {assignable.map((l) => (
          <option key={l.id} value={l.id}>
            {tr(l.title, locale)}
          </option>
        ))}
      </select>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-xs font-bold text-ink-soft">{t('teacherx.modes')}</legend>
        {MODES.map((m) => (
          <label
            key={m}
            className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={modes.includes(m)}
              onChange={(e) =>
                setModes((cur) => (e.target.checked ? [...cur, m] : cur.filter((x) => x !== m)))
              }
            />
            {t(`lessons.mode_${m}`)}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-bold text-ink-soft">
          {t('settings.hintLevel')}
          <select
            className={input}
            value={hint}
            onChange={(e) => setHint(e.target.value as HintLevel)}
          >
            {(['strict', 'balanced', 'supportive'] as const).map((h) => (
              <option key={h} value={h}>
                {t(`settings.hint_${h}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-bold text-ink-soft">
          {t('teacherx.aiLanguage')}
          <select
            className={input}
            value={lang}
            onChange={(e) => setLang(e.target.value as AiLanguage)}
          >
            <option value="auto">{t('teacherx.aiLanguageAuto')}</option>
            {(['en', 'fil'] as const).map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-brand-700"
          checked={voice}
          onChange={(e) => setVoice(e.target.checked)}
        />
        {t('teacherx.allowVoice')}
      </label>
      {err && <p className="text-sm text-danger">{err}</p>}
      <Button type="submit" size="sm" disabled={busy || !modes.length}>
        <Plus className="size-4" aria-hidden /> {t('teacherx.assign')}
      </Button>
    </form>
  )
}

function GoalPanel({ classId }: { classId: string }) {
  const { t } = useTranslation()
  const [goal, setGoal] = useState<Goal | null>(null)
  const [progress, setProgress] = useState(0)
  const [title, setTitle] = useState('')
  const [metric, setMetric] = useState<GoalMetric>('process_stars')
  const [target, setTarget] = useState(30)
  const [goalErr, setGoalErr] = useState<string | null>(null)

  useEffect(() => {
    let off = false
    listGoals(classId)
      .then(async (gs) => {
        if (off) return
        setGoal(gs[0] ?? null)
        if (gs[0]) setProgress(await goalProgress(gs[0].id))
      })
      .catch(() => {})
    return () => {
      off = true
    }
  }, [classId])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || target < 1) return
    setGoalErr(null)
    try {
      const g = await createGoal({ classId, title: title.trim(), metric, target })
      setGoal(g)
      setProgress(await goalProgress(g.id))
      setTitle('')
    } catch (e) {
      // Keep the form as is and say why.
      setGoalErr(t(errorKey(e)))
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-2 font-bold">
        <Target className="size-4 text-accent-ink" aria-hidden /> {t('challenge.classGoal')}
      </h3>
      {goal && (
        <div className="rounded-2xl bg-sun-50 p-3 dark:bg-sun-700/15">
          <p className="font-semibold">{goal.title}</p>
          <p className="text-sm text-ink-muted">
            {progress} / {goal.target} · {t(`teacherx.metric_${goal.metric}`)}
          </p>
        </div>
      )}
      <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_auto]">
        <input
          className={cn(input, 'sm:col-span-3')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t('challenge.classGoalTitle')}
          aria-label={t('teacherx.goalTitle')}
        />
        <select
          className={input}
          value={metric}
          onChange={(e) => setMetric(e.target.value as GoalMetric)}
          aria-label={t('teacherx.metric')}
        >
          {(['process_stars', 'safety_stars', 'lessons_completed'] as const).map((m) => (
            <option key={m} value={m}>
              {t(`teacherx.metric_${m}`)}
            </option>
          ))}
        </select>
        <input
          className={cn(input, 'w-24')}
          type="number"
          min={1}
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          aria-label={t('teacherx.target')}
        />
        <Button type="submit" variant="outline">
          {t('teacherx.setGoal')}
        </Button>
        {goalErr && (
          <p role="alert" className="text-sm font-semibold text-danger sm:col-span-3">
            {goalErr}
          </p>
        )}
      </form>
    </div>
  )
}

/**
 * Teacher class tools (P6-03, P6-04, P6-05, P7-11): sign in, classes and join codes,
 * assignments and the class goal. Renders nothing when Supabase is not configured.
 */
export function TeacherClassroom({
  classId,
  onClassChange,
  part = 'all',
}: {
  classId: string | null
  onClassChange: (id: string | null) => void
  /**
   * Today's Teacher page shows both cards. The Teacher area (P8-321) shows the class card on
   * Classes and the assignments card on Assignments: the same components, moved.
   */
  part?: 'all' | 'classes' | 'assignments'
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const role = useAuth((s) => s.role)
  const email = useAuth((s) => s.email)
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [newName, setNewName] = useState('')
  const [newGrade, setNewGrade] = useState<number | ''>(7)
  const [err, setErr] = useState<string | null>(null)
  const current = classes.find((c) => c.id === classId) ?? null

  const load = useCallback(async () => {
    try {
      const cs = await listClasses()
      setClasses(cs)
      if (cs.length && !cs.some((c) => c.id === classId)) onClassChange(cs[0].id)
    } catch (e) {
      setErr(t(errorKey(e)))
    }
  }, [classId, onClassChange, t])

  useEffect(() => {
    if (role === 'teacher') void load()
  }, [role, load])

  useEffect(() => {
    if (!classId || role !== 'teacher') return
    let off = false
    listAssignments(classId)
      .then((as) => !off && setAssignments(as))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [classId, role])

  // A learner's own account is signed in on this phone: the Teacher page is not for it.
  if (role === 'learner')
    return (
      <Card className="mx-auto max-w-md space-y-2">
        <p className="text-sm">{t('teacherx.learnerSignedIn')}</p>
        <Link to="/settings#account" className="text-sm font-semibold text-accent-ink underline">
          {t('account.title')}
        </Link>
      </Card>
    )
  // With the welcome page on, one sign-in page for everyone, which comes back here (P8-314).
  if (role !== 'teacher' && flags.welcome)
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <p className="text-sm">{t('teacherx.signInBody')}</p>
        <ButtonLink to="/welcome?role=teacher&next=/teacher">{t('teacherx.signIn')}</ButtonLink>
      </Card>
    )
  if (role !== 'teacher') return <AuthCard />

  async function addClass(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    try {
      const c = await createClass(newName.trim(), newGrade === '' ? null : newGrade)
      setClasses((cs) => [...cs, c])
      onClassChange(c.id)
      setNewName('')
    } catch (e2) {
      setErr(t(errorKey(e2)))
    }
  }

  async function toggleJoin() {
    if (!current) return
    try {
      await setJoinOpen(current.id, !current.joinOpen)
      setClasses((cs) => cs.map((c) => (c.id === current.id ? { ...c, joinOpen: !c.joinOpen } : c)))
    } catch (e2) {
      setErr(t(errorKey(e2)))
    }
  }

  const classCard = (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm text-ink-muted">{email}</p>
        <Button size="sm" variant="ghost" onClick={() => void signOut()}>
          <LogOut className="size-4" aria-hidden /> {t('teacherx.signOut')}
        </Button>
      </div>
      {classes.length === 0 && (
        <p className="text-sm" data-first-class>
          {t('teacherx.firstClass')}
        </p>
      )}
      {classes.length > 0 && (
        <select
          className={input}
          value={classId ?? ''}
          onChange={(e) => onClassChange(e.target.value || null)}
          aria-label={t('teacherx.class')}
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.gradeLevel ? ` · ${t('teacherx.grade', { n: c.gradeLevel })}` : ''}
            </option>
          ))}
        </select>
      )}
      {current && (
        <div className="rounded-[18px] border-[1.5px] border-ink/15 bg-sun-300 p-4 text-center text-[#1b1b2f] shadow-drop">
          <p className="font-mono text-xs font-semibold tracking-[0.08em] uppercase">
            {t('teacherx.joinCode')}
          </p>
          <p className="font-mono text-4xl font-extrabold tracking-[0.3em] sm:text-5xl">
            {current.joinCode}
          </p>
          <p className="mt-1 text-xs">{t('teacherx.joinHint')}</p>
          <button
            onClick={() => void toggleJoin()}
            className="mt-1 min-h-11 px-2 text-sm font-semibold underline"
          >
            {current.joinOpen ? t('teacherx.closeJoin') : t('teacherx.openJoin')}
          </button>
        </div>
      )}
      <form onSubmit={addClass} className="flex gap-2">
        <input
          className={input}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t('teacherx.newClass')}
          aria-label={t('teacherx.newClass')}
        />
        <input
          className={cn(input, 'w-20')}
          type="number"
          min={1}
          max={12}
          value={newGrade}
          onChange={(e) => setNewGrade(e.target.value ? Number(e.target.value) : '')}
          aria-label={t('settings.grade')}
        />
        <Button type="submit" variant="outline" aria-label={t('teacherx.newClass')}>
          <Plus className="size-4" aria-hidden />
        </Button>
      </form>
      {err && <p className="text-sm text-danger">{err}</p>}
    </Card>
  )
  const assignmentsCard = current && (
    <Card className="space-y-5">
      <div className="space-y-3">
        <h3 className="font-bold">{t('teacherx.assignments')}</h3>
        {assignments.length === 0 ? (
          <p className="text-sm text-ink-soft">{t('teacherx.noAssignments')}</p>
        ) : (
          <ul className="space-y-2">
            {assignments.map((a) => {
              const l = lessons.find((x) => x.id === a.lessonId)
              return (
                <li
                  key={a.id}
                  className="flex items-center gap-2 rounded-2xl border border-line p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{l ? tr(l.title, locale) : a.lessonId}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {a.allowedModes.map((m) => (
                        <Badge key={m}>{t(`lessons.mode_${m}`)}</Badge>
                      ))}
                      <Badge tone="info">{t(`settings.hint_${a.hintLevel}`)}</Badge>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('teacherx.remove')}
                    onClick={() =>
                      void deleteAssignment(a.id)
                        .then(() => setAssignments((as) => as.filter((x) => x.id !== a.id)))
                        .catch((e2: unknown) => setErr(t(errorKey(e2))))
                    }
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        <AssignmentForm
          // In the Teacher area a class change starts from that class's default hint.
          key={part === 'all' ? undefined : current.id}
          classId={current.id}
          defaultHint={current.defaultHintLevel}
          onCreated={(a) => setAssignments((as) => [...as, a])}
        />
      </div>
      <GoalPanel classId={current.id} />
    </Card>
  )

  if (part === 'classes') return classCard
  if (part === 'assignments')
    return (
      assignmentsCard || (
        <p className="text-sm text-ink-soft" role="status">
          {classes.length ? t('teacherArea.pickClass') : t('teacherx.firstClass')}
        </p>
      )
    )
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {classCard}
      {assignmentsCard}
    </div>
  )
}
