import { useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, PencilRuler, Printer } from 'lucide-react'
import { Card } from '@/components/ui/card'
import type { Lesson } from '@/content/types'
import { isSupabaseConfigured } from '@/lib/backend'
import { PAPER_SHEET_PARAM } from './lessons'
import { PaperLive } from './PaperLive'
import { PaperOverlay } from './PaperOverlay'
import { PaperScan } from './PaperScan'
import type { PixelImage, ScanMethod } from './scan'
import { SetupRecognition } from './SetupRecognition'
import type { PaperSetup } from '../../../../../supabase/functions/_shared/paper-setups.ts'

/**
 * Paper Mode inside the lesson player (P7-21): draw the current step's setup on the
 * printed sheet or any plain page (P7-22), scan it, name the apparatus (AI on request,
 * or by hand) and check it against this step's setup. It lives in the player, so the session, the step and the
 * progress stay as they are; the on-screen bench is always one tap away. Loaded only
 * when shown, since the scanner brings the marker detector.
 */
export function PaperStep({
  lesson,
  stepId,
  passed,
  onChecked,
  onChanged,
  onUseBench,
}: {
  lesson: Lesson
  /** The lesson step the session is on: it decides the setup to draw and check. */
  stepId: string
  /** This step's drawing already passed its setup check. */
  passed: boolean
  /** The setup the students checked; the player works out and saves its result. */
  onChecked: (setup: PaperSetup) => void
  /** The drawing changed, so its earlier result no longer counts (P7-25). */
  onChanged: () => void
  /** Do this step on the on-screen bench instead. */
  onUseBench: () => void
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState<PixelImage | null>(null)
  // The setup the students just checked, for marking it on their photo (P7-31). It is
  // forgotten when the drawing is edited or the page is photographed again.
  const [checked, setChecked] = useState<PaperSetup | null>(null)
  // Whether the page was found by the printed sheet's corner marks, and the live view's
  // camera (P7-07): only a printed sheet can be followed live, and the live view and a new
  // photo never hold the camera at once.
  const [method, setMethod] = useState<ScanMethod | null>(null)
  const [live, setLive] = useState(false)
  const scanned = (p: PixelImage | null, m?: ScanMethod) => {
    setPage(p)
    setMethod(p ? (m ?? null) : null)
    setChecked(null)
  }
  return (
    <Card className="space-y-5" data-paper-step={stepId}>
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <PencilRuler className="size-5 text-accent-ink" aria-hidden /> {t('paper.stepTitle')}
        </h2>
        <p>{t(`paper.stepHints.${stepId}`, { defaultValue: '' })}</p>
      </div>
      {passed && (
        <p role="status" className="flex items-start gap-2 font-semibold">
          <CheckCircle2 className="size-5 shrink-0 text-ok" aria-hidden /> {t('paper.stepPassed')}
        </p>
      )}

      <section className="space-y-2">
        <h3 className="font-bold">{t('paper.step1')}</h3>
        <p>{t('paper.paperChoice')}</p>
        {/* A new tab, so the lesson stays open on this step. */}
        <Link
          to={`/print?sheet=${PAPER_SHEET_PARAM}`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-2 font-semibold text-accent-ink underline"
        >
          <Printer className="size-4" aria-hidden /> {t('paper.printLink')}
        </Link>
      </section>
      <section className="space-y-2">
        <h3 className="font-bold">{t('paper.step2')}</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t('paper.draw1')}</li>
          <li>{t('paper.draw2')}</li>
          <li>{t('paper.drawSheet')}</li>
          <li>{t('paper.draw4')}</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h3 className="font-bold">{t('paper.step3')}</h3>
        <PaperScan
          onFallback={onUseBench}
          onScanned={scanned}
          onCameraStart={() => setLive(false)}
        />
      </section>
      <section className="space-y-2">
        <h3 className="font-bold">{t('paper.step4')}</h3>
        <SetupRecognition
          lesson={lesson}
          stepId={stepId}
          page={page}
          available={isSupabaseConfigured}
          onFallback={onUseBench}
          onChecked={(_result, setup) => {
            setChecked(setup)
            onChecked(setup)
          }}
          onChanged={() => {
            setChecked(null)
            onChanged()
          }}
        />
      </section>
      {passed && page && checked && (
        <section className="space-y-2">
          <h3 className="font-bold">{t('paper.overlayTitle')}</h3>
          <PaperOverlay page={page} setup={checked} />
          {method === 'markers' && (
            <PaperLive setup={checked} on={live} onChange={setLive} onFallback={onUseBench} />
          )}
        </section>
      )}
      <p className="text-sm text-ink-muted" data-overlay-planned>
        {t('paper.overlayPlanned')}
      </p>
    </Card>
  )
}
