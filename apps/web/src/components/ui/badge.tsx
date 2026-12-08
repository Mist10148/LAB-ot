import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'neutral' | 'brand' | 'sun' | 'ok' | 'warn' | 'danger' | 'info'

/* Field Kit tags: tinted fill, outlined, never colour alone (each badge carries words). */
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-muted',
  brand: 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-100',
  sun: 'bg-sun-100 text-sun-900 dark:bg-sun-950 dark:text-sun-200',
  ok: 'bg-lagoon-100 text-lagoon-900 dark:bg-lagoon-900 dark:text-lagoon-100',
  warn: 'bg-sun-100 text-sun-900 dark:bg-sun-950 dark:text-sun-200',
  danger: 'bg-[#fde3e7] text-[#a11d32] dark:bg-[#5c1320] dark:text-[#fde3e7]',
  info: 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-100',
}

export function Badge({
  className,
  tone = 'neutral',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-lg border-2 border-edge px-2 py-0.5 text-xs font-bold',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
