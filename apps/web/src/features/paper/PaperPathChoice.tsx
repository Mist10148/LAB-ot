import { useTranslation } from 'react-i18next'
import type { PaperUse } from './stepResult'

/**
 * At a lesson step whose setup can be drawn (P7-21): draw it on paper, or do the step on
 * the on-screen bench. Shown only in a Virtual session; the step and progress stay the
 * same whichever is picked.
 */
export function PaperPathChoice({
  use,
  onChange,
}: {
  use: PaperUse
  onChange: (use: PaperUse) => void
}) {
  const { t } = useTranslation()
  const options: { value: PaperUse; title: string; desc: string }[] = [
    { value: 'paper', title: t('paper.pathPaper'), desc: t('paper.pathPaperDesc') },
    { value: 'bench', title: t('paper.pathBench'), desc: t('paper.pathBenchDesc') },
  ]
  return (
    <div className="space-y-2" role="radiogroup" aria-label={t('paper.pathLabel')} data-paper-path>
      <p className="text-sm font-bold">{t('paper.pathLabel')}</p>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={use === o.value}
          onClick={() => onChange(o.value)}
          className={
            'block w-full rounded-xl border-2 p-3 text-left text-sm transition-colors ' +
            (use === o.value
              ? 'border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-brand-950/50'
              : 'border-line bg-surface hover:bg-surface-2')
          }
        >
          <span className="block font-bold">{o.title}</span>
          <span className="block text-ink-muted">{o.desc}</span>
        </button>
      ))}
    </div>
  )
}
