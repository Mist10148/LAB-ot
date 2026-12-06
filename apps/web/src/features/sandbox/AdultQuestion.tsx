import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { AdultAnswer } from '@/features/lesson/adult'

/**
 * "Is an adult with you?" for a student alone (PRIVACY-AND-SAFETY §2.5), with the same
 * words as the lesson start page. In the sandbox, No keeps the materials that need an
 * adult greyed out; everything else stays open.
 */
export function AdultQuestion({
  answer,
  onAnswer,
}: {
  answer: AdultAnswer | null
  onAnswer: (a: AdultAnswer) => void
}) {
  const { t } = useTranslation()
  return (
    <div
      role="group"
      aria-labelledby="sandbox-adult-q"
      className="space-y-3 rounded-2xl border-2 border-sun-400 bg-sun-50 p-4 dark:bg-sun-950/40"
    >
      <p id="sandbox-adult-q" className="font-bold">
        {t('adult.question')}
      </p>
      <p className="text-sm text-ink-muted">{t('sandbox.adultWhy')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={answer === 'yes' ? 'primary' : 'outline'}
          aria-pressed={answer === 'yes'}
          onClick={() => onAnswer('yes')}
        >
          {t('adult.yes')}
        </Button>
        <Button
          size="sm"
          variant={answer === 'no' ? 'primary' : 'outline'}
          aria-pressed={answer === 'no'}
          onClick={() => onAnswer('no')}
        >
          {t('adult.no')}
        </Button>
      </div>
      {answer === 'no' && <p className="text-sm font-semibold">{t('sandbox.adultBlocked')}</p>}
    </div>
  )
}
