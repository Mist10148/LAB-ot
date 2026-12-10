import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  Boxes,
  ClipboardList,
  Clock,
  FlaskConical,
  Glasses,
  ListChecks,
  Play,
  Printer,
} from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { catalog, getLesson, materialById, tr, useLessonsVersion } from '@/content'
import type { Mode } from '@/content/types'
import { createSession } from '@/features/lesson/session'
import { availableModes } from '@/features/lesson/modes'
import {
  lessonSafety,
  needsAdultCheck,
  safeAlternatives,
  saveAdultAnswer,
  savedAdultAnswer,
  type AdultAnswer,
} from '@/features/lesson/adult'
import { useAssignment } from '@/features/classroom/store'
import { useAuth } from '@/lib/auth'
import { useCapabilities } from '@/lib/capabilities'
import { paperEligible } from '@/features/paper/lessons'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { supportsArMat } from '@/features/print/matSupport'
import { onRadioKey } from '@/lib/radioKeys'
import { useShallow } from 'zustand/react/shallow'
import { MaterialIcon } from '@/components/MaterialIcon'

const ICONS: Record<Mode, typeof FlaskConical> = {
  full_kit: FlaskConical,
  improvised: Boxes,
  virtual: Glasses,
}

/** Lesson overview + mode selection (FR-01, FR-02, PRD §8.2). */
export function LessonStartPage() {
  // Custom lessons may finish loading after the first render (B-99).
  useLessonsVersion()
  const { lessonId = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  // Only the fields this page shows: a device-check save must not re-render it (P8-161).
  const { locale, groupName, classCode } = useSettings(
    useShallow((s) => ({ locale: s.locale, groupName: s.groupName, classCode: s.classCode })),
  )
  const camera = useCapabilities((s) => s.camera)
  const checked = useCapabilities((s) => s.checked)
  const lesson = getLesson(lessonId)
  const assignment = useAssignment(lesson?.id)
  const classId = useAuth((s) => s.classId)
  const fromFinder = params.get('tier')
  // `?paper=1` comes from old Paper Mode links (`/lessons/:id/paper`, P5-14) and picks Virtual.
  const paperParam = params.get('paper') === '1'
  const invite = params.get('shared') === 'join' && lessonId === 'red-cabbage-ph'
  const [picked, setPicked] = useState<Mode | null>(
    fromFinder === 'virtual' || paperParam || invite ? 'virtual' : null,
  )
  const [busy, setBusy] = useState(false)
  const [startError, setStartError] = useState(false)
  const [adult, setAdult] = useState<AdultAnswer | null>(() => savedAdultAnswer(lessonId))

  if (!lesson) return <NotFoundCard message={t('errors.lessonNotFound')} />
  // A student alone asks once per lesson whether an adult is there (solo mode, S2 only).
  const askAdult = needsAdultCheck(lessonSafety(lesson, catalog), !!classId)
  const answer = (a: AdultAnswer) => {
    saveAdultAnswer(lesson.id, a)
    setAdult(a)
  }
  // The teacher's assignment can narrow the modes (P6-05); the camera decides what this phone can do.
  const modes = availableModes(lesson, { camera, allowed: assignment?.allowedModes })
  // Only ever start a mode that is actually offered on this device.
  const preferred: Mode = modes.includes('improvised') ? 'improvised' : (modes[0] ?? 'virtual')
  const mode: Mode = picked && modes.includes(picked) ? picked : preferred
  const setMode = setPicked
  // Paper Mode is a Virtual pathway, only for lessons that support it and only when the
  // flag and the teacher's assignment allow Virtual (P5-14). It is offered at the steps
  // whose setup can be drawn, inside the lesson (P7-21), so here it is only mentioned.
  const paperOk =
    modes.includes('virtual') && paperEligible(lesson, { allowed: assignment?.allowedModes })

  async function start(sharedIntent?: 'host' | 'join') {
    if (!lesson) return
    setBusy(true)
    setStartError(false)
    try {
      const s = await createSession(lesson, mode, {
        groupName,
        classCode,
        classId,
        assignmentId: assignment?.id ?? null,
      })
      navigate(
        `/play/${s.id}`,
        sharedIntent
          ? {
              state: {
                sharedIntent,
                helper: params.get('helper') ?? '',
                code: params.get('code') ?? '',
              },
            }
          : undefined,
      )
    } catch (err) {
      // Storage full or private mode: say so instead of leaving the button stuck.
      console.error('Sinag: could not start the lesson', err)
      setStartError(true)
      setBusy(false)
    }
  }

  const cost = lesson.kitGuide?.reduce((sum, k) => sum + k.estimatedCostPHP, 0)

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="space-y-5">
        <PageHeader
          eyebrow={t('finder.grade', { grades: lesson.gradeLevels.join(', ') })}
          title={tr(lesson.title, locale)}
          subtitle={tr(lesson.summary, locale)}
        />
        <div className="flex flex-wrap gap-2">
          <Badge>
            <Clock className="size-3.5" aria-hidden />{' '}
            {t('lessons.minutes', { n: lesson.durationMinutes })}
          </Badge>
          <Badge tone="info">
            <ListChecks className="size-3.5" aria-hidden />{' '}
            {t('lessons.steps', { n: lesson.stages.reduce((n, st) => n + st.steps.length, 0) })}
          </Badge>
          {cost != null && <Badge tone="sun">≈ ₱{cost}</Badge>}
          <Link
            to={`/lessons/${lesson.id}/kit`}
            className="inline-flex min-h-12 items-center gap-1 text-sm font-semibold text-accent-ink underline"
          >
            <ClipboardList className="size-4" aria-hidden /> {t('kit.open')}
          </Link>
        </div>

        <Card>
          <h2 className="mb-3 font-bold">{t('player.materials')}</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {lesson.materials.map((m) => (
              <li
                key={m.id}
                className={cn(
                  'flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm',
                  !m.required && 'text-ink-soft',
                )}
              >
                <MaterialIcon
                  id={m.materialIds[0]}
                  fallback={materialById.get(m.materialIds[0])?.icon}
                  className="size-7 text-lg"
                />
                <span className="flex-1">{tr(m.name, locale)}</span>
                {m.quantity > 1 && <span className="font-semibold">×{m.quantity}</span>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="space-y-4 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold">{t('lessons.chooseMode')}</h2>
        <div className="space-y-2" role="radiogroup" aria-label={t('lessons.chooseMode')}>
          {modes.map((m, i) => {
            const Icon = ICONS[m]
            const on = mode === m
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={on}
                // One tab stop; arrow keys move and choose (P8-160).
                tabIndex={on || (!modes.includes(mode) && i === 0) ? 0 : -1}
                onKeyDown={(e) => onRadioKey(e, i, modes, setMode)}
                onClick={() => setMode(m)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition-colors',
                  on
                    ? 'border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-brand-950/50'
                    : 'border-line bg-surface hover:bg-surface-2',
                )}
              >
                <span
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-xl',
                    on
                      ? 'bg-brand-600 text-white dark:bg-brand-400 dark:text-brand-950'
                      : 'bg-surface-2 text-accent-ink',
                  )}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold">{t(`lessons.mode_${m}`)}</span>
                  <span className="block text-sm text-ink-muted">
                    {t(`lessons.mode_${m}_desc`)}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        {mode === 'virtual' && supportsArMat(lesson) && (
          <div className="space-y-2 rounded-2xl border border-line bg-surface-2 p-4">
            <p className="text-sm text-ink-muted">{t('print.arLessonHint')}</p>
            <Link
              to={`/print?lesson=${encodeURIComponent(lesson.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center gap-2 font-semibold text-accent-ink underline"
            >
              <Printer className="size-5" aria-hidden /> {t('print.arOpen')}
            </Link>
          </div>
        )}
        {mode === 'virtual' && paperOk && (
          <p className="rounded-2xl border border-line bg-surface-2 p-3 text-sm" data-paper-note>
            {t('paper.startNote')}
          </p>
        )}
        {askAdult && (
          <div
            role="group"
            aria-labelledby="adult-q"
            className="space-y-3 rounded-2xl border-2 border-sun-400 bg-sun-50 p-4 dark:bg-sun-950/40"
          >
            <p id="adult-q" className="font-bold">
              {t('adult.question')}
            </p>
            <p className="text-sm text-ink-muted">{t('adult.why')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={adult === 'yes' ? 'primary' : 'outline'}
                aria-pressed={adult === 'yes'}
                onClick={() => answer('yes')}
              >
                {t('adult.yes')}
              </Button>
              <Button
                size="sm"
                variant={adult === 'no' ? 'primary' : 'outline'}
                aria-pressed={adult === 'no'}
                onClick={() => answer('no')}
              >
                {t('adult.no')}
              </Button>
            </div>
            {adult === 'yes' && <p className="text-sm">{t('adult.yesNote')}</p>}
            {adult === 'no' && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">{t('adult.noNote')}</p>
                <ul className="space-y-1">
                  {safeAlternatives(lesson, catalog).map((e) => (
                    <li key={e.id}>
                      <Link
                        to={`/lessons/${e.id}`}
                        className="text-sm font-semibold text-accent-ink underline"
                      >
                        {tr(e.title, locale)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {startError && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t('player.saveError')}
          </p>
        )}
        <Button
          size="lg"
          block
          onClick={() => void start()}
          disabled={busy || !checked || !modes.length || (askAdult && adult !== 'yes')}
        >
          <Play className="size-5" aria-hidden /> {t('lessons.start')}
        </Button>
        {mode === 'virtual' && lesson.id === 'red-cabbage-ph' && (
          <div className="space-y-2 rounded-2xl border border-line p-3">
            <p className="font-semibold">{t('sharedAr.startTogether')}</p>
            <p className="text-sm text-ink-muted">{t('sharedAr.startTogetherHint')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => void start('host')}
                disabled={busy || !checked || !modes.length || (askAdult && adult !== 'yes')}
              >
                {t('sharedAr.host')}
              </Button>
              <Button
                variant="outline"
                onClick={() => void start('join')}
                disabled={busy || !checked || !modes.length || (askAdult && adult !== 'yes')}
              >
                {t('sharedAr.join')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
