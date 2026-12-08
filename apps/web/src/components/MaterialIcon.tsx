import { cn } from '@/lib/utils'
import { MATERIAL_SVG } from './material-icons'

/**
 * A material's drawing from the approved icon set (F2A), sized to the text around it. Anything
 * without a drawing falls back to its emoji from the content, so no material ever shows blank.
 * Always decorative: the material's name sits next to it. Night mode puts it on a light tile so
 * the ink lines stay visible.
 */
export function MaterialIcon({
  id,
  fallback,
  className,
}: {
  id?: string
  fallback?: string
  className?: string
}) {
  const svg = id ? MATERIAL_SVG[id] : undefined
  if (!svg)
    return fallback ? (
      <span aria-hidden className={className}>
        {fallback}
      </span>
    ) : null
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden
      focusable="false"
      data-material={id}
      className={cn(
        'inline-block size-[1.3em] shrink-0 align-[-0.3em] dark:rounded-[6px] dark:bg-white/90',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
