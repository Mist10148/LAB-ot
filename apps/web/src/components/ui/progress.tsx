import { cn } from '@/lib/utils'

/** Field Kit progress: an outlined strip with a solid fill (no gradient). */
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
        'h-3 w-full overflow-hidden rounded-full border-2 border-edge bg-surface',
        className,
      )}
    >
      <div
        className={cn(
          'h-full transition-[width] duration-500 ease-out',
          tone === 'sun' ? 'bg-sun-300' : 'bg-brand-600',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
