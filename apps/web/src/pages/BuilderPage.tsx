import { Copy, Download, FilePlus2, Play, Save, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card, CardText, CardTitle, Eyebrow } from '@/components/ui/card'
import { EmptyState, PageHeader } from '@/components/ui/page'
import { Segmented } from '@/components/ui/segmented'
import { isBundledLesson, lessons, tr } from '@/content'
import { MaterialsEditor } from '@/features/builder/MaterialsEditor'
import type { Lesson, Locale, LStr } from '@/content/types'
import {
  checkLesson,
  deleteCustomLesson,
  duplicateLesson,
  exportJson,
  loadCustomLessons,
  parseImport,
  saveCustomLesson,
  setText,
} from '@/features/builder/custom'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const field =
  'min-h-12 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink focus:border-brand-600 focus:outline-none'
const LOCALES: readonly { value: Locale; label: string }[] = [
  { value: 'en', label: 'EN' },
  { value: 'fil', label: 'FIL' },
]
const HINTS = ['strict', 'balanced', 'supportive'] as const

function download(lesson: Lesson) {
  const url = URL.createObjectURL(new Blob([exportJson(lesson)], { type: 'application/json' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${lesson.id}.json` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Lesson builder v0 (P7-16): teachers adapt a lesson's text and AI options on this device. */
export function BuilderPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [custom, setCustom] = useState<Lesson[]>([])
  const [draft, setDraft] = useState<Lesson | null>(null)
  const [baseId, setBaseId] = useState<string | null>(null)
  const [lang, setLang] = useState<Locale>(locale)
  const [base, setBase] = useState(lessons.find((l) => isBundledLesson(l.id))?.id ?? '')
  const [errors, setErrors] = useState<string[]>([])
  const [saved, setSaved] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void loadCustomLessons().then(setCustom)
  }, [])

  const taken = useMemo(() => new Set(custom.map((l) => l.id)), [custom])
  const bundled = lessons.filter((l) => isBundledLesson(l.id))

  function open(lesson: Lesson, from: string | null) {
    setDraft(structuredClone(lesson))
    setBaseId(from)
    setErrors([])
    setSaved(false)
  }

  function edit(patch: (l: Lesson) => void) {
    setDraft((d) => {
      if (!d) return d
      const next = structuredClone(d)
      patch(next)
      return next
    })
    setSaved(false)
  }

  async function save() {
    if (!draft) return
    const r = checkLesson(draft)
    if (!r.ok) return setErrors(r.errors)
    try {
      await saveCustomLesson(draft, baseId)
      setCustom(await loadCustomLessons())
      setErrors([])
      setSaved(true)
    } catch (e) {
      setErrors([(e as Error).message])
    }
  }

  async function remove(id: string) {
    if (!window.confirm(t('builder.confirmDelete'))) return
    await deleteCustomLesson(id)
    setCustom(await loadCustomLessons())
    if (draft?.id === id) setDraft(null)
  }

  async function onImport(file: File | undefined) {
    if (!file) return
    const r = parseImport(await file.text(), taken)
    if (fileRef.current) fileRef.current.value = ''
    if (!r.ok) return setErrors(r.errors)
    open(r.lesson, null)
  }

  const text = (s: LStr) => (lang === 'en' ? s.en : (s[lang] ?? ''))
  const placeholder = (s: LStr) => (lang === 'en' ? '' : s.en)

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={t('builder.eyebrow')}
        title={t('builder.title')}
        subtitle={t('builder.intro')}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <Card className="space-y-3">
            <CardTitle as="h2">{t('builder.startFrom')}</CardTitle>
            <select
              className={field}
              value={base}
              onChange={(e) => setBase(e.target.value)}
              aria-label={t('builder.startFrom')}
            >
              {bundled.map((l) => (
                <option key={l.id} value={l.id}>
                  {tr(l.title, locale)}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                onClick={() => {
                  const b = bundled.find((l) => l.id === base)
                  if (b) open(duplicateLesson(b, taken), b.id)
                }}
              >
                <Copy className="size-4" aria-hidden /> {t('builder.duplicate')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload className="size-4" aria-hidden /> {t('builder.import')}
              </Button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label={t('builder.import')}
              onChange={(e) => void onImport(e.target.files?.[0])}
            />
          </Card>

          <Card className="space-y-2">
            <CardTitle as="h2">{t('builder.yours')}</CardTitle>
            {custom.length === 0 && <CardText>{t('builder.none')}</CardText>}
            <ul className="space-y-2">
              {custom.map((l) => (
                <li
                  key={l.id}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border border-line p-2',
                    draft?.id === l.id && 'border-brand-600',
                  )}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left font-semibold text-ink"
                    onClick={() => open(l, null)}
                  >
                    {tr(l.title, locale)}
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => download(l)}
                    aria-label={t('builder.export')}
                  >
                    <Download className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void remove(l.id)}
                    aria-label={t('builder.delete')}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </aside>

        {!draft ? (
          <EmptyState
            icon={<FilePlus2 className="size-10" aria-hidden />}
            title={t('builder.emptyTitle')}
            body={t('builder.emptyText')}
          />
        ) : (
          <section className="space-y-4" aria-label={t('builder.editor')}>
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge>{draft.id}</Badge>
                <Segmented options={LOCALES} value={lang} onChange={setLang} className="w-48" />
              </div>
              <label className="block space-y-1">
                <span className="text-sm font-semibold text-ink-muted">
                  {t('builder.lessonTitle')}
                </span>
                <input
                  className={field}
                  value={text(draft.title)}
                  placeholder={placeholder(draft.title)}
                  maxLength={120}
                  onChange={(e) => edit((l) => (l.title = setText(l.title, lang, e.target.value)))}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold text-ink-muted">{t('builder.summary')}</span>
                <textarea
                  className={cn(field, 'min-h-20')}
                  value={text(draft.summary)}
                  placeholder={placeholder(draft.summary)}
                  maxLength={600}
                  onChange={(e) =>
                    edit((l) => (l.summary = setText(l.summary, lang, e.target.value)))
                  }
                />
              </label>
              <label className="block max-w-40 space-y-1">
                <span className="text-sm font-semibold text-ink-muted">{t('builder.minutes')}</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  className={field}
                  value={draft.durationMinutes}
                  onChange={(e) =>
                    edit((l) => (l.durationMinutes = Math.round(Number(e.target.value) || 0)))
                  }
                />
              </label>
            </Card>

            <MaterialsEditor draft={draft} lang={lang} edit={edit} />

            <Card className="space-y-3">
              <CardTitle as="h2">{t('builder.ai')}</CardTitle>
              <div className="space-y-1">
                <span className="text-sm font-semibold text-ink-muted">
                  {t('builder.hintLevel')}
                </span>
                <Segmented
                  options={HINTS.map((h) => ({ value: h, label: t(`settings.hint_${h}`) }))}
                  value={draft.aiTeacher.defaultHintLevel}
                  onChange={(v) => edit((l) => (l.aiTeacher.defaultHintLevel = v))}
                />
              </div>
              <label className="flex items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  className="size-5 accent-brand-600"
                  checked={draft.aiTeacher.allowVoice}
                  onChange={(e) => edit((l) => (l.aiTeacher.allowVoice = e.target.checked))}
                />
                {t('builder.allowVoice')}
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold text-ink-muted">
                  {t('builder.topicSummary')}
                </span>
                <textarea
                  className={cn(field, 'min-h-20')}
                  value={draft.aiTeacher.topicSummary}
                  maxLength={600}
                  onChange={(e) => edit((l) => (l.aiTeacher.topicSummary = e.target.value))}
                />
              </label>
            </Card>

            <Card className="space-y-3">
              <CardTitle as="h2">{t('builder.steps')}</CardTitle>
              <CardText>{t('builder.stepsHint')}</CardText>
              {draft.stages.map((stage, si) => (
                <div key={stage.stage} className="space-y-2">
                  <Eyebrow>{t(`stage.${stage.stage}`)}</Eyebrow>
                  {stage.steps.map((step, i) => (
                    <div key={step.id} className="space-y-2 rounded-xl bg-surface-2 p-3">
                      <input
                        className={field}
                        aria-label={`${t('builder.stepTitle')} ${step.id}`}
                        value={text(step.title)}
                        placeholder={placeholder(step.title)}
                        maxLength={120}
                        onChange={(e) =>
                          edit((l) => {
                            const s = l.stages[si].steps[i]
                            s.title = setText(s.title, lang, e.target.value)
                          })
                        }
                      />
                      <textarea
                        className={cn(field, 'min-h-16 text-sm')}
                        aria-label={`${t('builder.stepInstruction')} ${step.id}`}
                        value={text(step.instruction)}
                        placeholder={placeholder(step.instruction)}
                        maxLength={800}
                        onChange={(e) =>
                          edit((l) => {
                            const s = l.stages[si].steps[i]
                            s.instruction = setText(s.instruction, lang, e.target.value)
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              ))}
            </Card>

            {errors.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-danger bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"
              >
                <p className="font-semibold">{t('builder.invalid')}</p>
                <ul className="list-disc pl-5">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="sticky bottom-20 z-10 flex flex-wrap gap-2 rounded-2xl bg-canvas/90 py-2 backdrop-blur md:bottom-2">
              <Button onClick={() => void save()}>
                <Save className="size-4" aria-hidden /> {t('builder.save')}
              </Button>
              <Button variant="outline" onClick={() => download(draft)}>
                <Download className="size-4" aria-hidden /> {t('builder.export')}
              </Button>
              {saved && (
                <ButtonLink to={`/lessons/${draft.id}`} variant="ghost">
                  <Play className="size-4" aria-hidden /> {t('builder.try')}
                </ButtonLink>
              )}
              {saved && (
                <span role="status" className="self-center text-sm text-ok">
                  {t('builder.saved')}
                </span>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
