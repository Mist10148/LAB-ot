import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, PageHeader } from '@/components/ui/page'
import { lessons, tr } from '@/content'
import { referenceMatSvg } from '@/features/print/referenceMat'
import { useSettings } from '@/lib/settings'

/** Printable colour reference mats (P2-12). */
export function PrintPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [params, setParams] = useSearchParams()
  // Read the registry on render: custom lessons load after this module is imported.
  const withGuide = lessons.filter((l) => l.colorGuide)
  // The URL is the source of truth, so back/forward and kit-guide links work.
  const id = params.get('lesson') ?? withGuide[0]?.id ?? ''
  const lesson = withGuide.find((l) => l.id === id)

  const svg = useMemo(() => {
    if (!lesson?.colorGuide) return ''
    return referenceMatSvg(lesson.colorGuide, {
      title: tr(lesson.title, locale),
      lessonId: lesson.id,
      cupHint: t('print.cupHint'),
      cornerHint: t('print.cornerHint'),
      bands: (lesson.colorTable ?? []).map((band) => ({ band, name: tr(band.name, locale) })),
    })
  }, [lesson, locale, t])

  // A4 landscape with no margins while this page is open.
  useEffect(() => {
    const style = document.createElement('style')
    style.textContent =
      '@page { size: A4 landscape; margin: 0 } @media print { .print-sheet svg { width: 297mm; height: 210mm } }'
    document.head.appendChild(style)
    return () => style.remove()
  }, [])

  function download() {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `lab-ot-${id}-reference-mat.svg`,
    })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (!withGuide.length)
    return <EmptyState icon={<Printer className="size-10" />} title={t('print.none')} />

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={t('print.title')}
          subtitle={t('print.subtitle')}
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
        {withGuide.length > 1 && (
          <select
            className="min-h-12 rounded-xl border border-line bg-surface px-3"
            value={id}
            onChange={(e) => {
              setParams({ lesson: e.target.value }, { replace: true })
            }}
            aria-label={t('teacherx.lesson')}
          >
            {withGuide.map((l) => (
              <option key={l.id} value={l.id}>
                {tr(l.title, locale)}
              </option>
            ))}
          </select>
        )}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-muted">
          <li>{t('print.step1')}</li>
          <li>{t('print.step2')}</li>
          <li>{t('print.step3')}</li>
        </ol>
      </div>
      <Card className="print-sheet overflow-hidden bg-white p-2 print:border-0 print:p-0 print:shadow-none">
        {/* Generated locally from lesson data; all text is escaped in referenceMatSvg. */}
        <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      </Card>
    </div>
  )
}
