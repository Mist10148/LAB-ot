import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bot, Lightbulb, ListChecks, X } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/button'

/**
 * The AI Lab Guide's gentle prompt in the sandbox (P8-72): it appears only once the
 * matcher is confident, offers a hint, the next useful step, the guided lesson or a chat,
 * and never takes over the bench. "Not now" hides it until the guess changes; "Don't ask
 * again" hides it for this session.
 */
export function SandboxGuide({
  title,
  hint,
  next,
  lessonId,
  onAsk,
  onLater,
  onNever,
}: {
  /** The experiment the matcher recognised, in the current language. */
  title: string
  /** A prepared hint from the lesson data, or null. */
  hint: string | null
  /** The next useful step, worded from the data. */
  next: string
  lessonId?: string
  onAsk: () => void
  onLater: () => void
  onNever: () => void
}) {
  const { t } = useTranslation()
  const [shown, setShown] = useState<'hint' | 'next' | null>(null)
  return (
    <aside
      aria-labelledby="sandbox-guide-h"
      className="space-y-3 rounded-2xl border-2 border-brand-300 bg-brand-50 p-4 dark:border-brand-700 dark:bg-brand-950/40"
    >
      <div className="flex items-start justify-between gap-2">
        <p id="sandbox-guide-h" className="flex items-center gap-2 font-bold">
          <Bot className="size-5 shrink-0" aria-hidden />
          {t('sandbox.guideGuess', { title })}
        </p>
        <button
          type="button"
          onClick={onLater}
          aria-label={t('sandbox.guideLater')}
          className="-m-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-2"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {hint && (
          <Button size="sm" variant="outline" onClick={() => setShown('hint')}>
            <Lightbulb className="size-4" aria-hidden /> {t('sandbox.guideHint')}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => setShown('next')}>
          <ListChecks className="size-4" aria-hidden /> {t('sandbox.guideNext')}
        </Button>
        {lessonId && (
          <ButtonLink to={`/lessons/${lessonId}`} size="sm" variant="outline">
            {t('sandbox.guideLesson')}
          </ButtonLink>
        )}
        <Button size="sm" variant="outline" onClick={onAsk}>
          <Bot className="size-4" aria-hidden /> {t('sandbox.guideAsk')}
        </Button>
      </div>
      <p aria-live="polite" className="text-sm">
        {shown === 'hint' ? hint : shown === 'next' ? next : ''}
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" className="min-h-11 font-semibold underline" onClick={onLater}>
          {t('sandbox.guideLater')}
        </button>
        <button type="button" className="min-h-11 font-semibold underline" onClick={onNever}>
          {t('sandbox.guideNever')}
        </button>
      </div>
    </aside>
  )
}
