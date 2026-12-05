import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A row of toggle buttons where exactly one is pressed (language, theme, hint level…). */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className,
  'aria-labelledby': labelledBy,
  'aria-label': label,
}: {
  options: readonly { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  className?: string
  'aria-labelledby'?: string
  'aria-label'?: string
}) {
  return (
    <div
      role={labelledBy || label ? 'group' : undefined}
      aria-labelledby={labelledBy}
      aria-label={label}
      className={cn('grid gap-1 rounded-2xl bg-surface-2 p-1', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition-colors',
              on ? 'bg-surface text-accent-ink shadow-soft' : 'text-ink-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
