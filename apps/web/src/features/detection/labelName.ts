import { materialsFile, tr } from '@/content'
import type { Locale } from '@/content/types'
import { materialsForClass } from '@/features/finder/inventory'

/**
 * What a detector label is called on screen: lab equipment by its own name ("conical
 * flask"), a household class by the material it maps to ("Clear cup or glass").
 */
export function labelName(label: string, locale: Locale): string {
  if (label.startsWith('lab_')) return label.slice(4).replaceAll('_', ' ')
  const m = materialsForClass(label, materialsFile.materials)[0]
  return m ? tr(m.name, locale) : label
}
