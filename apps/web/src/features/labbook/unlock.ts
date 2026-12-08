/**
 * What the Lab Book shows as found (P8-188), worked out from what is already on the phone:
 * the group's sessions and events, the materials the Almanac already counts, and nothing
 * new stored. Pure.
 *
 * - Lessons: done (finished at least once), started, or not yet.
 * - Tools (bench items): used on a lesson's virtual bench, found for real (a material
 *   the group confirmed or scanned that counts as the tool), or put on the sandbox bench
 *   from a scan (`material_detected` with `bench: true`).
 * - Materials: the Almanac's own list (challenge/almanac.ts), unchanged.
 *
 * A locked entry says how to find it ("Used in Red cabbage pH", "Scan one in the Finder").
 */
import { isScannable } from '@/features/detection/shippedLabels'
import type { LabBookTool, Lesson, Mode } from '@/content/types'
import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'

export type LessonProgress = 'done' | 'started' | 'new'

export interface LessonEntry {
  lessonId: string
  progress: LessonProgress
  /** When it was first finished, or first started. */
  at: number | null
  /** The modes the group has played it in. */
  modes: Mode[]
}

export type ToolHow = 'virtual' | 'real' | 'scan'

export interface ToolEntry {
  id: string
  found: boolean
  /** First time found. */
  at: number | null
  how: ToolHow[]
  /** For a locked tool: lessons whose virtual bench uses it. */
  usedIn: string[]
  /** For a locked tool: the camera can find it. */
  scannable: boolean
}

export interface LabBookView {
  lessons: LessonEntry[]
  tools: ToolEntry[]
}

/** Every bench item a lesson's virtual bench uses (vessels and sources). */
export function lessonTools(lesson: Lesson): Set<string> {
  const out = new Set<string>()
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach(walk)
    else if (x && typeof x === 'object')
      for (const [k, v] of Object.entries(x)) {
        if (k === 'item' && typeof v === 'string') out.add(v)
        else walk(v)
      }
  }
  walk((lesson as { virtual?: unknown }).virtual)
  return out
}

export function labBookFrom(
  sessions: readonly Pick<
    SessionRecord,
    'id' | 'lessonId' | 'mode' | 'status' | 'startedAt' | 'completedAt'
  >[],
  events: readonly Pick<LabEvent, 'type' | 'payload' | 'clientTs'>[],
  content: { lessons: readonly Lesson[]; tools: readonly LabBookTool[] },
  /** Material id → first time found (the Almanac's list). */
  materialsFound: ReadonlyMap<string, number>,
): LabBookView {
  const byLesson = new Map(content.lessons.map((l) => [l.id, l]))
  const lessons = content.lessons.map((l): LessonEntry => {
    const mine = sessions.filter((s) => s.lessonId === l.id)
    const done = mine.filter((s) => s.status === 'completed')
    const first = (xs: number[]) => (xs.length ? Math.min(...xs) : null)
    return {
      lessonId: l.id,
      progress: done.length ? 'done' : mine.length ? 'started' : 'new',
      at: done.length
        ? first(done.map((s) => s.completedAt ?? s.startedAt))
        : first(mine.map((s) => s.startedAt)),
      modes: [...new Set(mine.map((s) => s.mode))],
    }
  })

  const found = new Map<string, { at: number; how: Set<ToolHow> }>()
  const note = (id: string, at: number, how: ToolHow) => {
    const prev = found.get(id)
    if (!prev) found.set(id, { at, how: new Set([how]) })
    else {
      prev.at = Math.min(prev.at, at)
      prev.how.add(how)
    }
  }
  for (const s of sessions) {
    if (s.mode !== 'virtual') continue
    const lesson = byLesson.get(s.lessonId)
    if (lesson) for (const id of lessonTools(lesson)) note(id, s.startedAt, 'virtual')
  }
  for (const tool of content.tools)
    for (const m of tool.materials) {
      const at = materialsFound.get(m)
      if (at !== undefined) note(tool.id, at, 'real')
    }
  for (const e of events)
    if (
      e.type === 'material_detected' &&
      e.payload.bench === true &&
      typeof e.payload.itemId === 'string'
    )
      note(e.payload.itemId, e.clientTs, 'scan')

  const tools = content.tools.map((tool): ToolEntry => {
    const f = found.get(tool.id)
    return {
      id: tool.id,
      found: !!f,
      at: f?.at ?? null,
      how: f ? (['virtual', 'real', 'scan'] as const).filter((h) => f.how.has(h)) : [],
      usedIn: content.lessons.filter((l) => lessonTools(l).has(tool.id)).map((l) => l.id),
      // Only classes a shipped model can see (P8-208), not the ones named for later models.
      scannable: isScannable(tool.detectClasses),
    }
  })
  return { lessons, tools }
}

/** Ids found now that were not found before (for "New in your Lab Book" notes). */
export function newlyFound(
  before: LabBookView | null,
  after: LabBookView,
): { lessons: string[]; tools: string[] } {
  if (!before) return { lessons: [], tools: [] }
  const was = new Set(before.tools.filter((t) => t.found).map((t) => t.id))
  const done = new Set(before.lessons.filter((l) => l.progress === 'done').map((l) => l.lessonId))
  return {
    lessons: after.lessons
      .filter((l) => l.progress === 'done' && !done.has(l.lessonId))
      .map((l) => l.lessonId),
    tools: after.tools.filter((t) => t.found && !was.has(t.id)).map((t) => t.id),
  }
}
