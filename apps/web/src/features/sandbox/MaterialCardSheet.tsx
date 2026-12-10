import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Sheet } from '@/components/ui/sheet'
import { tr } from '@/content'
import type { Locale } from '@/content/types'
import type { MaterialCard } from './card'
import { MaterialIcon } from '@/components/MaterialIcon'

/** "What is this?": the material card in a sheet (P8-66). Every line comes from the data. */
export function MaterialCardSheet({
  card,
  locale,
  onClose,
}: {
  card: MaterialCard | null
  locale: Locale
  onClose: () => void
}) {
  const { t } = useTranslation()
  if (!card) return null
  const name = tr(card.name, locale)
  const uses = [...card.lessons.map((l) => l.id)]
  const others = card.experiments.filter((e) => !uses.includes(e.id))
  return (
    <Sheet open onClose={onClose} title={t('sandbox.cardTitle', { name })}>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <MaterialIcon
            fallback={card.icon}
            hazard={card.category === 'hazard'}
            className="size-10"
          />
          <Badge tone={card.category === 'hazard' ? 'danger' : 'neutral'}>
            {card.category === 'hazard'
              ? t('sandbox.cardHazard')
              : t(`materials.category_${card.category}`)}
          </Badge>
          {card.needsAdult && <Badge tone="warn">{t('sandbox.needsAdult')}</Badge>}
        </div>
        {card.role && (
          <section>
            <h3 className="font-bold">{t('sandbox.cardRole')}</h3>
            <p>{tr(card.role, locale)}</p>
          </section>
        )}
        {card.fact && (
          <section>
            <h3 className="font-bold">{t('sandbox.cardFact')}</h3>
            <p>{tr(card.fact, locale)}</p>
          </section>
        )}
        {card.handling.length > 0 && (
          <section>
            <h3 className="font-bold">{t('sandbox.cardHandling')}</h3>
            <ul className="list-disc space-y-1 pl-5">
              {card.handling.map((h) => (
                <li key={h.en}>{tr(h, locale)}</li>
              ))}
            </ul>
          </section>
        )}
        {card.neverMix.length > 0 && (
          <section className="rounded-xl border-2 border-danger/40 p-3">
            <h3 className="font-bold text-danger">{t('sandbox.cardNeverMix')}</h3>
            <ul className="space-y-2">
              {card.neverMix.map((n) => (
                <li key={`${n.source}-${n.with.en}`}>
                  <span className="font-semibold">{tr(n.with, locale)}</span>: {tr(n.why, locale)}{' '}
                  <span className="text-ink-muted">
                    ({t('sandbox.cardSource', { source: n.source })})
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="font-bold">{t('sandbox.cardUsedIn')}</h3>
          {card.lessons.length + others.length === 0 ? (
            <p className="text-ink-muted">{t('sandbox.cardNoUses')}</p>
          ) : (
            <ul className="space-y-1">
              {card.lessons.map((l) => (
                <li key={l.id}>
                  <Link
                    to={`/lessons/${l.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline"
                  >
                    {tr(l.title, locale)}
                  </Link>{' '}
                  <Badge tone="brand">{t('sandbox.cardLesson')}</Badge>
                </li>
              ))}
              {others.map((e) => (
                <li key={e.id}>{tr(e.title, locale)}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  )
}
