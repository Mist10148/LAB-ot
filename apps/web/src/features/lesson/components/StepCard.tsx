import { useEffect } from 'react'
import { Volume2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { tr } from '@/content'
import type { Step } from '@/content/types'
import { speak, stopSpeaking } from '@/lib/speech'
import { useSettings } from '@/lib/settings'
import { StepIllustration } from './StepIllustration'

/** Step instruction card with read-aloud (FR-04). */
export function StepCard({ step, stage }: { step: Step; stage: string }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const title = tr(step.title, locale)
  const text = tr(step.instruction, locale)
  // Don't keep reading the old step aloud after moving on.
  useEffect(() => () => stopSpeaking(), [step.id])
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <Badge tone="brand" className="uppercase">
          {t(`stage.${stage}`)}
        </Badge>
        <StepIllustration
          stage={stage}
          className="h-14 w-20 shrink-0 text-brand-700 dark:text-sun-300 sm:h-16 sm:w-24"
        />
      </div>
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-2xl font-extrabold leading-tight">{title}</h1>
        <button
          onClick={() => speak(`${title}. ${text}`, locale)}
          aria-label={t('ai.speak')}
          className="rounded-full bg-brand-50 p-3 text-accent-ink hover:bg-brand-100 dark:bg-surface-2 dark:hover:bg-surface"
        >
          <Volume2 className="size-5" />
        </button>
      </div>
      <p className="text-lg leading-relaxed text-ink">{text}</p>
      {step.teacherOnly && <Badge tone="warn">{t('player.teacherOnly')}</Badge>}
    </div>
  )
}
