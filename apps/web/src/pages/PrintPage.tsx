import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, PageHeader } from '@/components/ui/page'
import { lessons, tr } from '@/content'
import { referenceMatSvg } from '@/features/print/referenceMat'
import { PAPER_SHEET_PARAM } from '@/features/paper/lessons'
import { flags } from '@/lib/flags'
import { useSettings } from '@/lib/settings'

/** Select value for the Paper Mode setup sheet (lesson ids never start with "@"). */
const SHEET_OPTION = '@lab-setup'

/** Printable colour reference mats (P2-12) and, behind the Paper Mode flag, the lab setup sheet (P7-02). */
export function PrintPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [params, setParams] = useSearchParams()
  // Read the registry on render: custom lessons load after this module is imported.
  const withGuide = lessons.filter((l) => l.colorGuide)
  // The URL is the source of truth, so back/forward and kit-guide links work.
  const isSheet = flags.paperMode && params.get('sheet') === PAPER_SHEET_PARAM
  const id = params.get('lesson') ?? withGuide[0]?.id ?? ''
  const lesson = isSheet ? undefined : withGuide.find((l) => l.id === id)

  const matSvg = useMemo(() => {
    if (!lesson?.colorGuide) return ''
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
  const svg = isSheet ? sheetSvg : matSvg

  // A4 with no margins while this page is open: landscape mats, portrait setup sheet.
  useEffect(() => {
    const style = document.createElement('style')
    style.textContent = isSheet
      ? '@page { size: A4 portrait; margin: 0 } @media print { .print-sheet svg { width: 210mm; height: 297mm } }'
      : '@page { size: A4 landscape; margin: 0 } @media print { .print-sheet svg { width: 297mm; height: 210mm } }'
    document.head.appendChild(style)
    return () => style.remove()
  }, [isSheet])

  function download() {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: isSheet ? `lab-ot-${PAPER_SHEET_PARAM}.svg` : `lab-ot-${id}-reference-mat.svg`,
    })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (!withGuide.length && !flags.paperMode)
    return <EmptyState icon={<Printer className="size-10" />} title={t('print.none')} />

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={t(isSheet ? 'paper.printTitle' : 'print.title')}
          subtitle={t(isSheet ? 'paper.printSubtitle' : 'print.subtitle')}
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
        {withGuide.length + (flags.paperMode ? 1 : 0) > 1 && (
          <select
            className="min-h-12 rounded-xl border border-line bg-surface px-3"
            value={isSheet ? SHEET_OPTION : id}
            onChange={(e) => {
              const v = e.target.value
              setParams(v === SHEET_OPTION ? { sheet: PAPER_SHEET_PARAM } : { lesson: v }, {
                replace: true,
              })
            }}
            aria-label={t('teacherx.lesson')}
          >
            {withGuide.map((l) => (
              <option key={l.id} value={l.id}>
                {tr(l.title, locale)}
              </option>
            ))}
            {flags.paperMode && <option value={SHEET_OPTION}>{t('paper.printOption')}</option>}
          </select>
        )}
        {!isSheet && !lesson && params.get('lesson') && (
          <p
            role="status"
            className="rounded-xl bg-sun-50 px-3 py-2 text-sm text-ink dark:bg-sun-950/40"
          >
            {t('print.unknownLesson')}
          </p>
        )}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-muted">
          <li>{t(isSheet ? 'paper.printStep1' : 'print.step1')}</li>
          <li>{t(isSheet ? 'paper.printStep2' : 'print.step2')}</li>
          <li>{t(isSheet ? 'paper.printStep3' : 'print.step3')}</li>
        </ol>
      </div>
      <Card className="print-sheet overflow-hidden bg-white p-2 print:border-0 print:p-0 print:shadow-none">
        {/* Generated locally; all text is escaped in referenceMatSvg and setupSheetSvg. */}
        <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      </Card>
    </div>
  )
}
