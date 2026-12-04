import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Printer } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { NotFoundCard } from '@/components/NotFoundCard'
import { getLesson, tr } from '@/content'
import { PaperScan } from '@/features/paper/PaperScan'
import { SetupRecognition } from '@/features/paper/SetupRecognition'
import type { PixelImage } from '@/features/paper/scan'
import { PAPER_LESSON_IDS, PAPER_SHEET_PARAM } from '@/features/paper/lessons'
import { useSettings } from '@/lib/settings'

/**
 * Paper Mode preview for chemistry setups, starting with separating-mixtures: print the
 * setup sheet, draw the apparatus, scan and straighten the page (P7-02, P7-03), then name
 * the apparatus with AI on request or by hand, correct the diagram and check the setup
 * (P7-04, P7-05). The lesson's setup checklist stays available as the offline fallback.
 * Routed only when VITE_FEATURE_PAPER_MODE is on.
 */
export function PaperModePage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { lessonId = '' } = useParams()
  const lesson = getLesson(lessonId)
  const [checklist, setChecklist] = useState(false)
  const [page, setPage] = useState<PixelImage | null>(null)
  const checklistHeading = useRef<HTMLHeadingElement | null>(null)
  // Move focus to the checklist when it opens, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (checklist) checklistHeading.current?.focus()
  }, [checklist])

  if (!lesson || !PAPER_LESSON_IDS.includes(lesson.id)) return <NotFoundCard />

  return (
    <div className="space-y-6">
      <Link
        to={`/lessons/${lesson.id}`}
        className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink underline"
      >
        <ArrowLeft className="size-4" aria-hidden /> {t('paper.back')}
      </Link>
      <PageHeader
        eyebrow={tr(lesson.title, locale)}
        title={t('paper.title')}
        subtitle={t('paper.subtitle')}
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{t('paper.step1')}</h2>
            <Link
              to={`/print?sheet=${PAPER_SHEET_PARAM}`}
              className="inline-flex items-center gap-2 font-semibold text-accent-ink underline"
            >
              <Printer className="size-4" aria-hidden /> {t('paper.printLink')}
            </Link>
          </Card>
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{t('paper.step2')}</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t('paper.draw1')}</li>
              <li>{t('paper.draw2')}</li>
              <li>{t('paper.draw3')}</li>
            </ul>
            <p className="text-sm text-ink-muted">
              {t(`paper.lessonHints.${lesson.id}`, { defaultValue: '' })}
            </p>
          </Card>
        </div>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold">{t('paper.step3')}</h2>
          <PaperScan onFallback={() => setChecklist(true)} onScanned={setPage} />
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">{t('paper.step4')}</h2>
        <SetupRecognition lesson={lesson} page={page} onFallback={() => setChecklist(true)} />
      </Card>

      {checklist && (
        <Card className="space-y-3" aria-labelledby="paper-setup-title">
          <h2
            id="paper-setup-title"
            ref={checklistHeading}
            tabIndex={-1}
            className="text-lg font-bold"
          >
            {t('paper.setupTitle')}
          </h2>
          <p>{t('paper.setupIntro')}</p>
          <ul className="space-y-2">
            {lesson.materials.map((m) => (
              <li key={m.id}>
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1 size-4" />
                  <span>{tr(m.name, locale)}</span>
                </label>
              </li>
            ))}
          </ul>
          <Link
            to={`/lessons/${lesson.id}`}
            className="inline-block font-semibold text-accent-ink underline"
          >
            {t('paper.setupStart')}
          </Link>
        </Card>
      )}
    </div>
  )
}
