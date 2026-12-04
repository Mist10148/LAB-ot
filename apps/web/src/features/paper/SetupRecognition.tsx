import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PencilLine, RotateCcw, Send, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Lesson } from '@/content/types'
import { useSettings } from '@/lib/settings'
import {
  PAPER_SETUPS,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import { encodePage, RecognitionError, recognizeSetup, type RecognitionFailure } from './recognize'
import type { PixelImage } from './scan'
import { SetupEditor } from './SetupEditor'
import { emptySetup } from './setupEdit'

type View =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'error'; reason: RecognitionFailure }
  | { kind: 'edit'; setup: PaperSetup; fromAi: boolean; key: number }

/**
 * Step 4 of Paper Mode (P7-04, P7-05): on request, send the straightened page for AI
 * analysis, or enter the setup by hand; then correct and check it. Recognition never
 * blocks the lesson: on any failure the setup checklist, hand entry and the guided lesson
 * stay available.
 */
export function SetupRecognition({
  lesson,
  page,
  onFallback,
  encode = encodePage,
  recognize = recognizeSetup,
}: {
  lesson: Lesson
  /** The straightened sheet from the last successful scan, or null. */
  page: PixelImage | null
  onFallback: () => void
  /** Injectable for tests. */
  encode?: (page: PixelImage) => Promise<string>
  recognize?: typeof recognizeSetup
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const spec = PAPER_SETUPS[lesson.id]
  const [view, setView] = useState<View>({ kind: 'idle' })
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

  // A new scan replaces the page, so an earlier result no longer matches it.
  useEffect(() => {
    abort.current?.abort()
    setView((v) => (v.kind === 'edit' && !v.fromAi ? v : { kind: 'idle' }))
  }, [page])

  if (!spec) return null

  async function send() {
    if (!page) return
    if (!navigator.onLine) return setView({ kind: 'error', reason: 'offline' })
    const ctrl = new AbortController()
    abort.current = ctrl
    setView({ kind: 'sending' })
    try {
      const imageBase64 = await encode(page)
      const setup = await recognize(
        { lessonId: lesson.id, language: locale === 'fil' ? 'fil' : 'en', imageBase64 },
        ctrl.signal,
      )
      if (!ctrl.signal.aborted) setView({ kind: 'edit', setup, fromAi: true, key: ++seq.current })
    } catch (e) {
      if (ctrl.signal.aborted) return
      const reason = e instanceof RecognitionError ? e.reason : 'provider'
      setView({ kind: 'error', reason })
    }
  }

  function cancel() {
    abort.current?.abort()
    setView({ kind: 'idle' })
  }

  const byHand = () =>
    setView({ kind: 'edit', setup: emptySetup(), fromAi: false, key: ++seq.current })

  if (view.kind === 'edit')
    return (
      <div className="space-y-4">
        <SetupEditor
          key={view.key}
          lesson={lesson}
          spec={spec}
          initial={view.setup}
          fromAi={view.fromAi}
        />
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button variant="ghost" onClick={() => setView({ kind: 'idle' })}>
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
      <p>{t('paper.recognizeIntro')}</p>
      <p className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
        {t('paper.recognizeNotice')}
      </p>
      {!page && <p className="text-sm">{t('paper.recognizeNeedsScan')}</p>}
      {page && !online && <p role="status">{t('paper.recognizeError_offline')}</p>}

      {view.kind === 'sending' ? (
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
            {page && online && (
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
