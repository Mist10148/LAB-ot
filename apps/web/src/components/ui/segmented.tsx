import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A row of toggle buttons where exactly one is pressed (language, theme, hint level…).
 * Field Kit: one outlined strip, the pressed segment filled with ink.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className,
  'aria-labelledby': labelledBy,
  'aria-label': label,
  wrap = false,
}: {
  options: readonly { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  className?: string
  'aria-labelledby'?: string
  'aria-label'?: string
  /** Long labels: two per row on a phone, one row from `sm`. Lines are gaps over the ink. */
  wrap?: boolean
}) {
  return (
    <div
      role={labelledBy || label ? 'group' : undefined}
      aria-labelledby={labelledBy}
      aria-label={label}
      className={cn(
        'grid overflow-hidden rounded-[14px] border-[1.5px] border-ink/15',
        'mkr:border-[2.5px] mkr:border-edge',
        wrap
          ? 'grid-cols-2 gap-0.5 bg-ink/15 mkr:bg-edge sm:grid-cols-[repeat(var(--seg-cols),minmax(0,1fr))]'
          : 'bg-surface',
        className,
      )}
      style={
        wrap
          ? ({ '--seg-cols': options.length } as CSSProperties)
          : { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
      }
    >
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex min-h-11 items-center justify-center gap-1.5 px-2 text-center text-sm font-bold leading-tight transition-colors',
              !wrap && i > 0 && 'border-l-2 border-edge',
              on
                ? 'bg-ink text-surface'
                : cn('text-ink-muted hover:bg-surface-2 hover:text-ink', wrap && 'bg-surface'),
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
