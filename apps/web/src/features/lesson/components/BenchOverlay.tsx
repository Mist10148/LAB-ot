import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBenchNote, useSpills } from '@/features/virtual/bench-shared'

/** How long a floating "what went wrong" phrase stays on the bench. */
export const TOAST_MS = 4500

/**
 * What sits on the bench itself, so nothing needs a scroll (P8-252, P8-253): a restart-step
 * icon in the upper left (its name shows on hover and to a screen reader), a short phrase
 * that floats up for a few seconds when something new goes wrong, and the "Click to wipe"
 * tip while the pointer is over a spill. The coach below the bench keeps the full message
 * and its buttons. The parent must be `relative`.
 */
export function BenchOverlay({
  messages,
  onRestart,
}: {
  /** Every current problem; a key that was not there before is what gets announced. */
  messages: readonly { key: string; text: string }[]
  onRestart: () => void
}) {
  const { t } = useTranslation()
  const hover = useSpills((s) => s.hover)
  const [toast, setToast] = useState<string | null>(null)
  const seen = useRef(new Set(messages.map((m) => m.key)))
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const now = new Set(messages.map((m) => m.key))
    const fresh = messages.filter((m) => !seen.current.has(m.key))
    seen.current = now
    if (fresh.length === 0) return
    setToast(fresh[fresh.length - 1].text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), TOAST_MS)
  }, [messages])
  useEffect(() => () => clearTimeout(timer.current), [])
  // The bench's hint line shows the sentence for what is wrong, then goes back to the usual
  // how-to-pour hint when it is fixed.
  const note = messages.length ? messages[messages.length - 1].text : null
  useEffect(() => {
    useBenchNote.getState().set(note)
    return () => useBenchNote.getState().set(null)
  }, [note])
  return (
    <>
      <button
        type="button"
        onClick={onRestart}
        title={t('player.restartStep')}
        aria-label={t('player.restartStep')}
        data-testid="restart-step"
        // A 44 px target around the same 36 px icon (WCAG 2.5.8, layout.e2e.ts; B-223).
        className="group absolute left-2 top-[calc(var(--stage-top,0px)+0.5rem)] z-10 grid size-11 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span className="grid size-9 place-items-center rounded-full bg-white/90 text-slate-900 shadow ring-1 ring-slate-300 group-hover:bg-white">
          <RotateCcw className="size-4" aria-hidden />
        </span>
      </button>
      {toast && (
        <p
          aria-hidden
          data-testid="bench-toast"
          className="pointer-events-none absolute left-1/2 top-[calc(var(--stage-top,0px)+0.75rem)] z-10 max-w-[80%] -translate-x-1/2 rounded-full border-2 border-amber-600 bg-amber-50 px-3 py-1 text-center text-sm font-semibold text-slate-900 shadow"
        >
          {toast}
        </p>
      )}
      {hover && (
        <span
          aria-hidden
          data-testid="wipe-tip"
          style={{ position: 'fixed', left: hover.x + 12, top: hover.y + 14 }}
          className="pointer-events-none z-50 rounded bg-slate-900 px-2 py-1 text-xs font-semibold text-white shadow"
        >
          {t('player.clickToWipe')}
        </span>
      )}
    </>
  )
}
