import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PencilLine, RotateCcw, Send, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Lesson } from '@/content/types'
import { useSettings } from '@/lib/settings'
import {
  stepSpec,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import { encodePage, RecognitionError, recognizeSetup, type RecognitionFailure } from './recognize'
import type { PixelImage } from './scan'
import { SetupEditor } from './SetupEditor'
import type { SetupResult } from './setupCheck'
import { emptySetup } from './setupEdit'

type View =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'error'; reason: RecognitionFailure }
  | { kind: 'edit'; setup: PaperSetup; fromAi: boolean; ignored: number; key: number }

/**
 * Recognition the server has said is switched off (`AI_PAPER_SETUP`) or not set up, for
 * the rest of this visit: the Send button is replaced by a note instead of failing again.
 */
let recognitionOff = false
/** Tests only. */
export function resetRecognitionAvailability() {
  recognitionOff = false
}

/**
 * Naming and checking a drawn setup (P7-04, P7-05): on request, send the straightened
 * page for AI analysis, or enter the setup by hand; then correct it and check it against
 * the current step's setup (P7-21). Recognition, hand entry and the check are all scoped to
 * the lesson step the session is on (P7-23). An AI reply is only a draft: the students
 * review it, and only the deterministic check can pass the step. Recognition never blocks
 * the lesson: on any failure, hand entry and the on-screen bench stay available.
 */
export function SetupRecognition({
  lesson,
  stepId,
  page,
  onFallback,
  onChecked,
  onChanged,
  encode = encodePage,
  recognize = recognizeSetup,
  available = true,
}: {
  lesson: Lesson
  /** The lesson step the session is on; its setup model decides what can be drawn. */
  stepId: string
  /** The straightened sheet from the last successful scan, or null. */
  page: PixelImage | null
  /** Do the step on the on-screen bench instead. */
  onFallback: () => void
  /** Called with each setup check of the drawing. */
  onChecked?: (result: SetupResult, setup: PaperSetup) => void
  /** The drawing or its draft changed: any earlier check no longer counts (P7-25). */
  onChanged?: () => void
  /** Injectable for tests. */
  encode?: (page: PixelImage) => Promise<string>
  recognize?: typeof recognizeSetup
  /** False when this build has no AI service (no Supabase): hand entry only (P5-14). */
  available?: boolean
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const spec = stepSpec(lesson.id, stepId)
  const [view, setView] = useState<View>({ kind: 'idle' })
  const [off, setOff] = useState(() => !available || recognitionOff)
  const [online, setOnline] = useState(() => navigator.onLine)
  const abort = useRef<AbortController | null>(null)
  const seq = useRef(0)

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
      abort.current?.abort()
    }
  }, [])

  // A new scan replaces the page, so an earlier result no longer matches it. The first
  // run (opening the step, or coming back after a refresh) keeps a saved result.
  const lastPage = useRef(page)
  useEffect(() => {
    if (lastPage.current === page) return
    lastPage.current = page
    abort.current?.abort()
    setView((v) => (v.kind === 'edit' && !v.fromAi ? v : { kind: 'idle' }))
    onChanged?.()
  }, [page, onChanged])

  if (!spec) return null

  async function send() {
    if (!page) return
    if (!navigator.onLine) return setView({ kind: 'error', reason: 'offline' })
    const ctrl = new AbortController()
    abort.current = ctrl
    setView({ kind: 'sending' })
    try {
      const imageBase64 = await encode(page)
      const { setup, ignored } = await recognize(
        { lessonId: lesson.id, stepId, language: locale === 'fil' ? 'fil' : 'en', imageBase64 },
        ctrl.signal,
      )
      if (!ctrl.signal.aborted) {
        setView({ kind: 'edit', setup, fromAi: true, ignored, key: ++seq.current })
        onChanged?.()
      }
    } catch (e) {
      if (ctrl.signal.aborted) return
      const reason = e instanceof RecognitionError ? e.reason : 'provider'
      if (reason === 'not_enabled' || reason === 'not_configured') {
        recognitionOff = true
        setOff(true)
      }
      setView({ kind: 'error', reason })
    }
  }

  function cancel() {
    abort.current?.abort()
    setView({ kind: 'idle' })
  }

  const byHand = () => {
    setView({ kind: 'edit', setup: emptySetup(), fromAi: false, ignored: 0, key: ++seq.current })
    onChanged?.()
  }

  if (view.kind === 'edit')
    return (
      <div className="space-y-4">
        {view.ignored > 0 && (
          <p role="status" className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
            {t('paper.recognizeIgnored', { count: view.ignored })}
          </p>
        )}
        <SetupEditor
          key={view.key}
          lesson={lesson}
          spec={spec}
          stepId={stepId}
          initial={view.setup}
          fromAi={view.fromAi}
          onChecked={onChecked}
          onChanged={onChanged}
        />
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button
            variant="ghost"
            onClick={() => {
              setView({ kind: 'idle' })
              onChanged?.()
            }}
          >
            <RotateCcw className="size-4" aria-hidden /> {t('paper.startOver')}
          </Button>
          <Button variant="ghost" onClick={onFallback}>
            {t('paper.fallback')}
          </Button>
        </div>
      </div>
    )

  return (
    <div className="space-y-4">
      {off ? (
        <p role="status" data-recognition-off>
          {t('paper.recognizeUnavailable')}
        </p>
      ) : (
        <>
          <p>{t('paper.recognizeIntro')}</p>
          <p className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
            {t('paper.recognizeNotice')}
          </p>
          {!page && <p className="text-sm">{t('paper.recognizeNeedsScan')}</p>}
          {page && !online && <p role="status">{t('paper.recognizeError_offline')}</p>}
        </>
      )}

      {off ? (
        view.kind !== 'error' && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={byHand}>
              <PencilLine className="size-4" aria-hidden /> {t('paper.recognizeManual')}
            </Button>
            <Button variant="ghost" onClick={onFallback}>
              {t('paper.fallback')}
            </Button>
          </div>
        )
      ) : view.kind === 'sending' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status">{t('paper.recognizing')}</p>
          <Button variant="outline" onClick={cancel}>
            <X className="size-4" aria-hidden /> {t('paper.cancel')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void send()} disabled={!page || !online}>
            <Send className="size-4" aria-hidden /> {t('paper.recognizeSend')}
          </Button>
          <Button variant="outline" onClick={byHand}>
            <PencilLine className="size-4" aria-hidden /> {t('paper.recognizeManual')}
          </Button>
        </div>
      )}

      {view.kind === 'error' && (
        <div role="alert" className="space-y-3 rounded-2xl border-2 border-warn bg-surface-2 p-4">
          <p className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t(`paper.recognizeError_${view.reason}`)}
          </p>
          <div className="flex flex-wrap gap-2">
            {page && online && !off && view.reason !== 'unsupported_step' && (
              <Button onClick={() => void send()}>
                <RotateCcw className="size-4" aria-hidden /> {t('paper.retry')}
              </Button>
            )}
            <Button variant="outline" onClick={byHand}>
              {t('paper.recognizeManual')}
            </Button>
            <Button variant="outline" onClick={onFallback}>
              {t('paper.fallback')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
