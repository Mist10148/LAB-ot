import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeftRight,
  CheckCircle2,
  Info,
  Lightbulb,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Lesson, Locale } from '@/content/types'
import { useSettings } from '@/lib/settings'
import {
  SHEET_MM,
  validateSetup,
  type ApparatusItem,
  type PaperSetup,
  type PaperSetupSpec,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import {
  addFlow,
  addItem,
  canAdd,
  confirmItem,
  confirmRelation,
  holderOf,
  holderOptions,
  needsReview,
  removeItem,
  removeRelation,
  reverseFlow,
  setHolder,
  updateItem,
} from './setupEdit'
import { checkSetup, type SetupResult } from './setupCheck'

const field = 'w-full rounded-xl border border-line bg-surface px-2 py-1.5'

/**
 * Editable labelled diagram of the recognized (or hand-entered) setup (P7-05). The
 * students fix names and positions, add missed items, remove mistakes and correct where
 * things sit and where liquid is poured (or turn an arrow round), then confirm to run the
 * setup check. Items the AI was unsure of must be reviewed first. The setup is always
 * checked against the lesson step the session is on (P7-21, P7-24): the students never
 * pick it, and only the deterministic check can pass it.
 */
export function SetupEditor({
  lesson,
  spec,
  stepId,
  initial,
  fromAi,
  onChecked,
  onChanged,
}: {
  lesson: Lesson
  spec: PaperSetupSpec
  /** The lesson step the session is on; `spec` is already narrowed to it. */
  stepId: string
  initial: PaperSetup
  /** Filled in by AI (shows the "can make mistakes" note) or entered by hand. */
  fromAi: boolean
  /** Called with each setup check of this drawing and the setup it checked. */
  onChecked?: (result: SetupResult, setup: PaperSetup) => void
  /** The setup is being changed: any earlier check of it no longer counts (P7-25). */
  onChanged?: () => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [setup, setSetup] = useState(initial)
  const [result, setResult] = useState<SetupResult | null>(null)
  const [addType, setAddType] = useState(spec.apparatus[0]?.type ?? '')
  const [flowFrom, setFlowFrom] = useState('')
  const [flowTo, setFlowTo] = useState('')
  const ids = useId()

  const typeName = (type: string) =>
    spec.apparatus.find((a) => a.type === type)?.name[locale as Locale] ?? type
  const nameOf = (id: string) => setup.apparatus.find((a) => a.id === id)?.label ?? id
  const stepTitle = (stepId: string) =>
    tr(lesson.stages.flatMap((s) => s.steps).find((s) => s.id === stepId)?.title, locale as Locale)
  const edit = (next: PaperSetup) => {
    setSetup(next)
    setResult(null)
    onChanged?.()
  }

  const review = needsReview(setup)
  const valid = validateSetup(setup, spec).ok
  const fromItems = setup.apparatus.filter((a) => spec.flowFrom.includes(a.type))
  const toItems = setup.apparatus.filter((a) => spec.flowTo.includes(a.type))

  if (result) {
    return (
      <SetupResultView
        result={result}
        stepTitle={stepTitle(stepId)}
        noFlame={tr(lesson.safety.notes['no-flame']?.text, locale as Locale)}
        onEdit={() => {
          setResult(null)
          onChanged?.()
        }}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h3 className="text-base font-bold">{t('paper.editorTitle')}</h3>
        <p>{t(fromAi ? 'paper.editorAi' : 'paper.editorManual')}</p>
      </div>

      <SetupDiagram setup={setup} />

      {setup.apparatus.length === 0 && <p>{t('paper.diagramEmpty')}</p>}
      <ul className="space-y-3">
        {setup.apparatus.map((a) => (
          <li key={a.id}>
            <fieldset
              className={`space-y-2 rounded-2xl border-2 p-3 [&>:not(legend)]:clear-both ${a.unsure ? 'border-dashed border-warn' : 'border-line'}`}
            >
              <legend className="float-left mb-2 w-full px-1 font-semibold">
                {a.label}
                {a.unsure && (
                  <span className="ml-2 rounded-full bg-warn/20 px-2 py-0.5 text-sm">
                    {t('paper.unsure')}
                  </span>
                )}
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span>{t('paper.fieldType')}</span>
                  <select
                    className={field}
                    value={a.type}
                    onChange={(e) => edit(updateItem(setup, spec, a.id, { type: e.target.value }))}
                  >
                    {spec.apparatus.map((o) => (
                      <option
                        key={o.type}
                        value={o.type}
                        disabled={o.type !== a.type && !canAddAs(setup, spec, a, o.type)}
                      >
                        {o.name[locale as Locale]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-sm">
                  <span>{t('paper.fieldLabel')}</span>
                  <input
                    className={field}
                    value={a.label}
                    maxLength={24}
                    onChange={(e) => edit(updateItem(setup, spec, a.id, { label: e.target.value }))}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <label key={k} className="space-y-1 text-sm">
                    <span>{t(`paper.field_${k}`)}</span>
                    <input
                      className={field}
                      type="number"
                      inputMode="decimal"
                      step={1}
                      value={a[k]}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        if (e.target.value !== '' && Number.isFinite(n))
                          edit(updateItem(setup, spec, a.id, { [k]: n }))
                      }}
                    />
                  </label>
                ))}
              </div>
              {(spec.inside[a.type] ?? []).length > 0 && (
                <label className="block space-y-1 text-sm">
                  <span>{t('paper.sitsIn', { name: a.label })}</span>
                  <select
                    className={field}
                    value={holderOf(setup, a.id) ?? ''}
                    onChange={(e) =>
                      edit(setHolder(setup, spec, a.id, e.target.value ? e.target.value : null))
                    }
                  >
                    <option value="">{t('paper.sitsInNone')}</option>
                    {holderOptions(setup, spec, a.id).map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {a.unsure && (
                  <Button variant="outline" onClick={() => edit(confirmItem(setup, a.id))}>
                    <CheckCircle2 className="size-4" aria-hidden />
                    {t('paper.looksRight')}
                    <span className="sr-only">: {a.label}</span>
                  </Button>
                )}
                <Button variant="ghost" onClick={() => edit(removeItem(setup, a.id))}>
                  <Trash2 className="size-4" aria-hidden />
                  {t('paper.remove')}
                  <span className="sr-only">: {a.label}</span>
                </Button>
              </div>
            </fieldset>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-sm">
          <span>{t('paper.addTitle')}</span>
          <select className={field} value={addType} onChange={(e) => setAddType(e.target.value)}>
            {spec.apparatus.map((o) => (
              <option key={o.type} value={o.type} disabled={!canAdd(setup, spec, o.type)}>
                {o.name[locale as Locale]}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="outline"
          disabled={!canAdd(setup, spec, addType)}
          onClick={() => edit(addItem(setup, spec, addType, typeName(addType)))}
        >
          <Plus className="size-4" aria-hidden /> {t('paper.add')}
        </Button>
      </div>

      <section className="space-y-2" aria-labelledby={`${ids}-flows`}>
        <h4 id={`${ids}-flows`} className="font-semibold">
          {t('paper.flowsTitle')}
        </h4>
        {setup.relations.every((r) => r.type !== 'flow') && (
          <p className="text-sm">{t('paper.noFlows')}</p>
        )}
        <ul className="space-y-2">
          {setup.relations.map((r, i) =>
            r.type === 'flow' ? (
              <li key={`${r.from}>${r.to}`} className="flex flex-wrap items-center gap-2">
                <span>{t('paper.diagramFlow', { from: nameOf(r.from), to: nameOf(r.to) })}</span>
                {r.unsure && (
                  <>
                    <span className="rounded-full bg-warn/20 px-2 py-0.5 text-sm">
                      {t('paper.unsure')}
                    </span>
                    <Button variant="outline" onClick={() => edit(confirmRelation(setup, i))}>
                      {t('paper.looksRight')}
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  disabled={reverseFlow(setup, spec, i) === setup}
                  onClick={() => edit(reverseFlow(setup, spec, i))}
                >
                  <ArrowLeftRight className="size-4" aria-hidden /> {t('paper.reverseFlow')}
                  <span className="sr-only">
                    : {t('paper.diagramFlow', { from: nameOf(r.from), to: nameOf(r.to) })}
                  </span>
                </Button>
                <Button variant="ghost" onClick={() => edit(removeRelation(setup, i))}>
                  <Trash2 className="size-4" aria-hidden /> {t('paper.remove')}
                  <span className="sr-only">
                    : {t('paper.diagramFlow', { from: nameOf(r.from), to: nameOf(r.to) })}
                  </span>
                </Button>
              </li>
            ) : null,
          )}
        </ul>
        {setup.relations.map((r, i) =>
          r.type === 'in' && r.unsure ? (
            <p key={`in-${r.item}`} className="flex flex-wrap items-center gap-2">
              <span>
                {t('paper.diagramIn', { item: nameOf(r.item), holder: nameOf(r.holder) })}
              </span>
              <span className="rounded-full bg-warn/20 px-2 py-0.5 text-sm">
                {t('paper.unsure')}
              </span>
              <Button variant="outline" onClick={() => edit(confirmRelation(setup, i))}>
                {t('paper.looksRight')}
              </Button>
            </p>
          ) : null,
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-sm">
            <span>{t('paper.flowFrom')}</span>
            <select
              className={field}
              value={flowFrom}
              onChange={(e) => setFlowFrom(e.target.value)}
            >
              <option value="">{t('paper.pick')}</option>
              {fromItems.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>{t('paper.flowTo')}</span>
            <select className={field} value={flowTo} onChange={(e) => setFlowTo(e.target.value)}>
              <option value="">{t('paper.pick')}</option>
              {toItems.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            disabled={!flowFrom || !flowTo || flowFrom === flowTo}
            onClick={() => {
              edit(addFlow(setup, spec, flowFrom, flowTo))
              setFlowFrom('')
              setFlowTo('')
            }}
          >
            <Plus className="size-4" aria-hidden /> {t('paper.addFlow')}
          </Button>
        </div>
      </section>

      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1 size-4"
          checked={setup.heatSource}
          onChange={(e) => edit({ ...setup, heatSource: e.target.checked })}
        />
        <span>{t('paper.heat')}</span>
      </label>

      {review > 0 && <p role="status">{t('paper.reviewLeft')}</p>}
      {!valid && <p role="alert">{t('paper.invalid')}</p>}
      <Button
        disabled={review > 0 || !valid}
        onClick={() => {
          const out = checkSetup(lesson.id, stepId, setup)
          setResult(out)
          onChecked?.(out, setup)
        }}
      >
        {t('paper.confirm')}
      </Button>
    </div>
  )
}

/** Could this item change to `type` without going over the lesson's quantity? */
function canAddAs(s: PaperSetup, spec: PaperSetupSpec, item: ApparatusItem, type: string) {
  return canAdd({ ...s, apparatus: s.apparatus.filter((a) => a.id !== item.id) }, spec, type)
}

/** Labelled drawing of the setup on the sheet's coordinates; the list above is its text form. */
export function SetupDiagram({ setup }: { setup: PaperSetup }) {
  const { t } = useTranslation()
  const marker = useId().replace(/:/g, '')
  const name = (id: string) => setup.apparatus.find((a) => a.id === id)?.label ?? id
  const summary = [
    ...setup.apparatus.map((a) => a.label + (a.unsure ? ` (${t('paper.unsure')})` : '')),
    ...setup.relations.map((r) =>
      r.type === 'in'
        ? t('paper.diagramIn', { item: name(r.item), holder: name(r.holder) })
        : t('paper.diagramFlow', { from: name(r.from), to: name(r.to) }),
    ),
  ].join('; ')
  const centre = (id: string) => {
    const a = setup.apparatus.find((x) => x.id === id)
    return a ? { x: a.x + a.w / 2, y: a.y + a.h / 2 } : { x: 0, y: 0 }
  }
  return (
    <svg
      viewBox={`0 0 ${SHEET_MM.w} ${SHEET_MM.h}`}
      role="img"
      aria-label={t('paper.diagramAlt', { summary: summary || t('paper.diagramEmpty') })}
      className="mx-auto block h-auto w-full max-w-xs rounded-lg border border-line bg-white"
    >
      <defs>
        <marker
          id={marker}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M0 0 L10 5 L0 10 z" fill="#0c6a60" />
        </marker>
      </defs>
      {setup.apparatus.map((a) => (
        <g key={a.id}>
          <rect
            x={a.x}
            y={a.y}
            width={a.w}
            height={a.h}
            rx={2}
            fill="none"
            stroke={a.unsure ? '#b45309' : '#334155'}
            strokeWidth={0.8}
            strokeDasharray={a.unsure ? '3 2' : undefined}
          />
          <text x={a.x + 1.5} y={a.y + 5} fontSize={4.5} fill="#0f172a">
            {a.label}
          </text>
        </g>
      ))}
      {setup.relations.map((r) => {
        if (r.type !== 'flow') return null
        const p = centre(r.from)
        const q = centre(r.to)
        return (
          <line
            key={`${r.from}>${r.to}`}
            x1={p.x}
            y1={p.y}
            x2={q.x}
            y2={q.y}
            stroke="#0c6a60"
            strokeWidth={1}
            strokeDasharray={r.unsure ? '3 2' : undefined}
            markerEnd={`url(#${marker})`}
          />
        )
      })}
    </svg>
  )
}

/**
 * The check's outcome. A failed check lists only what to fix (then tips and reminders) and
 * goes back to editing; it never shows the setup as correct.
 */
function SetupResultView({
  result,
  stepTitle,
  noFlame,
  onEdit,
}: {
  result: SetupResult
  stepTitle: string
  noFlame: string
  onEdit: () => void
}) {
  const { t } = useTranslation()
  const ok = result.passed
  const order = { fail: 0, pass: 1, tip: 2, info: 3 }
  const checks = result.checks
    .filter((c) => ok || c.status !== 'pass')
    .sort((a, b) => order[a.status] - order[b.status])
  const icon = {
    pass: <CheckCircle2 className="size-5 shrink-0 text-ok" aria-hidden />,
    fail: <TriangleAlert className="size-5 shrink-0 text-warn" aria-hidden />,
    tip: <Lightbulb className="size-5 shrink-0" aria-hidden />,
    info: <Info className="size-5 shrink-0" aria-hidden />,
  }
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className="space-y-3"
      data-setup-result={ok ? 'pass' : 'fix'}
    >
      <h3 className="text-base font-bold">
        {t('paper.resultTitle')}: {stepTitle}
      </h3>
      <p className="font-semibold">{t(ok ? 'paper.resultOk' : 'paper.resultFix')}</p>
      <ul className="space-y-2">
        {checks.map((c) => (
          <li key={c.id} className="flex items-start gap-2">
            {icon[c.status]}
            <span>
              <span className="sr-only">{t(`paper.status_${c.status}`)}: </span>
              {c.id === 'sun_only' && noFlame ? noFlame : t(`paper.check.${c.id}_${c.status}`)}
              {c.id === 'flame' && noFlame ? ` ${noFlame}` : ''}
            </span>
          </li>
        ))}
      </ul>
      <Button variant="outline" onClick={onEdit}>
        <Pencil className="size-4" aria-hidden /> {t('paper.editAgain')}
      </Button>
    </div>
  )
}
