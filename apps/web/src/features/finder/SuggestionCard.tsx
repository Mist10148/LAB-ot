import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, Clock, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { materialById, tr } from '@/content'
import { useSettings } from '@/lib/settings'
import type { Suggestion } from './score'

/** One explainable suggestion (FR-133): what we have, substitutions, what's missing. */
export function SuggestionCard({ s }: { s: Suggestion }) {
  const { t } = useTranslation()
  const locale = useSettings((st) => st.locale)
  const name = (id?: string) => (id ? tr(materialById.get(id)?.name, locale) : '')
  const have = s.required.filter((r) => r.how === 'have' || r.how === 'substitute').length
  const subs = s.required.filter((r) => r.how === 'substitute')

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <CardTitle>{tr(s.entry.title, locale)}</CardTitle>
          <CardText className="mt-1">{tr(s.entry.summary, locale)}</CardText>
        </div>
        {s.tier === 'ready' ? (
          <CheckCircle2 className="size-7 shrink-0 text-ok" aria-hidden />
        ) : s.tier === 'virtual' ? (
          <Sparkles className="size-7 shrink-0 text-sky-600" aria-hidden />
        ) : (
          <Clock className="size-7 shrink-0 text-warn" aria-hidden />
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Badge tone="brand">{t('finder.grade', { grades: s.entry.grades.join(', ') })}</Badge>
        <Badge tone={s.entry.safety === 'S1' ? 'ok' : 'warn'}>
          {s.entry.safety === 'S2' && <AlertTriangle className="size-3" aria-hidden />}
          {t(s.entry.safety === 'S1' ? 'finder.safetyS1' : 'finder.safetyS2')}
        </Badge>
        <Badge>{t('lessons.minutes', { n: s.entry.durationMinutes })}</Badge>
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold">
          {t('finder.have', { have, total: s.required.length })}
        </p>
        <Progress
          value={s.coverage * 100}
          label={t('finder.have', { have, total: s.required.length })}
        />
      </div>

      {subs.length > 0 && (
        <ul className="space-y-0.5 text-sm text-ink-muted">
          {subs.map((r) => (
            <li key={r.materialId}>
              ↔ {t('finder.uses', { item: name(r.via), role: name(r.materialId) })}
            </li>
          ))}
        </ul>
      )}

      {s.missing.length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3 text-sm">
          <p className="font-bold text-amber-900 dark:text-amber-200">{t('finder.missing')}</p>
          <ul className="mt-1 space-y-0.5">
            {s.missing.map((r) => (
              <li key={r.materialId}>
                <span aria-hidden>{materialById.get(r.materialId)?.icon} </span>
                <strong>{name(r.materialId)}</strong>
                {r.suggestion && <> · {t('finder.useInstead', { item: name(r.suggestion) })}</>}
                {r.how === 'virtual' && <> · {t('finder.canBeVirtual')}</>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-auto text-xs text-ink-soft">{tr(s.entry.competency, locale)}</p>

      {s.entry.hasLesson ? (
        <ButtonLink to={`/lessons/${s.entry.id}?tier=${s.tier}`} block>
          {t('finder.start')}
        </ButtonLink>
      ) : (
        <Button block variant="ghost" disabled>
          {t('finder.comingSoon')}
        </Button>
      )}
    </Card>
  )
}
