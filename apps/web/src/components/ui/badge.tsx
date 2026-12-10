import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'neutral' | 'brand' | 'sun' | 'ok' | 'warn' | 'danger' | 'info'

/* Specimen tags: a tinted label with square-ish corners, never colour alone (each carries words). */
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-muted',
  brand: 'bg-tint-sky text-blue-ink dark:text-brand-100',
  sun: 'bg-sun-100 text-sun-900 dark:bg-sun-950 dark:text-sun-200',
  ok: 'bg-tint-mint text-sage-ink dark:text-lagoon-100',
  warn: 'bg-sun-100 text-sun-900 dark:bg-sun-950 dark:text-sun-200',
  danger: 'bg-[#fde3e7] text-[#a11d32] dark:bg-[#5c1320] dark:text-[#fde3e7]',
  info: 'bg-tint-lilac text-lavender-ink dark:text-[#d9d6ff]',
}

export function Badge({
  className,
  tone = 'neutral',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-xs font-semibold',
        // Marker Notebook: an outlined, rounder tag in bold.
        'mkr:rounded-lg mkr:border-2 mkr:border-edge mkr:font-bold',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
