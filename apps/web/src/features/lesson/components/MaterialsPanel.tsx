import { Check, Repeat, Undo2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { materialById, tr } from '@/content'
import type { Lesson } from '@/content/types'
import type { MaterialState } from '@/features/rules/engine'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import type { SubstituteOption } from '../substitutes'
import { SubstitutePicker } from './KitCheck'
import { MaterialIcon } from '@/components/MaterialIcon'

/**
 * Step materials with live status for Full Kit and Improvised (FR-13, FR-40–FR-44). A
 * missing item can be confirmed by hand; in Improvised the group can also accept a
 * documented substitute (P5-12, P5-13). Physical modes never add virtual stand-ins:
 * virtual materials belong to Virtual mode only (P5-13).
 */
export function MaterialsPanel({
  lesson,
  materialIds,
  states,
  onHaveIt,
  onNotRight,
  substituteNames = {},
  substitutesFor,
  onAcceptSubstitute,
  onClearSubstitute,
}: {
  lesson: Lesson
  materialIds: string[]
  states: Record<string, MaterialState>
  onHaveIt: (id: string) => void
  /** The camera matched the wrong object: stop counting it (the group can still vouch by hand). */
  onNotRight?: (id: string) => void
  /** Accepted substitutes (P5-12): lesson material id -> substitute name, shown as a tag. */
  substituteNames?: Readonly<Record<string, string>>
  /** Improvised only: documented substitutes for a missing item. Absent in Full Kit. */
  substitutesFor?: (id: string) => SubstituteOption[]
  onAcceptSubstitute?: (id: string, substituteId: string) => void
  onClearSubstitute?: (id: string) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  if (!materialIds.length) return null
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-bold uppercase text-ink-soft">{t('player.materials')}</h2>
      <ul className="space-y-2">
        {materialIds.map((id) => {
          const lm = lesson.materials.find((m) => m.id === id)
          if (!lm) return null
          const st = states[id] ?? { count: 0, source: 'none' }
          // Seen, but fewer than the lesson needs (e.g. the camera found 3 of 5 cups):
          // the group can still vouch for the rest by hand.
          const short = st.source === 'detected' || st.source === 'substitute'
          const ok = st.source !== 'none' && !(short && st.count < lm.quantity)
          const onto = materialById.get(lm.materialIds[0])
          const name = tr(lm.name, locale)
          return (
            <li
              key={id}
              className={cn(
                'flex flex-wrap items-center gap-2 rounded-xl border p-2.5',
                ok
                  ? 'border-green-200 bg-green-50 dark:bg-green-950/40'
                  : lm.required
                    ? 'border-amber-200 bg-amber-50 dark:bg-amber-950/40'
                    : 'border-line bg-surface',
              )}
            >
              <MaterialIcon id={onto?.id} fallback={onto?.icon} className="size-7 text-xl" />
              <span className="flex-1 font-semibold">
                {name}
                {st.source === 'substitute' && substituteNames[id] && (
                  <span className="ml-1.5 rounded bg-amber-100 px-1.5 text-xs text-amber-900">
                    {t('player.substituteTag', { name: substituteNames[id] })}
                  </span>
                )}
              </span>
              {ok ? (
                <>
                  <Check className="size-5 text-ok" aria-label={t('player.found')} />
                  {short && onNotRight && !substituteNames[id] && (
                    <Button size="sm" variant="ghost" onClick={() => onNotRight(id)}>
                      <Undo2 className="size-4" aria-hidden />
                      {t('player.notRight')}
                      <span className="sr-only">: {name}</span>
                    </Button>
                  )}
                  {st.source === 'substitute' && substituteNames[id] && onClearSubstitute && (
                    <Button size="sm" variant="ghost" onClick={() => onClearSubstitute(id)}>
                      <Undo2 className="size-4" aria-hidden /> {t('prepCheck.undoSubstitute')}
                      <span className="sr-only">: {substituteNames[id]}</span>
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {st.source === 'none' ? (
                    <X className="size-5 text-warn" aria-hidden />
                  ) : (
                    <span className="text-sm font-semibold text-warn">
                      {st.count}/{lm.quantity}
                    </span>
                  )}
                  <Button size="sm" variant="outline" onClick={() => onHaveIt(id)}>
                    {t('player.haveIt')}
                  </Button>
                  {st.source === 'none' && substitutesFor && onAcceptSubstitute && (
                    <details className="w-full" data-substitutes={id}>
                      <summary className="cursor-pointer text-sm font-semibold text-accent-ink">
                        <Repeat className="mr-1 inline size-4" aria-hidden />
                        {t('player.findSubstitute', { item: name })}
                      </summary>
                      <div className="mt-2">
                        <SubstitutePicker
                          item={{ quantity: lm.quantity }}
                          name={name}
                          options={substitutesFor(id)}
                          onAccept={(sub) => onAcceptSubstitute(id, sub)}
                          onClear={() => onClearSubstitute?.(id)}
                        />
                      </div>
                    </details>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
