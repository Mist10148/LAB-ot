import { catalog, hazardsFile, lessons } from '@/content'
import { addSource, addVessel, emptySandbox, pourSandbox } from './bench'
import { buildCandidates, guessExperiment } from './guess'
import { freeStep, guideLesson, logLines } from './guide'
import { buildSandboxTable, hazardLiquid } from './table'

const table = buildSandboxTable(lessons, hazardsFile.hazards)

function session() {
  let s = addVessel(addVessel(emptySandbox('virtual'), 'cup', false)!, 'cup', false)!
  for (const [l, v] of [
    ['cabbage_extract', 'v1'],
    ['vinegar', 'v1'],
    ['cabbage_extract', 'v2'],
    ['baking_soda_solution', 'v2'],
    [hazardLiquid('bleach'), 'v1'],
  ]) {
    s = addSource(s, l) ?? s
    s = pourSandbox(s, table, l, v).state
  }
  return s
}

describe('sandbox guide helpers (P8-72, P8-73)', () => {
  it('turns the log into short lines of names and engine results only', () => {
    const lines = logLines(session(), table)
    expect(lines).toContain('poured Vinegar into Clear plastic cup A → Pink-red')
    expect(lines.some((l) => l.startsWith('blocked: Bleach'))).toBe(true)
    expect(lines.every((l) => l.length <= 80)).toBe(true)
  })

  it('gives a Free exploration step with the matched lesson’s own prepared hints', () => {
    const s = session()
    const guess = guessExperiment(s.log, buildCandidates(catalog, lessons), lessons, table)!
    const lesson = lessons.find((l) => l.id === guess.lessonId)!
    const step = freeStep(guess, lesson)
    expect(step.title.en).toBe('Free exploration')
    const all = lesson.stages
      .flatMap((st) => st.steps)
      .flatMap((st) => Object.values(st.offlineHints ?? {}))
    const first = Object.values(step.offlineHints!)[0]
    expect(all).toContainEqual(first)
    expect(freeStep(null, undefined).offlineHints).toEqual({})
  })

  it('uses the guided lesson for the AI, or a minimal one from the catalog entry', () => {
    const lesson = guideLesson(
      {
        experimentId: 'red-cabbage-ph',
        lessonId: 'red-cabbage-ph',
        confidence: 1,
        nextStep: { kind: 'done' },
      },
      lessons,
      catalog,
    )
    expect(lesson.id).toBe('red-cabbage-ph')
    const entry = catalog.find((e) => !e.hasLesson)!
    const stub = guideLesson(
      { experimentId: entry.id, confidence: 1, nextStep: { kind: 'done' } },
      lessons,
      catalog,
    )
    expect(stub.title).toEqual(entry.title)
    expect(stub.aiTeacher.topicSummary).toBe(entry.summary.en)
    expect(guideLesson(null, lessons, catalog).id).toBe('sandbox')
  })
})
