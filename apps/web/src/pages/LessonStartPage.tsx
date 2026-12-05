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
  PencilRuler,
  Play,
} from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { getLesson, materialById, tr, useLessonsVersion } from '@/content'
import type { Mode } from '@/content/types'
import { createSession } from '@/features/lesson/session'
import { useAssignment } from '@/features/classroom/store'
import { useAuth } from '@/lib/auth'
import { useCapabilities } from '@/lib/capabilities'
import { flags } from '@/lib/flags'
import { PAPER_LESSON_IDS } from '@/features/paper/lessons'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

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
  const { locale, groupName, classCode } = useSettings()
  const camera = useCapabilities((s) => s.camera)
  const checked = useCapabilities((s) => s.checked)
  const lesson = getLesson(lessonId)
  const assignment = useAssignment(lesson?.id)
  const classId = useAuth((s) => s.classId)
  const fromFinder = params.get('tier')
  const [picked, setPicked] = useState<Mode | null>(fromFinder === 'virtual' ? 'virtual' : null)
  const [busy, setBusy] = useState(false)
  const [startError, setStartError] = useState(false)

  if (!lesson) return <NotFoundCard message={t('errors.lessonNotFound')} />
  // The teacher's assignment can narrow the modes (P6-05); the camera decides what this phone can do.
  const modes = lesson.modes.filter(
    (m) => (m === 'virtual' || camera) && (!assignment || assignment.allowedModes.includes(m)),
  )
  // Only ever start a mode that is actually offered on this device.
  const preferred: Mode = modes.includes('improvised') ? 'improvised' : (modes[0] ?? 'virtual')
  const mode: Mode = picked && modes.includes(picked) ? picked : preferred
  const setMode = setPicked

  async function start() {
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
      navigate(`/play/${s.id}`)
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
            className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink underline"
          >
            <ClipboardList className="size-4" aria-hidden /> {t('kit.open')}
          </Link>
          {flags.paperMode && PAPER_LESSON_IDS.includes(lesson.id) && (
            <Link
              to={`/lessons/${lesson.id}/paper`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink underline"
            >
              <PencilRuler className="size-4" aria-hidden /> {t('paper.entry')}
            </Link>
          )}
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
                <span aria-hidden className="text-lg">
                  {materialById.get(m.materialIds[0])?.icon}
                </span>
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
          {modes.map((m) => {
            const Icon = ICONS[m]
            const on = mode === m
            return (
              <button
                key={m}
                role="radio"
                aria-checked={on}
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
        {startError && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t('player.saveError')}
          </p>
        )}
        <Button
          size="lg"
          block
          onClick={() => void start()}
          disabled={busy || !checked || !modes.length}
        >
          <Play className="size-5" aria-hidden /> {t('lessons.start')}
        </Button>
      </Card>
    </div>
  )
}
