import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  Repeat2,
  Box,
  Lightbulb,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { materialById, tr } from '@/content'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import type { Availability, Suggestion } from './score'
import { suggestionHref } from './virtualRoute'
import { MaterialIcon } from '@/components/MaterialIcon'

const TIER_ICON = {
  ready: <CheckCircle2 className="size-7 shrink-0 text-ok" aria-hidden />,
  almost: <Clock className="size-7 shrink-0 text-warn" aria-hidden />,
  virtual: <Box className="size-7 shrink-0 text-lavender-ink dark:text-[#d9d6ff]" aria-hidden />,
  hidden: null,
}

/**
 * One explainable suggestion (FR-133): why it fits (grade, safety, time), what the group
 * already has, what it substitutes, and what is still missing with a cheap fix.
 */
export function SuggestionCard({
  s,
  reason,
  canVirtual = false,
}: {
  s: Suggestion
  reason?: string
  /** The lesson has Virtual mode and the teacher's assignment allows it (P5-13). */
  canVirtual?: boolean
}) {
  const { t } = useTranslation()
  const locale = useSettings((st) => st.locale)
  const name = (id?: string) => (id ? tr(materialById.get(id)?.name, locale) : '')
  const icon = (id: string) => <MaterialIcon id={id} fallback={materialById.get(id)?.icon} />
  // A virtual-tier card starts the whole lesson in Virtual mode. Missing items are never
  // offered as virtual stand-ins for a physical setup (P5-13).
  const virtualMode = s.tier === 'virtual' && canVirtual
  const haveCount = s.required.filter((r) => r.how === 'have' || r.how === 'substitute').length
  const chip = (r: Availability) => {
    if (r.how === 'have')
      return (
        <li key={r.materialId} className="flex items-center gap-1.5">
          <Check className="size-4 shrink-0 text-ok" aria-hidden />
          <span aria-hidden>{icon(r.materialId)}</span> {name(r.materialId)}
          {r.need && r.need > 1 ? ` ×${r.need}` : ''}
        </li>
      )
    if (r.how === 'substitute')
      return (
        <li key={r.materialId} className="flex items-center gap-1.5">
          <Repeat2 className="size-4 shrink-0 text-accent-ink" aria-hidden />
          {t('finder.uses', { item: name(r.via), role: name(r.materialId) })}
        </li>
      )
    return null
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>{tr(s.entry.title, locale)}</CardTitle>
          <CardText className="mt-1">{tr(s.entry.summary, locale)}</CardText>
        </div>
        {TIER_ICON[s.tier]}
      </div>

      {reason && (
        <p className="rounded-[12px] border-l-[3px] border-clay-peach bg-tint-peach/60 px-3 py-2 text-sm text-ink">
          <Lightbulb className="mr-1 inline size-4 text-peach-ink" aria-hidden />
          {reason}
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        <Badge tone={s.fit >= 1 ? 'ok' : 'brand'}>
          <GraduationCap className="size-3" aria-hidden />
          {t('finder.grade', { grades: s.entry.grades.join(', ') })}
        </Badge>
        <Badge tone={s.entry.safety === 'S1' ? 'ok' : 'warn'}>
          {s.entry.safety === 'S2' && <AlertTriangle className="size-3" aria-hidden />}
          {t(s.entry.safety === 'S1' ? 'finder.safetyS1' : 'finder.safetyS2')}
        </Badge>
        <Badge>{t('lessons.minutes', { n: s.entry.durationMinutes })}</Badge>
        {s.entry.hasLesson && <Badge tone="info">{t('finder.guided')}</Badge>}
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold">
          {t('finder.have', { have: haveCount, total: s.required.length })}
        </p>
        {/* The bar agrees with the count above it ("0 of 3" is an empty bar); the ranking
            still weighs items that are easy to get. */}
        <Progress
          value={s.required.length ? (haveCount / s.required.length) * 100 : 100}
          label={t('finder.have', { have: haveCount, total: s.required.length })}
        />
      </div>

      {s.required.some((r) => r.how === 'have' || r.how === 'substitute') && (
        <ul className="grid gap-1 text-sm text-ink-muted sm:grid-cols-2">{s.required.map(chip)}</ul>
      )}

      {s.missing.length > 0 && (
        <div
          className={cn(
            'rounded-xl p-3 text-sm',
            virtualMode ? 'bg-sky-50 dark:bg-sky-950/40' : 'bg-amber-50 dark:bg-amber-950/40',
          )}
        >
          <p className="font-bold text-amber-900 dark:text-amber-200">
            {virtualMode ? t('finder.missingVirtual') : t('finder.missing')}
          </p>
          <ul className="mt-1 space-y-0.5">
            {s.missing.map((r) => (
              <li key={r.materialId}>
                <span aria-hidden>{icon(r.materialId)} </span>
                <strong>{name(r.materialId)}</strong>
                {r.how === 'partial' && (
                  <> · {t('finder.partial', { have: r.count, need: r.need })}</>
                )}
                {r.how === 'substitute' && (
                  <> · {t('finder.weakSubstitute', { item: name(r.via) })}</>
                )}
                {r.suggestion && r.how !== 'substitute' && (
                  <> · {t('finder.useInstead', { item: name(r.suggestion) })}</>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-auto text-xs text-ink-soft">{tr(s.entry.competency, locale)}</p>

      {s.entry.hasLesson ? (
        <ButtonLink
          to={suggestionHref(s, canVirtual)}
          block
          variant={virtualMode ? 'secondary' : 'primary'}
          // Virtual / AR is lavender wherever it appears.
          className={virtualMode ? 'bg-clay-lavender hover:bg-[#dcdcf7]' : undefined}
        >
          {virtualMode ? (
            <>
              <Box className="size-4" aria-hidden /> {t('finder.tryVirtual')}
            </>
          ) : (
            <>
              {t('finder.start')} <ArrowRight className="size-4" aria-hidden />
            </>
          )}
        </ButtonLink>
      ) : (
        <Button block variant="ghost" disabled>
          {t('finder.comingSoon')}
        </Button>
      )}
    </Card>
  )
}
