import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/** Field Kit card: paper-white, ink outline and a solid 4 px offset shadow (F2DS). */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-[18px] border-[2.5px] border-edge bg-surface p-4 shadow-drop sm:p-5',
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
    <Tag
      className={cn('font-display text-lg font-extrabold leading-tight tracking-tight', className)}
      {...props}
    />
  )
}

export function CardText({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-ink-muted', className)} {...props} />
}

/** Small label above a section or value, in the mono "tag" voice. */
export function Eyebrow({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        'font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft',
        className,
      )}
      {...props}
    />
  )
}
