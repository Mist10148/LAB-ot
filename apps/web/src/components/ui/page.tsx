import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Consistent page title block: optional eyebrow, title, subtitle and trailing actions. */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent-ink">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[28px] font-extrabold leading-[1.08] tracking-tight sm:text-[34px]">
          {title}
        </h1>
        {subtitle && <p className="max-w-2xl text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Friendly empty state with an icon. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[18px] border-[2.5px] border-dashed border-ink-soft/60 px-6 py-10 text-center">
      <div className="mb-1 text-ink-soft">{icon}</div>
      <p className="font-display text-lg font-extrabold">{title}</p>
      {body && <p className="max-w-sm text-sm text-ink-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
