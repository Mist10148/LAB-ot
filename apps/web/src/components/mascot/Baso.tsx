import { cn } from '@/lib/utils'
import { BASO_POSES, type BasoPose } from './baso-poses'

/**
 * Baso, the clear cup with sun rays, whose liquid changes colour (F2A). Decorative: the words
 * beside it carry the message, so it is hidden from screen readers and never moves on its own.
 */
export function Baso({ pose = 'hello', className }: { pose?: BasoPose; className?: string }) {
  return (
    <svg
      viewBox="-4 -4 132 140"
      aria-hidden
      focusable="false"
      overflow="visible"
      data-pose={pose}
      className={cn('h-auto w-28 shrink-0', className)}
      dangerouslySetInnerHTML={{ __html: BASO_POSES[pose] }}
    />
  )
}
