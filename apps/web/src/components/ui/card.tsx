import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-3xl border border-line/80 bg-surface p-4 shadow-soft sm:p-5 dark:border-line',
        className,
      )}
      {...props}
    />
  )
}

/** Card heading; pass `as="h2"` when the card sits directly under the page's h1. */
export function CardTitle({
  className,
  as: Tag = 'h3',
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: 'h2' | 'h3' }) {
  return (
    <Tag className={cn('text-lg font-bold leading-tight tracking-tight', className)} {...props} />
  )
}

export function CardText({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-ink-muted', className)} {...props} />
}

/** Small uppercase label above a section or value. */
export function Eyebrow({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-xs font-bold uppercase tracking-wider text-ink-soft', className)}
      {...props}
    />
  )
}
