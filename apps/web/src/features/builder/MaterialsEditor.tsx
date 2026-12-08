/**
 * Material editing in the lesson builder (P7-16): rename, change amounts, mark optional,
 * add library items and remove unused ones. A dangerous pair (lessons/hazards.json) is
 * flagged at once and blocks saving (see `materialErrors`).
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { materialById, materialsFile, tr } from '@/content'
import type { Lesson, Locale, LStr } from '@/content/types'
import { checkCombos, comboItemName } from '@/features/rules/hazards'
import { cn } from '@/lib/utils'
import { addMaterial, MAX_QUANTITY, materialUsedBy, removeMaterial, setText } from './custom'

const field =
  'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink focus:border-brand-600 focus:outline-none'

export function MaterialsEditor({
  draft,
  lang,
  edit,
}: {
  draft: Lesson
  lang: Locale
  edit: (patch: (l: Lesson) => void) => void
}) {
  const { t } = useTranslation()
  const [pick, setPick] = useState('')
  const text = (s: LStr) => (lang === 'en' ? s.en : (s[lang] ?? ''))
  const inLesson = new Set(draft.materials.flatMap((m) => m.materialIds))
  const library = materialsFile.materials.filter((m) => !inLesson.has(m.id))
  const danger = checkCombos(inLesson).pairs

  return (
    <Card className="space-y-3">
      <CardTitle as="h2">{t('builder.materials')}</CardTitle>
      <CardText>{t('builder.materialsHint')}</CardText>
      <ul className="space-y-2">
        {draft.materials.map((m, i) => {
          const used = materialUsedBy(draft, m.id).length > 0
          const icon = materialById.get(m.materialIds[0])?.icon
          return (
            <li key={m.id} className="space-y-2 rounded-xl bg-surface-2 p-3">
              <div className="flex items-center gap-2">
                <span aria-hidden className="text-xl">
                  {icon}
                </span>
                <input
                  className={cn(field, 'flex-1')}
                  aria-label={`${t('builder.materialName')} ${m.id}`}
                  value={text(m.name)}
                  placeholder={lang === 'en' ? '' : m.name.en}
                  maxLength={60}
                  onChange={(e) =>
                    edit(
                      (l) =>
                        (l.materials[i].name = setText(l.materials[i].name, lang, e.target.value)),
                    )
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-11 min-w-11"
                  disabled={used}
                  title={used ? t('builder.usedBy') : undefined}
                  aria-label={t('builder.removeMaterial', { name: tr(m.name, lang) })}
                  onClick={() => edit((l) => void removeMaterial(l, m.id))}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm font-semibold text-ink-muted">
                  {t('builder.quantity')}
                  <QuantityInput
                    className={cn(field, 'w-24')}
                    value={m.quantity}
                    onCommit={(n) => edit((l) => (l.materials[i].quantity = n))}
                  />
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    className="size-5 accent-brand-600"
                    checked={m.required}
                    onChange={(e) => edit((l) => (l.materials[i].required = e.target.checked))}
                  />
                  {t('builder.required')}
                </label>
                {used && <span className="text-xs text-ink-soft">{t('builder.usedBy')}</span>}
              </div>
            </li>
          )
        })}
      </ul>
      {danger.length > 0 && (
        <div
          role="alert"
          className="flex gap-2 rounded-xl border-2 border-danger bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          <ShieldAlert className="size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{t('builder.neverMix')}</p>
            <ul className="list-disc pl-5">
              {danger.map((w) => (
                <li key={w.pair.id}>
                  {tr(comboItemName(w.a), lang)} + {tr(comboItemName(w.b), lang)}:{' '}
                  {tr(w.pair.produces, lang)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <select
          className={field}
          aria-label={t('builder.addPick')}
          value={pick}
          onChange={(e) => setPick(e.target.value)}
        >
          <option value="">{t('builder.addPick')}</option>
          {library.map((m) => (
            <option key={m.id} value={m.id}>
              {m.icon} {tr(m.name, lang)}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={!pick}
          onClick={() => {
            edit((l) => void addMaterial(l, pick))
            setPick('')
          }}
        >
          <Plus className="size-4" aria-hidden /> {t('builder.addMaterial')}
        </Button>
      </div>
    </Card>
  )
}

/**
 * A whole-number field that keeps what the teacher is typing (B-117: clearing the box
 * wrote 0 at once and showed "0" or "05"). Valid numbers are saved as they are typed;
 * leaving the field puts back a number between 1 and MAX_QUANTITY.
 */
export function QuantityInput({
  value,
  onCommit,
  className,
}: {
  value: number
  onCommit: (n: number) => void
  className?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const clampQty = (n: number) => Math.min(MAX_QUANTITY, Math.max(1, Math.round(n)))
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_QUANTITY}
      className={className}
      value={draft ?? String(value)}
      onChange={(e) => {
        const raw = e.target.value
        setDraft(raw)
        const n = Number(raw)
        if (raw.trim() !== '' && Number.isFinite(n) && n >= 1) onCommit(clampQty(n))
      }}
      onBlur={() => {
        if (draft !== null) {
          const n = Number(draft)
          onCommit(draft.trim() !== '' && Number.isFinite(n) ? clampQty(n) : value)
        }
        setDraft(null)
      }}
    />
  )
}
