import { Lightbulb } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { askSecondOpinion, type SecondOpinion as Opinion } from './client'
import type { Locale } from '@/content/types'

interface Props {
  lessonId: string
  lessonTitle: string
  stepId: string
  regionLabel: string
  reading: string | null
  expected: string[]
  language: Locale
  /** Captures the colour-guide area (faces blurred). Null = nothing to send. */
  getImage: () => Promise<string | null>
}

/**
 * Advisory AI second opinion on a low-confidence colour check (P4-12). Shown only when
 * flags.secondOpinion is on; the verdict is a note and never changes the check result.
 */
export function SecondOpinion(p: Props) {
  const { t } = useTranslation()
  const [state, setState] = useState<'idle' | 'busy' | 'error' | Opinion>('idle')
  const abort = useRef<AbortController | null>(null)

  // A new step or region starts fresh; leaving cancels a pending request.
  useEffect(() => {
    setState('idle')
    return () => abort.current?.abort()
  }, [p.stepId, p.regionLabel])

  async function ask() {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setState('busy')
    // A timeout aborts the request too, but unlike a step change it must show the error.
    let timedOut = false
    try {
      const base64 = await p.getImage()
      if (!base64) throw new Error('no image')
      const timer = setTimeout(() => {
        timedOut = true
        ctrl.abort()
      }, 20_000)
      const res = await askSecondOpinion(
        {
          lessonId: p.lessonId,
          lessonTitle: p.lessonTitle,
          stepId: p.stepId,
          region: p.regionLabel,
          reading: p.reading,
          confidence: 0.3,
          expected: p.expected,
          language: p.language,
          image: { mimeType: 'image/jpeg', base64 },
        },
        ctrl.signal,
      ).finally(() => clearTimeout(timer))
      if (!ctrl.signal.aborted) setState(res)
    } catch {
      if (timedOut || !ctrl.signal.aborted) setState('error')
    }
  }

  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface-2 p-3 text-sm">
      {typeof state === 'object' ? (
        <div className="space-y-1" role="status">
          <p className="font-semibold text-ink">
            <Lightbulb className="mr-1 inline size-4 text-accent-ink" aria-hidden />
            {t(`secondOpinion.${state.verdict}`, { region: p.regionLabel })}
          </p>
          {state.note && <p className="text-ink-muted">{state.note}</p>}
          <p className="text-xs text-ink-soft">{t('secondOpinion.advisory')}</p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-ink-muted">{t('secondOpinion.prompt')}</p>
          <Button size="sm" variant="outline" onClick={ask} disabled={state === 'busy'}>
            <Lightbulb className="size-4" aria-hidden />
            {state === 'busy' ? t('secondOpinion.asking') : t('secondOpinion.ask')}
          </Button>
          {state === 'error' && (
            <p className="w-full text-xs text-warn" role="alert">
              {t('secondOpinion.error')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
