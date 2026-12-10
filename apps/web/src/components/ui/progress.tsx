import { cn } from '@/lib/utils'

/** Progress as a glass tube filling with liquid: recessed clay track, a solid fill with a
 *  meniscus highlight on top (no gradient). The value is also given to screen readers. */
export function Progress({
  value,
  className,
  label,
  tone = 'brand',
}: {
  value: number
  className?: string
  label?: string
  tone?: 'brand' | 'sun'
}) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        'clay-recessed h-3.5 w-full overflow-hidden rounded-full border border-ink/20 bg-surface-2',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full shadow-[inset_0_2px_0_rgb(255_255_255/0.45)] transition-[width] duration-500 ease-out',
          tone === 'sun' ? 'bg-sun-300' : 'bg-brand-500',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
