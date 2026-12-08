/**
 * Content registry. Lessons, the experiment catalog and the material ontology are
 * bundled at build time so they work fully offline.
 */
import { useSyncExternalStore } from 'react'
import materialsJson from '@content/materials.json'
import catalogJson from '@content/catalog.json'
import redCabbage from '@content/red-cabbage-ph/lesson.json'
import bakingSodaBalloon from '@content/baking-soda-balloon/lesson.json'
import solubilityRate from '@content/solubility-rate/lesson.json'
import separatingMixtures from '@content/separating-mixtures/lesson.json'
import magnetProperties from '@content/magnet-properties/lesson.json'
import refractionWater from '@content/refraction-water/lesson.json'
import simpleCircuits from '@content/simple-circuits/lesson.json'
import starchIodine from '@content/starch-iodine-test/lesson.json'
import missionsJson from '@content/missions.json'
import miniGamesJson from '@content/minigames.json'
import almanacJson from '@content/almanac.json'
import labBookJson from '@content/labbook.json'
import hazardsJson from '@content/hazards.json'
import type {
  AlmanacFile,
  LabBookFile,
  MiniGamesFile,
  CatalogEntry,
  Challenge,
  MissionsFile,
  CatalogFile,
  HazardsFile,
  Lesson,
  Locale,
  LStr,
  Material,
  MaterialsFile,
  Step,
} from './types'

export const materialsFile = materialsJson as unknown as MaterialsFile
export const catalog = (catalogJson as unknown as CatalogFile).experiments
const bundled = [
  redCabbage,
  bakingSodaBalloon,
  solubilityRate,
  separatingMixtures,
  magnetProperties,
  refractionWater,
  simpleCircuits,
  starchIodine,
] as unknown as Lesson[]
/** Bundled lessons plus the teacher's custom lessons from this device (P7-16). */
export const lessons: Lesson[] = [...bundled]

export const isBundledLesson = (id: string) => bundled.some((l) => l.id === id)

/**
 * Replace the custom lessons in the registry (kept in place so every importer sees them).
 * Bundled lessons always win on an id clash.
 */
export function registerCustomLessons(custom: readonly Lesson[]): void {
  const extra = custom.filter((l) => !isBundledLesson(l.id))
  lessons.splice(0, lessons.length, ...bundled, ...extra)
  lessonsVersion++
  for (const fn of listeners) fn()
}

let lessonsVersion = 0
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/**
 * Re-render when the lesson registry changes (B-99): custom lessons can finish loading
 * from IndexedDB after the first render on a slow phone. Returns a version number to use
 * as a memo dependency.
 */
export function useLessonsVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => lessonsVersion,
    () => lessonsVersion,
  )
}

export const materialById: ReadonlyMap<string, Material> = new Map(
  materialsFile.materials.map((m) => [m.id, m]),
)

export const catalogById: ReadonlyMap<string, CatalogEntry> = new Map(catalog.map((e) => [e.id, e]))

export function getLesson(id: string): Lesson | undefined {
  return lessons.find((l) => l.id === id)
}

/** Challenge Mode mission path (lessons/missions.json). */
export const missions = missionsJson as unknown as MissionsFile

/** Challenge Mode mini-games and Lab Almanac facts. */
export const miniGames = miniGamesJson as unknown as MiniGamesFile
export const almanac = almanacJson as unknown as AlmanacFile
/** Lab Book tools (P8-187). */
export const labBook = labBookJson as unknown as LabBookFile
export const hazardsFile = hazardsJson as unknown as HazardsFile

export function getChallenge(lessonId: string, challengeId: string): Challenge | undefined {
  return getLesson(lessonId)?.challenges?.find((c) => c.id === challengeId)
}

/** Resolve a localized string with fallback to English. */
export function tr(s: LStr | undefined, locale: Locale): string {
  if (!s) return ''
  return s[locale] ?? s.en
}

/** All steps of a lesson in order, with their stage. */
export function flattenSteps(
  lesson: Lesson,
): (Step & { stage: Lesson['stages'][number]['stage'] })[] {
  return lesson.stages.flatMap((s) => s.steps.map((step) => ({ ...step, stage: s.stage })))
}
