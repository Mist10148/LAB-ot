/**
 * The scan's corrections on this phone, per label (P8-136, docs/plans/detection-accuracy.md
 * §9): which items the group had to fix most, so the team knows what to photograph and
 * retrain first. Labels only, never synced; a CSV for the team. Linked from Settings.
 */
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { correctionsCsv, summarize } from '@/features/detection/corrections'
import { downloadText } from '@/features/dashboard/csv'
import { db } from '@/lib/db'

export function DetectionCorrectionsPage() {
  const { t } = useTranslation()
  const rows = useLiveQuery(() => db.corrections.toArray(), [], [])
  const summary = summarize(rows)
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-extrabold">{t('corrections.title')}</h1>
      <Card className="space-y-3">
        <CardTitle as="h2">{t('corrections.whatTitle')}</CardTitle>
        <CardText>{t('corrections.intro')}</CardText>
        {summary.length === 0 ? (
          <p className="text-sm text-ink-soft">{t('corrections.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-ink-soft">
                  <th className="py-1 pr-2">{t('corrections.label')}</th>
                  <th className="py-1 pr-2">{t('corrections.total')}</th>
                  <th className="py-1 pr-2">{t('corrections.notRight')}</th>
                  <th className="py-1 pr-2">{t('corrections.count')}</th>
                  <th className="py-1">{t('corrections.answers')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.label} className="border-t border-line">
                    <td className="py-1 pr-2 font-semibold">{s.label}</td>
                    <td className="py-1 pr-2">{s.total}</td>
                    <td className="py-1 pr-2">
                      {(s.byKind.not_right ?? 0) + (s.byKind.remove ?? 0) + (s.byKind.neither ?? 0)}
                    </td>
                    <td className="py-1 pr-2">{(s.byKind.minus ?? 0) + (s.byKind.plus ?? 0)}</td>
                    <td className="py-1">
                      {Object.entries(s.answers)
                        .map(([l, n]) => `${l} ×${n}`)
                        .join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={summary.length === 0}
            onClick={() => downloadText('lab-ot-scan-corrections.csv', correctionsCsv(rows))}
          >
            <Download className="size-4" aria-hidden /> {t('corrections.download')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={summary.length === 0}
            onClick={() => void db.corrections.clear()}
          >
            <Trash2 className="size-4" aria-hidden /> {t('corrections.clear')}
          </Button>
        </div>
        <p className="text-xs text-ink-soft">{t('corrections.privacy')}</p>
      </Card>
    </div>
  )
}
