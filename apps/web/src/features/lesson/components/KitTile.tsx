import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CheckCircle2, FlaskConical, Minus, Plus, ShieldAlert, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MaterialIcon } from '@/components/MaterialIcon'
import { MATERIAL_SVG } from '@/components/material-icons'
import { materialById, tr } from '@/content'
import type { Lesson } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { seenEnough, type KitItem } from '../kitGate'
import { scanRoute } from '../scanRoute'
import type { SubstituteOption } from '../substitutes'
import { SubstitutePicker } from './KitCheck'

type Props = {
  lesson: Lesson
  item: KitItem
  cameraAvailable: boolean
  improvised: boolean
  /** Documented substitutes (Improvised only). */
  substitutes?: SubstituteOption[]
  onToggle: (id: string, confirmed: boolean) => void
  onAcceptSeen: (id: string) => void
  onReject?: (id: string) => void
  onAcceptSubstitute?: (id: string, substituteId: string) => void
  onClearSubstitute?: (id: string) => void
}

/** "Clean sand (1 teaspoon)" -> title "Clean sand", note "1 teaspoon". */
export function splitName(name: string): { title: string; note: string } {
  const m = /^(.+?)\s*\((.+)\)\s*$/.exec(name)
  if (!m) return { title: name, note: '' }
  const note = m[2]!
  return { title: m[1]!, note: note.charAt(0).toUpperCase() + note.slice(1) }
}

/**
 * One piece of equipment in the preparation check: its drawing, name and amount. The whole
 * card is the confirm tick. An item needed more than once can be counted piece by piece;
 * only the full count confirms it (partial counts stay on this screen, the session keeps
 * whole confirmations as before). A camera match is only offered, never ticked for the group.
 */
export function KitTile({
  lesson,
  item,
  cameraAvailable,
  improvised,
  substitutes,
  onToggle,
  onAcceptSeen,
  onReject,
  onAcceptSubstitute,
  onClearSubstitute,
}: Props) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [pieces, setPieces] = useState(0)
  const lm = lesson.materials.find((m) => m.id === item.id)
  const name = tr(lm?.name, locale)
  const { title, note } = splitName(name)
  const ids = lm?.materialIds ?? []
  const iconId = ids.find((id) => MATERIAL_SVG[id])
  const route = lm ? scanRoute(lm, materialById) : 'hand'
  const adult = [...new Set(ids.flatMap((id) => materialById.get(id)?.supervision ?? []))]
  const adultWhy = adult.map((k) => t(`player.supervisionWhy_${k}`)).join(' ')
  const nameOfMaterial = (id: string) => tr(materialById.get(id)?.name, locale)
  // Any of the lesson's own material ids counts in every mode; documented substitutes
  // count only in Improvised (Full Kit uses the real equipment), where the picker shows them.
  const anyOf = ids.length > 1 ? ids.map(nameOfMaterial).filter(Boolean) : []
  const improvisedAlts = improvised
    ? []
    : [...new Set(ids.flatMap((id) => materialById.get(id)?.substitutes.map((s) => s.id) ?? []))]
        .map(nameOfMaterial)
        .filter(Boolean)
  const roleLabel = tr(materialById.get(ids[0] ?? '')?.roleLabel, locale)
  const multi = item.quantity > 1
  const counted = item.confirmed ? item.quantity : pieces
  const showPicker = improvised && item.required && !item.confirmed && !!substitutes
  const hasDetails =
    !!roleLabel || anyOf.length > 0 || improvisedAlts.length > 0 || adult.length > 0

  const toggle = (on: boolean) => {
    setPieces(0)
    onToggle(item.id, on)
  }
  const countPiece = (delta: number) => {
    const next = Math.max(0, Math.min(item.quantity, pieces + delta))
    if (next === item.quantity) return toggle(true)
    setPieces(next)
  }

  return (
    <li
      data-covered={item.covered || undefined}
      className={cn(
        'flex flex-col rounded-lg border-2 transition-[border-color,background-color] duration-200',
        item.covered
          ? 'border-ok bg-lagoon-50 dark:border-lagoon-300 dark:bg-lagoon-900/40'
          : item.required
            ? 'border-edge bg-surface'
            : 'border-line bg-surface',
        showPicker && 'col-span-full @2xl:col-span-2',
      )}
    >
      <label className="group relative flex flex-1 cursor-pointer flex-col gap-2 rounded-lg p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus">
        {/* The real checkbox covers the card, so a tap anywhere on it is a tap on the box. */}
        <input
          type="checkbox"
          aria-label={name}
          className="absolute inset-0 size-full cursor-pointer appearance-none rounded-lg opacity-0"
          checked={item.confirmed}
          onChange={(e) => toggle(e.target.checked)}
        />
        <span className="flex items-start justify-between gap-2">
          <span className="grid size-14 shrink-0 place-items-center rounded-md border border-line bg-white">
            {iconId ? (
              <MaterialIcon id={iconId} className="size-10 align-middle dark:bg-transparent" />
            ) : (
              <FlaskConical className="size-7 text-brand-900" aria-hidden />
            )}
          </span>
          <span
            aria-hidden
            className={cn(
              'grid size-7 place-items-center rounded-md border-2 transition-colors',
              item.confirmed
                ? 'border-ok bg-ok text-white dark:border-lagoon-300'
                : 'border-edge group-hover:bg-surface-2',
            )}
          >
            {item.confirmed && <Check className="size-4 animate-pop" strokeWidth={3.5} />}
          </span>
        </span>
        <span className="font-display text-[17px] leading-tight font-semibold text-pretty">
          {title}
        </span>
        {note && <span className="text-sm leading-snug text-ink-muted">{note}</span>}
        <span className="mt-auto flex items-center justify-between gap-2 font-mono text-sm text-ink-soft">
          <span>
            {multi
              ? t('kitCheck.pieces', { n: counted, total: item.quantity })
              : t('kitCheck.qty', { n: item.quantity })}
          </span>
          {item.covered && (
            <span className="animate-pop font-sans font-bold text-ok dark:text-lagoon-300">
              {t(item.confirmed ? 'kitCheck.confirmed' : 'prepCheck.substituteTag')}
            </span>
          )}
        </span>
      </label>

      <div className="space-y-2 px-3 pb-3 text-sm empty:hidden">
        {multi && !item.covered && (
          <div className="flex items-center gap-1.5" data-piece-counter>
            <Button
              size="sm"
              variant="outline"
              className="px-0"
              disabled={pieces === 0}
              onClick={() => countPiece(-1)}
            >
              <Minus className="size-4" aria-hidden />
              <span className="sr-only">{t('kitCheck.pieceLess', { item: title })}</span>
            </Button>
            <span className="flex h-2.5 flex-1 gap-1" aria-hidden>
              {Array.from({ length: item.quantity }, (_, k) => (
                <span
                  key={k}
                  className={cn(
                    'flex-1 rounded-[2px] transition-colors',
                    k < pieces ? 'bg-ok dark:bg-lagoon-300' : 'bg-line',
                  )}
                />
              ))}
            </span>
            <Button size="sm" variant="outline" className="px-0" onClick={() => countPiece(1)}>
              <Plus className="size-4" aria-hidden />
              <span className="sr-only">{t('kitCheck.pieceMore', { item: title })}</span>
            </Button>
          </div>
        )}

        {cameraAvailable && !item.covered && item.seen === 0 && route !== 'camera' && (
          <p className="text-ink-muted" data-scan-route={route}>
            {t(route === 'contents' ? 'kitCheck.scanContents' : 'kitCheck.tickByHand')}
          </p>
        )}

        {!item.confirmed && item.seen > 0 && (
          <div className="space-y-1 rounded-md border-2 border-dashed border-sun-500 p-2">
            <p className="font-bold">
              {seenEnough(item)
                ? t('kitCheck.seen', { n: item.seen })
                : t('kitCheck.seenSome', { n: item.seen, total: item.quantity })}
            </p>
            <div className="flex flex-wrap gap-1">
              {seenEnough(item) && (
                <Button size="sm" variant="outline" onClick={() => onAcceptSeen(item.id)}>
                  <CheckCircle2 className="size-4" aria-hidden /> {t('kitCheck.acceptSeen')}
                  <span className="sr-only">: {name}</span>
                </Button>
              )}
              {onReject && (
                <Button size="sm" variant="ghost" onClick={() => onReject(item.id)}>
                  <Undo2 className="size-4" aria-hidden /> {t('player.notRight')}
                  <span className="sr-only">: {name}</span>
                </Button>
              )}
            </div>
          </div>
        )}

        {item.confirmed && adult.length > 0 && (
          <p className="flex items-start gap-1 font-semibold" data-needs-adult>
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('prepCheck.needsAdult', { why: adultWhy })}
          </p>
        )}

        {showPicker && (
          <SubstitutePicker
            item={item}
            name={name}
            options={substitutes}
            onAccept={(sub) => onAcceptSubstitute?.(item.id, sub)}
            onClear={() => onClearSubstitute?.(item.id)}
          />
        )}

        {hasDetails && (
          <details>
            <summary className="flex min-h-8 cursor-pointer items-center font-bold text-accent-ink select-none">
              {t('kitCheck.details')}
              <span className="sr-only">: {title}</span>
            </summary>
            <dl className="mt-1 space-y-1.5 border-l-2 border-line pl-2.5">
              {roleLabel && (
                <div>
                  <dt className="text-ink-soft">{t('kitCheck.usedFor')}</dt>
                  <dd>{roleLabel}</dd>
                </div>
              )}
              {anyOf.length > 0 && (
                <div>
                  <dt className="text-ink-soft">{t('kitCheck.anyOf')}</dt>
                  <dd>{anyOf.join(', ')}</dd>
                </div>
              )}
              {improvisedAlts.length > 0 && (
                <div>
                  <dt className="text-ink-soft">{t('kitCheck.altsImprovised')}</dt>
                  <dd>{improvisedAlts.join(', ')}</dd>
                </div>
              )}
              {adult.length > 0 && (
                <div>
                  <dt className="text-ink-soft">{t('kitCheck.safety')}</dt>
                  <dd>{t('prepCheck.needsAdult', { why: adultWhy })}</dd>
                </div>
              )}
            </dl>
          </details>
        )}
      </div>
    </li>
  )
}
