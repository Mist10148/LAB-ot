/**
 * Choosing a sandbox (P8-68, docs/plans/sandbox-mode.md §1): Virtual, Real lab or Mixed,
 * with the same radiogroup as the lesson mode picker. Under Virtual, Paper Mode is an
 * option when its flag is on: it opens the Paper pathway of a lesson that supports it.
 * Routed only when VITE_FEATURE_SANDBOX is on (the default; `false` drops it from the build).
 */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Blend, Box, Camera, PenLine, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { getLesson, tr } from '@/content'
import type { SandboxKind } from '@/features/sandbox/bench'
import { legacyPaperRedirect, PAPER_LESSON_IDS } from '@/features/paper/lessons'
import { flags } from '@/lib/flags'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const KINDS: { kind: SandboxKind; icon: LucideIcon }[] = [
  { kind: 'virtual', icon: Box },
  { kind: 'real', icon: Camera },
  { kind: 'mixed', icon: Blend },
]

export function SandboxStartPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const navigate = useNavigate()
  const [kind, setKind] = useState<SandboxKind>('virtual')

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t('sandbox.title')} subtitle={t('sandbox.subtitle')} />
      <Card className="space-y-4">
        <h2 id="sandbox-kind" className="text-lg font-bold">
          {t('sandbox.pickTitle')}
        </h2>
        <div className="space-y-2" role="radiogroup" aria-labelledby="sandbox-kind">
          {KINDS.map(({ kind: k, icon: Icon }) => {
            const on = kind === k
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(k)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition-colors',
                  on
                    ? 'border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-brand-950/50'
                    : 'border-line bg-surface hover:bg-surface-2',
                )}
              >
                <span
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-xl',
                    on
                      ? 'bg-brand-600 text-white dark:bg-brand-400 dark:text-brand-950'
                      : 'bg-surface-2 text-accent-ink',
                  )}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold">{t(`sandbox.kind_${k}`)}</span>
                  <span className="block text-sm text-ink-muted">
                    {t(`sandbox.kind_${k}_desc`)}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        {kind === 'virtual' && flags.paperMode && (
          <div className="space-y-2 rounded-2xl border border-line p-4">
            <p className="flex items-center gap-2 font-bold">
              <PenLine className="size-5" aria-hidden /> {t('sandbox.paperTitle')}
            </p>
            <p className="text-sm text-ink-muted">{t('sandbox.paperBody')}</p>
            <ul className="space-y-1">
              {PAPER_LESSON_IDS.map((id) => (
                <li key={id}>
                  <Link
                    to={legacyPaperRedirect(id)}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink underline"
                  >
                    {t('sandbox.paperLink', { lesson: tr(getLesson(id)?.title, locale) })}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button block size="lg" onClick={() => navigate(`/sandbox/${kind}`)}>
          {t('sandbox.start')}
        </Button>
      </Card>
    </div>
  )
}
