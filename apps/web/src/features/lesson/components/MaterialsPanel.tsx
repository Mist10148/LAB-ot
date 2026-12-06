import { Check, Sparkles, Undo2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { materialById, tr } from '@/content'
import type { Lesson } from '@/content/types'
import type { MaterialState } from '@/features/rules/engine'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

/**
 * Step materials with live status and "fill the gap" actions (FR-13, FR-40–FR-44):
 * missing items can be confirmed by hand or added virtually.
 */
export function MaterialsPanel({
  lesson,
  materialIds,
  states,
  onHaveIt,
  onVirtual,
  onNotRight,
  substituteNames = {},
}: {
  lesson: Lesson
  materialIds: string[]
  states: Record<string, MaterialState>
  onHaveIt: (id: string) => void
  /** Absent in Full Kit, which counts only real equipment (P5-10). */
  onVirtual?: (id: string) => void
  /** The camera matched the wrong object: stop counting it (the group can still vouch by hand). */
  onNotRight?: (id: string) => void
  /** Accepted substitutes (P5-12): lesson material id -> substitute name, shown as a tag. */
  substituteNames?: Readonly<Record<string, string>>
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
              <span aria-hidden className="text-xl">
                {onto?.icon}
              </span>
              <span className="flex-1 font-semibold">
                {name}
                {st.source === 'substitute' && substituteNames[id] && (
                  <span className="ml-1.5 rounded bg-amber-100 px-1.5 text-xs text-amber-900">
                    {t('player.substituteTag', { name: substituteNames[id] })}
                  </span>
                )}
                {st.source === 'virtual' && (
                  <span className="ml-1.5 rounded bg-sky-100 px-1.5 text-xs text-sky-800">
                    {t('player.virtualTag')}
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
                  {st.source === 'none' && onVirtual && onto?.virtual !== false && (
                    <Button size="sm" variant="secondary" onClick={() => onVirtual(id)}>
                      <Sparkles className="size-4" /> {t('player.addVirtual', { item: name })}
                    </Button>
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
