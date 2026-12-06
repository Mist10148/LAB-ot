/**
 * The sandbox's data, built once from the bundled content (P8-64–66). Custom lessons from
 * the builder are left out: their science has not been checked by a teacher, and free
 * play must only show results the bundled, reviewed lessons define.
 */
import {
  almanac,
  catalog,
  hazardsFile,
  isBundledLesson,
  lessons,
  materialById,
  materialsFile,
} from '@/content'
import { CATALOG } from '@/features/bench/catalog'
import { buildCard, type MaterialCard } from './card'
import { adultMaterials } from './safety'
import { buildShelf } from './shelf'
import { buildSandboxTable } from './table'

export const sandboxLessons = lessons.filter((l) => isBundledLesson(l.id))
export const sandboxTable = buildSandboxTable(sandboxLessons, hazardsFile.hazards)
export const sandboxAdult = adultMaterials(sandboxLessons, catalog, materialById)
export const sandboxShelf = buildShelf(
  sandboxTable,
  materialsFile.materials,
  hazardsFile.hazards,
  CATALOG.balloon.name,
)

const cardData = {
  materials: materialById,
  almanac,
  lessons: sandboxLessons,
  catalog,
  hazards: hazardsFile,
  adult: sandboxAdult,
}

export const cardFor = (id: string): MaterialCard | null => buildCard(id, cardData)
