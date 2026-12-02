import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Boxes, FlaskConical, Glasses } from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Button } from '@/components/ui/button'
import { Card, CardText } from '@/components/ui/card'
import { getLesson, materialById, tr } from '@/content'
import type { Mode } from '@/content/types'
import { createSession } from '@/features/lesson/session'
import { useCapabilities } from '@/lib/capabilities'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const ICONS: Record<Mode, typeof FlaskConical> = { full_kit: FlaskConical, improvised: Boxes, virtual: Glasses }

/** Lesson overview + mode selection (FR-01, FR-02, PRD §8.2). */
export function LessonStartPage() {
  const { lessonId = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { locale, groupName, classCode } = useSettings()
  const camera = useCapabilities((s) => s.camera)
  const checked = useCapabilities((s) => s.checked)
  const lesson = getLesson(lessonId)
  const fromFinder = params.get('tier')
  const [picked, setPicked] = useState<Mode | null>(fromFinder === 'virtual' ? 'virtual' : null)
  const [busy, setBusy] = useState(false)

  if (!lesson) return <NotFoundCard message={t('errors.lessonNotFound')} />
  const modes = lesson.modes.filter((m) => m === 'virtual' || camera)
  // Only ever start a mode that is actually offered on this device.
  const preferred: Mode = modes.includes('improvised') ? 'improvised' : (modes[0] ?? 'virtual')
  const mode: Mode = picked && modes.includes(picked) ? picked : preferred
  const setMode = setPicked

  async function start() {
    if (!lesson) return
    setBusy(true)
    const s = await createSession(lesson, mode, groupName, classCode)
    navigate(`/play/${s.id}`)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{tr(lesson.title, locale)}</h1>
      <p className="text-slate-700">{tr(lesson.summary, locale)}</p>

      <Card>
        <h2 className="mb-2 font-bold">{t('player.materials')}</h2>
        <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          {lesson.materials.map((m) => (
            <li key={m.id} className={cn(!m.required && 'text-slate-500')}>
              <span aria-hidden>{materialById.get(m.materialIds[0])?.icon} </span>
              {tr(m.name, locale)}
              {m.quantity > 1 && ` ×${m.quantity}`}
            </li>
          ))}
        </ul>
        {lesson.kitGuide && (
          <CardText className="mt-2">
            ≈ ₱{lesson.kitGuide.reduce((s, k) => s + k.estimatedCostPHP, 0)}
          </CardText>
        )}
      </Card>

      <h2 className="text-lg font-bold">{t('lessons.chooseMode')}</h2>
      <div className="space-y-2" role="radiogroup">
        {modes.map((m) => {
          const Icon = ICONS[m]
          return (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl border-2 bg-white p-4 text-left',
                mode === m ? 'border-brand-700 ring-4 ring-brand-500/20' : 'border-slate-200',
              )}
            >
              <Icon className="size-8 shrink-0 text-brand-700" aria-hidden />
              <span>
                <span className="block font-bold">{t(`lessons.mode_${m}`)}</span>
                <span className="block text-sm text-slate-600">{t(`lessons.mode_${m}_desc`)}</span>
              </span>
            </button>
          )
        })}
      </div>

      <Button size="lg" block onClick={start} disabled={busy || !checked || !modes.length}>
        {t('lessons.start')}
      </Button>
    </div>
  )
}
