import { useEffect } from 'react'
import { Volume2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { tr } from '@/content'
import type { Step } from '@/content/types'
import { stopSpeaking } from '@/lib/speech'
import { useSettings } from '@/lib/settings'
import type { Locale } from '@/content/types'
import { useReadAloud } from '../useReadAloud'
import { useAuth } from '@/lib/auth'
import { StepIllustration } from './StepIllustration'

/** Step instruction card with read-aloud (FR-04). */
export function StepCard({
  step,
  stage,
  speechLocale,
  readAloud = true,
}: {
  step: Step
  stage: string
  /** Language to read in: the assignment's AI language, else the app's (B-130). */
  speechLocale?: Locale
  /** The device's Voice switch (solo mode). */
  readAloud?: boolean
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const reader = useReadAloud(speechLocale ?? locale)
  // With no class, the grown-up in the room does the adult steps (solo mode).
  const inClass = !!useAuth((a) => a.classId)
  const title = tr(step.title, locale)
  const text = tr(step.instruction, locale)
  // Don't keep reading the old step aloud after moving on.
  useEffect(() => () => stopSpeaking(), [step.id])
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <span className="rounded-full border-2 border-edge bg-tint-sky px-3 py-1 font-mono text-xs font-semibold tracking-[0.08em] text-ink uppercase">
          {t(`stage.${stage}`)}
        </span>
        <StepIllustration
          stage={stage}
          className="h-14 w-20 shrink-0 text-brand-700 dark:text-sun-300 sm:h-16 sm:w-24"
        />
      </div>
      <div className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 font-display text-2xl leading-tight font-extrabold tracking-tight text-balance">
          {title}
        </h1>
        {readAloud && (
          <button
            onClick={() => reader.read(`${title}. ${text}`)}
            aria-label={t('ai.speak')}
            className="grid size-12 shrink-0 place-items-center rounded-2xl border-[2.5px] border-edge bg-surface text-ink shadow-drop-sm hover:bg-surface-2 enabled:active:translate-x-[2px] enabled:active:translate-y-[2px] enabled:active:shadow-drop-press"
          >
            <Volume2 className="size-5" />
          </button>
        )}
      </div>
      <p className="text-lg leading-relaxed text-ink">{text}</p>
      {reader.note && (
        <p role="status" className="text-sm text-ink-soft">
          {reader.note}
        </p>
      )}
      {step.teacherOnly && (
        <Badge tone="warn">{t(inClass ? 'player.teacherOnly' : 'player.adultOnly')}</Badge>
      )}
    </div>
  )
}
