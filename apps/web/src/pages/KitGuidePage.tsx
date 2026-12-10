import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Printer, ShieldAlert } from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { getLesson, materialById, tr } from '@/content'
import { useSettings } from '@/lib/settings'
import { MaterialIcon } from '@/components/MaterialIcon'

const peso = (n: number) => `₱${n.toLocaleString()}`

/** Printable kit guide for a lesson: shopping list, costs, substitutes and safety (P7-17). */
export function KitGuidePage() {
  const { lessonId = '' } = useParams()
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const lesson = getLesson(lessonId)
  if (!lesson) return <NotFoundCard message={t('errors.lessonNotFound')} />
  const kit = lesson.kitGuide ?? []
  const total = kit.reduce((n, k) => n + k.estimatedCostPHP, 0)
  const notes = Object.entries(lesson.safety.notes)

  return (
    <div className="mx-auto max-w-4xl space-y-6 print:max-w-none print:space-y-4">
      <div className="no-print flex items-center justify-between gap-2">
        <ButtonLink to={`/lessons/${lesson.id}`} variant="ghost" size="sm">
          <ArrowLeft className="size-4" aria-hidden /> {t('kit.back')}
        </ButtonLink>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden /> {t('kit.print')}
        </Button>
      </div>

      <PageHeader
        eyebrow={t('kit.title')}
        title={tr(lesson.title, locale)}
        subtitle={tr(lesson.summary, locale)}
      />
      {lesson.colorGuide && (
        <ButtonLink
          to={`/print?lesson=${lesson.id}`}
          variant="outline"
          size="sm"
          className="no-print"
        >
          <Printer className="size-4" aria-hidden /> {t('print.open')}
        </ButtonLink>
      )}

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:grid-cols-2">
        <Card className="space-y-3 print:break-inside-avoid print:shadow-none">
          <h2 className="font-bold">{t('kit.shopping')}</h2>
          {kit.length === 0 ? (
            <p className="text-sm text-ink-soft">{t('kit.noList')}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sr-only">
                <tr>
                  <th>{t('kit.item')}</th>
                  <th>{t('kit.cost')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {kit.map((k, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-2">
                      <span
                        className="mr-2 inline-block size-4 rounded border border-line align-middle print:border-black"
                        aria-hidden
                      />
                      {tr(k.item, locale)}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {peso(k.estimatedCostPHP)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line">
                  <td className="pt-2 font-bold">{t('kit.total')}</td>
                  <td className="pt-2 text-right text-lg font-extrabold tabular-nums text-accent-ink">
                    {peso(total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
          <p className="text-xs text-ink-soft">{t('kit.priceNote')}</p>
        </Card>

        <Card className="space-y-3 print:break-inside-avoid print:shadow-none">
          <h2 className="flex items-center gap-2 font-bold">
            <ShieldAlert className="size-5 text-danger" aria-hidden /> {t('kit.safety')}
          </h2>
          <ul className="space-y-2 text-sm">
            {notes.map(([id, n]) => (
              <li key={id} className="flex gap-2">
                <MaterialIcon hazard />
                <span>
                  {tr(n.text, locale)}
                  {n.teacherOnly && (
                    <Badge tone="warn" className="ml-1">
                      {t('kit.teacher')}
                    </Badge>
                  )}
                </span>
              </li>
            ))}
            {lesson.safety.forbidden.length > 0 && (
              <li className="rounded-xl bg-red-50 p-2 text-red-800 dark:bg-red-950/40 dark:text-red-200 print:bg-transparent print:text-black">
                {t('kit.forbidden')}
              </li>
            )}
          </ul>
        </Card>
      </div>

      <Card className="space-y-3 print:shadow-none">
        <h2 className="font-bold">{t('kit.materials')}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
          {lesson.materials.map((m) => {
            const main = materialById.get(m.materialIds[0])
            const subs = (main?.substitutes ?? [])
              .map((s) => ({ ...s, mat: materialById.get(s.id) }))
              .filter((s) => s.mat)
              .sort((a, b) => b.quality - a.quality)
            return (
              <li
                key={m.id}
                className="flex gap-3 rounded-2xl border border-line p-3 print:break-inside-avoid"
              >
                <MaterialIcon id={main?.id} fallback={main?.icon} className="size-8" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold">
                    {tr(m.name, locale)}
                    {m.quantity > 1 && <span className="text-ink-soft"> ×{m.quantity}</span>}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={m.required ? 'brand' : 'neutral'}>
                      {m.required ? t('kit.required') : t('kit.optional')}
                    </Badge>
                    {main?.virtual && <Badge tone="info">{t('kit.virtualOk')}</Badge>}
                  </div>
                  {subs.length > 0 && (
                    <p className="text-xs text-ink-muted">
                      <span className="font-semibold">{t('kit.insteadUse')} </span>
                      {subs.map((s) => tr(s.mat!.name, locale)).join(', ')}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
