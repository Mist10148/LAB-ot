import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { PencilRuler } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { paperPath } from './lessons'

/**
 * The way into Paper Mode from an open Virtual session (P5-14). It opens the same session,
 * so nothing restarts and the lesson's progress is kept. Shown only when `paperEligible`
 * says so; the caller decides.
 */
export function PaperEntry({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation()
  return (
    <Card className="space-y-2" data-paper-entry>
      <h2 className="flex items-center gap-2 font-bold">
        <PencilRuler className="size-5 text-accent-ink" aria-hidden /> {t('paper.entryTitle')}
      </h2>
      <p className="text-sm text-ink-muted">{t('paper.entryBody')}</p>
      <Link
        to={paperPath(sessionId)}
        className="inline-flex items-center gap-1 font-semibold text-accent-ink underline"
      >
        {t('paper.entryOpen')}
      </Link>
    </Card>
  )
}

/**
 * On the lesson page, once Virtual is chosen: the on-screen bench (or the plain steps,
 * when the lesson has no bench) or the Paper Mode setup drawing (P5-14).
 */
export function VirtualPathChoice({
  paper,
  onChange,
  hasBench,
}: {
  paper: boolean
  onChange: (paper: boolean) => void
  hasBench: boolean
}) {
  const { t } = useTranslation()
  const options = [
    {
      on: !paper,
      value: false,
      title: t('paper.pathScreen'),
      desc: t(hasBench ? 'paper.pathScreenBench' : 'paper.pathScreenSteps'),
    },
    { on: paper, value: true, title: t('paper.pathPaper'), desc: t('paper.pathPaperDesc') },
  ]
  return (
    <div className="space-y-2" role="radiogroup" aria-label={t('paper.pathLabel')}>
      <p className="text-sm font-bold">{t('paper.pathLabel')}</p>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.on}
          onClick={() => onChange(o.value)}
          className={
            'block w-full rounded-xl border-2 p-3 text-left text-sm transition-colors ' +
            (o.on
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
