// P5-14, P7-21: Paper Mode is an optional pathway inside Virtual mode, only for lessons
// that explicitly support it, behind its feature flag, and only when the teacher's
// assignment allows Virtual. It is offered at the lesson steps whose setup can be drawn,
// inside the same session, and each setup check counts only for its own step.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { flattenSteps, getLesson, lessons } from '@/content'
import type { Mode } from '@/content/types'
import { emptyProgress } from '@/features/lesson/session'
import { lessonHasBench, showsBench } from '@/features/lesson/modes'
import { db } from '@/lib/db'
import { flags } from '@/lib/flags'
import { PAPER_SETUPS } from '../../../../../supabase/functions/_shared/paper-setups.ts'
import {
  legacyPaperRedirect,
  PAPER_LESSON_IDS,
  paperEligible,
  paperStageAt,
  paperStageForStep,
} from './lessons'
import {
  paperPassed,
  paperUse,
  withoutPaperCheck,
  withPaperCheck,
  withPaperUse,
} from './stepResult'
import { filterClothOnly, filterWithFunnel } from './setupFixtures'

const mixtures = getLesson('separating-mixtures')!
const circuits = getLesson('simple-circuits')!
const cabbage = getLesson('red-cabbage-ph')!

beforeEach(async () => {
  await db.sessions.clear()
  await db.events.clear()
})

describe('paperEligible', () => {
  it('needs the feature flag (on by default since P8-331)', () => {
    expect(paperEligible(mixtures)).toBe(flags.paperMode)
    expect(paperEligible(mixtures, { enabled: false })).toBe(false)
    expect(paperEligible(mixtures, { enabled: true })).toBe(true)
  })

  it('needs explicit lesson support: only separating-mixtures for now', () => {
    expect(PAPER_LESSON_IDS).toEqual(['separating-mixtures'])
    const offered = lessons.filter((l) => paperEligible(l, { enabled: true })).map((l) => l.id)
    expect(offered).toEqual(['separating-mixtures'])
  })

  it('never for the circuits lesson, which keeps its circuit board', () => {
    expect(paperEligible(circuits, { enabled: true })).toBe(false)
  })

  it('needs a Virtual mode in the lesson', () => {
    expect(mixtures.modes).toContain('virtual')
    const noVirtual = { ...mixtures, modes: ['full_kit', 'improvised'] as Mode[] }
    expect(paperEligible(noVirtual, { enabled: true })).toBe(false)
  })

  it("respects the teacher's assignment", () => {
    expect(paperEligible(mixtures, { enabled: true, allowed: ['improvised'] })).toBe(false)
    expect(paperEligible(mixtures, { enabled: true, allowed: ['virtual'] })).toBe(true)
    expect(paperEligible(mixtures, { enabled: true, allowed: null })).toBe(true)
  })

  it('keeps old lesson links working: they open the lesson with Virtual picked', () => {
    expect(legacyPaperRedirect('separating-mixtures')).toBe('/lessons/separating-mixtures?paper=1')
  })
})

describe('Virtual without a bench, and circuits unchanged', () => {
  it('separating-mixtures has its own simulated bench next to Paper Mode', () => {
    expect(lessonHasBench(mixtures)).toBe(true)
    const steps = mixtures.stages.flatMap((s) => s.steps)
    expect(showsBench('virtual', steps[0], steps, lessonHasBench(mixtures))).toBe(true)
    // A lesson with Virtual but nothing for the bench still shows none.
    const bare = { ...mixtures, virtual: undefined, colorGuide: undefined }
    expect(lessonHasBench(bare)).toBe(false)
  })

  it('lessons with a bench or circuit board keep it in Virtual', () => {
    expect(lessonHasBench(cabbage)).toBe(true)
    expect(lessonHasBench(circuits)).toBe(true)
    const steps = circuits.stages.flatMap((s) => s.steps)
    const circuitStep = steps.find((s) => s.bench?.circuit)!
    expect(showsBench('virtual', circuitStep, steps, lessonHasBench(circuits))).toBe(true)
    expect(circuits.modes).toEqual(['improvised', 'virtual'])
  })
})

const mixSteps = flattenSteps(mixtures)
const at = (id: string) => mixSteps.find((s) => s.id === id)!

describe('supported setup steps (P7-21)', () => {
  it('maps do-filter to the filter setup and do-evaporate to the evaporating setup only', () => {
    const mapped = mixSteps.flatMap((s) => {
      const stage = paperStageForStep(mixtures.id, s.id)
      return stage ? [[s.id, stage]] : []
    })
    expect(mapped).toEqual([
      ['do-filter', 'filter'],
      ['do-evaporate', 'evaporate'],
    ])
  })

  it('every setup in the model belongs to a real step of its lesson', () => {
    for (const id of PAPER_LESSON_IDS) {
      const stepIds = flattenSteps(getLesson(id)!).map((s) => s.id)
      for (const st of PAPER_SETUPS[id].stages) expect(stepIds, st.id).toContain(st.step)
    }
  })

  it('no step of another lesson is a paper step', () => {
    for (const l of lessons.filter((x) => x.id !== mixtures.id))
      for (const s of flattenSteps(l)) expect(paperStageForStep(l.id, s.id)).toBeNull()
    expect(paperStageForStep(mixtures.id, undefined)).toBeNull()
  })

  it('is offered only in a Virtual session, with the flag on and Virtual allowed', () => {
    const filter = at('do-filter')
    const on = { enabled: true }
    expect(paperStageAt(mixtures, filter, { mode: 'virtual', ...on })).toBe('filter')
    expect(paperStageAt(mixtures, at('do-evaporate'), { mode: 'virtual', ...on })).toBe('evaporate')
    // Every other step runs as usual.
    expect(paperStageAt(mixtures, at('do-settle'), { mode: 'virtual', ...on })).toBeNull()
    // Physical modes never get Paper Mode.
    expect(paperStageAt(mixtures, filter, { mode: 'improvised', ...on })).toBeNull()
    expect(paperStageAt(mixtures, filter, { mode: 'full_kit', ...on })).toBeNull()
    // The flag (on by default since P8-331) and the teacher's assignment.
    expect(paperStageAt(mixtures, filter, { mode: 'virtual', enabled: false })).toBeNull()
    expect(
      paperStageAt(mixtures, filter, { mode: 'virtual', allowed: ['improvised'], ...on }),
    ).toBeNull()
    expect(paperStageAt(mixtures, filter, { mode: 'virtual', allowed: ['virtual'], ...on })).toBe(
      'filter',
    )
  })
})

describe('setup results belong to their step (P7-21, P7-25)', () => {
  const filter = at('do-filter')
  const evaporate = at('do-evaporate')

  it('drawing on paper is the guided way until the bench is picked; a result survives the switch', () => {
    const p = emptyProgress()
    expect(paperUse(p, 'do-filter')).toBe('paper')
    const checked = withPaperCheck(p, mixtures, filter, filterWithFunnel())!
    const onBench = withPaperUse(checked, 'do-filter', 'bench')
    expect(paperUse(onBench, 'do-filter')).toBe('bench')
    expect(paperPassed(onBench, mixtures.id, 'do-filter')).toBe(true)
    expect(paperUse(withPaperUse(onBench, 'do-filter', 'paper'), 'do-filter')).toBe('paper')
  })

  it('works the result out from the setup and saves it without typed labels', () => {
    const passed = withPaperCheck(emptyProgress(), mixtures, filter, filterWithFunnel())!
    const st = passed.paper!['do-filter']
    expect(st).toMatchObject({ use: 'paper', stage: 'filter', passed: true })
    expect(st.setup!.apparatus.map((a) => a.label)).toEqual(['cup', 'funnel', 'cloth', 'cup'])
    // The self-reports are not ticked: the player reads the setup check instead.
    expect(passed.selfReports).toEqual([])
    const broken = filterClothOnly()
    broken.relations = broken.relations.filter((r) => r.type !== 'flow')
    const failed = withPaperCheck(emptyProgress(), mixtures, filter, broken)!
    expect(failed.paper!['do-filter'].passed).toBe(false)
    expect(paperPassed(failed, mixtures.id, 'do-filter')).toBe(false)
  })

  it('a filtering result can never satisfy evaporation', () => {
    const passed = withPaperCheck(emptyProgress(), mixtures, filter, filterWithFunnel())!
    expect(paperPassed(passed, mixtures.id, 'do-filter')).toBe(true)
    expect(paperPassed(passed, mixtures.id, 'do-evaporate')).toBe(false)
    // A filtering drawing checked at the evaporating step fails there.
    const atEvap = withPaperCheck(emptyProgress(), mixtures, evaporate, filterWithFunnel())!
    expect(paperPassed(atEvap, mixtures.id, 'do-evaporate')).toBe(false)
    // A result moved under another step does not count.
    const moved = { ...emptyProgress(), paper: { 'do-evaporate': passed.paper!['do-filter'] } }
    expect(paperPassed(moved, mixtures.id, 'do-evaporate')).toBe(false)
  })

  it('never trusts a saved pass on its own (stale or older saves)', () => {
    // Saved before P7-25: a pass with no setup.
    const old = {
      ...emptyProgress(),
      paper: { 'do-filter': { use: 'paper' as const, stage: 'filter', passed: true } },
    }
    expect(paperPassed(old, mixtures.id, 'do-filter')).toBe(false)
    // A saved "pass" whose setup fails the current rules.
    const broken = filterClothOnly()
    broken.relations = []
    const forged = {
      ...emptyProgress(),
      paper: {
        'do-filter': { use: 'paper' as const, stage: 'filter', passed: true, setup: broken },
      },
    }
    expect(paperPassed(forged, mixtures.id, 'do-filter')).toBe(false)
    // A saved setup with an unreviewed item.
    const unsure = filterWithFunnel()
    unsure.apparatus[1] = { ...unsure.apparatus[1], unsure: true }
    expect(
      paperPassed(
        withPaperCheck(emptyProgress(), mixtures, filter, unsure)!,
        mixtures.id,
        'do-filter',
      ),
    ).toBe(false)
  })

  it('forgets the result when the drawing changes, and keeps the chosen path', () => {
    const passed = withPaperUse(
      withPaperCheck(emptyProgress(), mixtures, filter, filterWithFunnel())!,
      'do-filter',
      'paper',
    )
    const changed = withoutPaperCheck(passed, 'do-filter')
    expect(changed.paper!['do-filter']).toEqual({ use: 'paper' })
    expect(paperPassed(changed, mixtures.id, 'do-filter')).toBe(false)
    // Nothing to forget: the progress is returned unchanged.
    expect(withoutPaperCheck(changed, 'do-filter')).toBe(changed)
  })

  it('steps without a paper setup take no result', () => {
    expect(
      withPaperCheck(emptyProgress(), mixtures, at('do-settle'), filterWithFunnel()),
    ).toBeNull()
  })
})
