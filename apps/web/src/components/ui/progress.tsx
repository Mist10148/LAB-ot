import { cn } from '@/lib/utils'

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
      className={cn('h-2.5 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500 ease-out',
          tone === 'sun'
            ? 'bg-gradient-to-r from-sun-300 to-sun-500'
            : 'bg-gradient-to-r from-brand-400 to-brand-600',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
