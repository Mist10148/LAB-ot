/**
 * The AI Lab Guide in the sandbox (P8-72, P8-73, docs/plans/sandbox-mode.md §5–§6). Pure
 * helpers: the short log lines the AI receives (material names and the rules engine's
 * results, nothing else), a "Free exploration" step whose prepared hints come from the
 * matched lesson (used offline and as the panel's fallback), and the lesson context for
 * the tutor request. The AI only advises; the engine decides every result.
 */
import type { CatalogEntry, Lesson, LStr, Step } from '@/content/types'
import { tr } from '@/content'
import type { SandboxState } from './bench'
import type { Guess } from './guess'
import type { SandboxTable } from './table'

const en = (s: LStr | undefined, fallback = '') => (s ? tr(s, 'en') : fallback)

/** The action log as short English lines for the AI (≤ 80 characters each). */
export function logLines(state: SandboxState, table: Pick<SandboxTable, 'liquids'>): string[] {
  const liquid = (l?: string) => (l ? en(table.liquids.get(l)?.name, l) : '')
  const vessel = (v?: string) => (v ? en(state.vessels[v]?.label, 'a cup') : '')
  const lines: string[] = []
  for (const a of state.log) {
    let line = ''
    if (a.kind === 'pour' || a.kind === 'report') {
      const result = a.nothing ? 'nothing visible' : liquid(a.state ?? undefined)
      line = `${a.kind === 'report' ? 'real: ' : ''}poured ${liquid(a.liquid)} into ${vessel(a.vessel)} → ${result}`
      if (a.saw) line += ` (saw: ${a.saw})`
    } else if (a.kind === 'blocked')
      line = `blocked: ${liquid(a.liquid)} into ${vessel(a.vessel)} (never mix)`
    else if (a.kind === 'scan' && a.id) line = `on the table: ${a.id.replace(/_/g, ' ')}`
    if (line) lines.push(line.slice(0, 80))
  }
  return lines.slice(-20)
}

/**
 * A "Free exploration" step for the AI panel. Its prepared hints are the matched lesson's
 * own (Do stage first), with the hint for the suggested next liquid first.
 */
export function freeStep(guess: Guess | null, lesson: Lesson | undefined): Step {
  const hints: NonNullable<Step['offlineHints']> = {}
  const steps = (lesson?.stages ?? []).flatMap((s) => (s.stage === 'do' ? s.steps : []))
  const others = (lesson?.stages ?? []).flatMap((s) => (s.stage === 'do' ? [] : s.steps))
  const next = guess?.nextStep.kind === 'reaction' ? guess.nextStep.adds : undefined
  const sourceFor = (liquid: string) =>
    Object.entries(lesson?.virtual?.sources ?? {}).find(([, s]) => s.liquid === liquid)?.[0]
  const first = next ? sourceFor(next) : undefined
  const ordered = [
    ...steps.filter((s) => first && s.materials?.includes(first)),
    ...steps.filter((s) => !(first && s.materials?.includes(first))),
    ...others,
  ]
  for (const s of ordered) for (const [k, v] of Object.entries(s.offlineHints ?? {})) hints[k] ??= v
  return {
    id: 'sandbox-free',
    title: { en: 'Free exploration', fil: 'Malayang pagsubok' },
    instruction: lesson?.summary ?? { en: '' },
    checks: [],
    offlineHints: hints,
  }
}

/**
 * The lesson context for a tutor request: the guided lesson when the guess has one,
 * otherwise a minimal one from the catalog entry (its title, summary and competency).
 */
export function guideLesson(
  guess: Guess | null,
  lessons: readonly Lesson[],
  catalog: readonly CatalogEntry[],
): Lesson {
  const lesson = guess?.lessonId ? lessons.find((l) => l.id === guess.lessonId) : undefined
  if (lesson) return lesson
  const entry = guess ? catalog.find((e) => e.id === guess.experimentId) : undefined
  return {
    id: entry?.id ?? 'sandbox',
    version: 1,
    title: entry?.title ?? { en: 'Sandbox (free play)' },
    summary: entry?.summary ?? { en: '' },
    subject: entry?.subject ?? 'chemistry',
    gradeLevels: entry?.grades ?? [],
    durationMinutes: entry?.durationMinutes ?? 0,
    modes: ['virtual'],
    competencies: [],
    materials: [],
    predictions: [],
    reflections: [],
    safety: { notes: {}, forbidden: [] },
    stages: [],
    aiTeacher: {
      defaultHintLevel: 'balanced',
      allowVoice: false,
      topicSummary: en(entry?.summary, 'Free play with safe household materials.'),
      keyConcepts: entry ? [en(entry.competency)] : [],
      misconceptions: [],
    },
  }
}
