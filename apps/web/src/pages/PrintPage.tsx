import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { lessons, tr } from '@/content'
import { sizeCardSvg } from '@/features/print/cardLayout'
import { arMatSvg, referenceMatSvg } from '@/features/print/referenceMat'
import { supportsArMat } from '@/features/print/matSupport'
import { PAPER_SHEET_PARAM } from '@/features/paper/lessons'
import { flags } from '@/lib/flags'
import { useSettings } from '@/lib/settings'

/** Select value for the Paper Mode setup sheet (lesson ids never start with "@"). */
const SHEET_OPTION = '@lab-setup'
/** Select value for the size card that scans measure items with (P8-93). */
const CARD_OPTION = '@size-card'

/**
 * Printable colour reference mats (P2-12), the size card for measuring items in a scan
 * (P8-93) and, behind the Paper Mode flag, the lab setup sheet (P7-02).
 */
export function PrintPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [params, setParams] = useSearchParams()
  // Read the registry on render: custom lessons load after this module is imported.
  const printable = lessons.filter((l) => l.colorGuide || supportsArMat(l))
  // The URL is the source of truth, so back/forward and kit-guide links work.
  const isSheet = flags.paperMode && params.get('sheet') === PAPER_SHEET_PARAM
  const isCard = !isSheet && params.get('card') === '1'
  const id =
    params.get('lesson') ?? printable.find((l) => l.colorGuide)?.id ?? printable[0]?.id ?? ''
  const lesson = isSheet || isCard ? undefined : printable.find((l) => l.id === id)

  const matSvg = useMemo(() => {
    if (!lesson) return ''
    if (!lesson.colorGuide)
      return arMatSvg({
        title: tr(lesson.title, locale),
        cornerHint: t('print.cornerHint'),
        footer: t('print.arFooter'),
      })
    return referenceMatSvg(lesson.colorGuide, {
      title: tr(lesson.title, locale),
      lessonId: lesson.id,
      cupHint: t('print.cupHint'),
      cornerHint: t('print.cornerHint'),
      bands: (lesson.colorTable ?? []).map((band) => ({ band, name: tr(band.name, locale) })),
    })
  }, [lesson, locale, t])

  // The setup sheet needs the marker dictionary, so its code loads only when it is chosen.
  const [sheetSvg, setSheetSvg] = useState('')
  useEffect(() => {
    // The raw env comparison lets the bundler drop the sheet chunk when Paper Mode is off.
    if (!isSheet || import.meta.env.VITE_FEATURE_PAPER_MODE !== 'true') return
    let live = true
    void import('@/features/paper/sheet').then(({ setupSheetSvg }) => {
      if (!live) return
      setSheetSvg(
        setupSheetSvg({
          title: t('paper.sheetTitle'),
          steps: [t('paper.draw1'), t('paper.draw2'), t('paper.draw3')],
          footer: t('paper.sheetFooter'),
        }),
      )
    })
    return () => {
      live = false
    }
  }, [isSheet, t])
  const cardSvg = useMemo(
    () => (isCard ? sizeCardSvg(t('print.cardTitle'), t('print.cardHint')) : ''),
    [isCard, t],
  )
  const svg = isSheet ? sheetSvg : isCard ? cardSvg : matSvg

  // A4 with no margins while this page is open: landscape mats, portrait setup sheet.
  useEffect(() => {
    const style = document.createElement('style')
    style.textContent = isSheet
      ? '@page { size: A4 portrait; margin: 0 } @media print { .print-sheet svg { width: 210mm; height: 297mm } }'
      : isCard
        ? '@page { size: A4 portrait; margin: 15mm } @media print { .print-sheet svg { width: 85.6mm; height: 54mm } }'
        : '@page { size: A4 landscape; margin: 0 } @media print { .print-sheet svg { width: 297mm; height: 210mm } }'
    document.head.appendChild(style)
    return () => style.remove()
  }, [isSheet, isCard])

  function download() {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: isSheet
        ? `lab-ot-${PAPER_SHEET_PARAM}.svg`
        : isCard
          ? 'lab-ot-size-card.svg'
          : `lab-ot-${id}-reference-mat.svg`,
    })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={t(
            isSheet
              ? 'paper.printTitle'
              : isCard
                ? 'print.cardTitle'
                : lesson && !lesson.colorGuide
                  ? 'print.arTitle'
                  : 'print.title',
          )}
          subtitle={t(
            isSheet
              ? 'paper.printSubtitle'
              : isCard
                ? 'print.cardSubtitle'
                : lesson && !lesson.colorGuide
                  ? 'print.arSubtitle'
                  : 'print.subtitle',
          )}
          actions={
            <>
              <Button size="sm" variant="outline" onClick={download} disabled={!svg}>
                <Download className="size-4" aria-hidden /> SVG
              </Button>
              <Button size="sm" onClick={() => window.print()} disabled={!svg}>
                <Printer className="size-4" aria-hidden /> {t('kit.print')}
              </Button>
            </>
          }
        />
        <select
          className="min-h-12 rounded-xl border border-line bg-surface px-3"
          value={isSheet ? SHEET_OPTION : isCard ? CARD_OPTION : id}
          onChange={(e) => {
            const v = e.target.value
            setParams(
              v === SHEET_OPTION
                ? { sheet: PAPER_SHEET_PARAM }
                : v === CARD_OPTION
                  ? { card: '1' }
                  : { lesson: v },
              { replace: true },
            )
          }}
          aria-label={t('teacherx.lesson')}
        >
          {printable.map((l) => (
            <option key={l.id} value={l.id}>
              {tr(l.title, locale)}
            </option>
          ))}
          <option value={CARD_OPTION}>{t('print.cardOption')}</option>
          {flags.paperMode && <option value={SHEET_OPTION}>{t('paper.printOption')}</option>}
        </select>
        {!isSheet && !isCard && !lesson && params.get('lesson') && (
          <p
            role="status"
            className="rounded-xl bg-sun-50 px-3 py-2 text-sm text-ink dark:bg-sun-950/40"
          >
            {t('print.unknownLesson')}
          </p>
        )}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-muted">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              {t(
                isSheet
                  ? `paper.printStep${n}`
                  : isCard
                    ? `print.cardStep${n}`
                    : lesson && !lesson.colorGuide && n === 2
                      ? 'print.arStep2'
                      : `print.step${n}`,
              )}
            </li>
          ))}
        </ol>
      </div>
      <Card className="print-sheet overflow-hidden bg-white p-2 print:border-0 print:p-0 print:shadow-none">
        {/* Generated locally; all text is escaped in referenceMatSvg, sizeCardSvg and setupSheetSvg. */}
        <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      </Card>
    </div>
  )
}
