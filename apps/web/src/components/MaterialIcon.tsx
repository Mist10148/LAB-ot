import { TriangleAlert } from 'lucide-react'
import { hazardsFile, materialsFile } from '@/content'
import { cn } from '@/lib/utils'
import { MATERIAL_SVG } from './material-icons'

/*
 * No emoji in the interface: content keeps its emoji `icon` fields (data), but the screen
 * draws them. An emoji resolves to the drawing of a material that uses it; a household
 * hazard's emoji draws the warning mark; anything else draws a plain flask.
 */
const EMOJI_TO_ID = new Map<string, string>()
for (const m of materialsFile.materials) {
  if (m.icon && MATERIAL_SVG[m.id] && !EMOJI_TO_ID.has(m.icon)) EMOJI_TO_ID.set(m.icon, m.id)
}
// Code-side emoji (sandbox shelf, mini-games) that no material carries.
for (const [emoji, id] of [
  ['⚗️', 'measuring_cup'],
  ['🍼', 'bottle'],
  ['🍽️', 'bowl'],
  ['🔬', 'reference_card'],
] as const)
  EMOJI_TO_ID.set(emoji, id)
const HAZARD_EMOJI = new Set<string>(['⚠️', '⚠', ...hazardsFile.hazards.map((h) => h.icon ?? '')])

const FLASK =
  '<g fill="none" stroke="#303342" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7h10M21 7v12L10 38q-2 5 4 5h20q6 0 4-5L27 19V7" fill="#FFFEFB"/><path d="M14.5 31h19l3.6 7q1.8 5-3.1 5H14q-4.9 0-3.1-5z" fill="#E6E6FA" stroke="none"/><path d="M21 7v12L10 38q-2 5 4 5h20q6 0 4-5L27 19V7"/></g>'

/**
 * A material's drawing from the approved icon set, sized to the text around it. Always
 * decorative: the material's name sits next to it. Night mode puts it on a light tile so the
 * ink lines stay visible.
 */
export function MaterialIcon({
  id,
  fallback,
  hazard = false,
  className,
}: {
  id?: string
  /** The content's emoji: used only to choose a drawing, never shown. */
  fallback?: string
  /** A dangerous household product: always the warning mark. */
  hazard?: boolean
  className?: string
}) {
  const box = cn('inline-block size-[1.3em] shrink-0 align-[-0.3em]', className)
  const drawn = !!id && !!MATERIAL_SVG[id]
  if (hazard || (!drawn && !!fallback && HAZARD_EMOJI.has(fallback)))
    return <TriangleAlert aria-hidden className={cn(box, 'text-danger')} strokeWidth={2.4} />
  const key = drawn ? id : fallback ? EMOJI_TO_ID.get(fallback) : undefined
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden
      focusable="false"
      data-material={key ?? id}
      className={cn(box, 'dark:rounded-[6px] dark:bg-white/90')}
      dangerouslySetInnerHTML={{ __html: key ? MATERIAL_SVG[key] : FLASK }}
    />
  )
}
