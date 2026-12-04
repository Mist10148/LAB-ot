import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Printer } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { NotFoundCard } from '@/components/NotFoundCard'
import { getLesson, tr } from '@/content'
import { CircuitBuilder } from '@/features/circuits/CircuitBuilder'
import { PaperScan } from '@/features/paper/PaperScan'
import { PAPER_LESSON_IDS, PAPER_SHEET_PARAM } from '@/features/paper/lessons'
import { useSettings } from '@/lib/settings'

/**
 * Paper Mode preview for the simple-circuits lesson (P7-02, P7-03): print the grid, draw,
 * scan and straighten the page. Reading the drawing (P7-04) comes later, so the digital
 * circuit board is offered as the way to test the circuit, and as the offline fallback.
 * Routed only when VITE_FEATURE_PAPER_MODE is on.
 */
export function PaperModePage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { lessonId = '' } = useParams()
  const lesson = getLesson(lessonId)
  const [board, setBoard] = useState(false)
  const boardHeading = useRef<HTMLHeadingElement | null>(null)
  // Move focus to the board when it opens, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (board) boardHeading.current?.focus()
  }, [board])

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
          </Card>
        </div>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold">{t('paper.step3')}</h2>
          <PaperScan onFallback={() => setBoard(true)} />
        </Card>
      </div>

      {board && (
        <Card className="space-y-3" aria-labelledby="paper-board-title">
          <h2 id="paper-board-title" ref={boardHeading} tabIndex={-1} className="text-lg font-bold">
            {t('paper.boardTitle')}
          </h2>
          <CircuitBuilder storeKey={`paper-${lesson.id}`} />
        </Card>
      )}
    </div>
  )
}
