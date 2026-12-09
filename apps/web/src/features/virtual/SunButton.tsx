import { Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { carryJustEnded, useCarry } from './carry'
import { cupName, type BenchPour, type BenchSource, type BenchVessel } from './bench-shared'

/**
 * A sun in the bench's upper right (P8-234, P8-257): just a sun, named on hover; tap it to leave the dish in the sun. It runs the same
 * engine action as the "Leave the dish in the sun" button (the source with the `sun`
 * action), so keyboard, screen reader and the engine all see one thing. The turning is
 * for people who allow motion only.
 */
export function SunButton({
  sources,
  vessels,
  pour,
}: {
  sources: BenchSource[]
  vessels: BenchVessel[]
  pour: BenchPour
}) {
  const { t } = useTranslation()
  const sun = sources.find((s) => s.action === 'sun')
  const dish = sun && vessels.find((v) => sun.into?.includes(v.id))
  if (!sun || !dish) return null
  return (
    <button
      type="button"
      data-testid="bench-sun"
      disabled={!pour.canPour}
      onClick={() => !carryJustEnded() && pour.pour(dish.id, sun.id, 'tap')}
      // Drag the sun over the dish (P8-257); a plain tap still runs the click above.
      onPointerDown={(e) => useCarry.getState().begin?.(sun.id, e)}
      style={{ touchAction: 'none' }}
      aria-label={t('player.sunTap', { target: cupName(t, dish.label) })}
      title={sun.label}
      className={cn(
        'group absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full',
        'border-2 border-sun-500 bg-sun-100 hover:bg-sun-200 focus-visible:outline',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700',
        'disabled:opacity-50 dark:bg-sun-950/40',
      )}
    >
      <Sun
        className="size-8 text-sun-600 motion-safe:group-hover:animate-spin"
        aria-hidden
        strokeWidth={2.4}
      />
    </button>
  )
}
