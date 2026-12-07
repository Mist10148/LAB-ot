// P5-14, P7-21: Paper Mode is an optional pathway inside Virtual mode, only for lessons
// that explicitly support it, behind its feature flag, and only when the teacher's
// assignment allows Virtual. It is offered at the lesson steps whose setup can be drawn,
// inside the same session, and each setup check counts only for its own step.
import 'fake-indexeddb/auto'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { flattenSteps, getLesson, lessons } from '@/content'
import type { Mode } from '@/content/types'
import { createSession, emptyProgress, loadSession } from '@/features/lesson/session'
import { lessonHasBench, showsBench } from '@/features/lesson/modes'
import { usePlayer } from '@/features/lesson/usePlayer'
import { db, saveSession } from '@/lib/db'
import { flags } from '@/lib/flags'
import { PAPER_SETUPS } from '../../../../../supabase/functions/_shared/paper-setups.ts'
import {
  legacyPaperRedirect,
  PAPER_LESSON_IDS,
  paperEligible,
  paperStageAt,
  paperStageForStep,
} from './lessons'
import { paperPassed, paperUse, withPaperCheck, withPaperUse } from './stepResult'

const mixtures = getLesson('separating-mixtures')!
const circuits = getLesson('simple-circuits')!
const cabbage = getLesson('red-cabbage-ph')!
const owner = { groupName: 'G', classCode: '' }

beforeEach(async () => {
  await db.sessions.clear()
  await db.events.clear()
})

describe('paperEligible', () => {
  it('needs the feature flag (off by default)', () => {
    expect(flags.paperMode).toBe(false)
    expect(paperEligible(mixtures)).toBe(false)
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
    // The flag (off by default) and the teacher's assignment.
    expect(paperStageAt(mixtures, filter, { mode: 'virtual' })).toBeNull()
    expect(
      paperStageAt(mixtures, filter, { mode: 'virtual', allowed: ['improvised'], ...on }),
    ).toBeNull()
    expect(paperStageAt(mixtures, filter, { mode: 'virtual', allowed: ['virtual'], ...on })).toBe(
      'filter',
    )
  })
})

describe('setup results belong to their step (P7-21)', () => {
  const filter = at('do-filter')
  const evaporate = at('do-evaporate')

  it('drawing on paper is the guided way until the bench is picked; a result survives the switch', () => {
    const p = emptyProgress()
    expect(paperUse(p, 'do-filter')).toBe('paper')
    const checked = withPaperCheck(p, mixtures, filter, 'filter', true)!
    const onBench = withPaperUse(checked, 'do-filter', 'bench')
    expect(paperUse(onBench, 'do-filter')).toBe('bench')
    expect(paperPassed(onBench, mixtures.id, 'do-filter')).toBe(true)
    expect(paperUse(withPaperUse(onBench, 'do-filter', 'paper'), 'do-filter')).toBe('paper')
  })

  it('a filtering result can never satisfy evaporation', () => {
    const p = emptyProgress()
    // A filter check is refused at the evaporating step, and the other way round.
    expect(withPaperCheck(p, mixtures, evaporate, 'filter', true)).toBeNull()
    expect(withPaperCheck(p, mixtures, filter, 'evaporate', true)).toBeNull()
    const passed = withPaperCheck(p, mixtures, filter, 'filter', true)!
    expect(paperPassed(passed, mixtures.id, 'do-filter')).toBe(true)
    expect(paperPassed(passed, mixtures.id, 'do-evaporate')).toBe(false)
    // Only the filter step's self-report is ticked.
    expect(passed.selfReports).toEqual(['filtered'])
    // A result saved under the wrong step (an edited save) does not count either.
    const moved = {
      ...p,
      paper: { 'do-evaporate': { use: 'paper' as const, stage: 'filter', passed: true } },
    }
    expect(paperPassed(moved, mixtures.id, 'do-evaporate')).toBe(false)
  })

  it('a failed check never leaves a paper pass behind (P7-24); bench ticks stay', () => {
    // Ticked by the on-screen bench, then a failed drawing: the bench's tick stays.
    const bench = { ...emptyProgress(), selfReports: ['filtered'] }
    const failed = withPaperCheck(bench, mixtures, filter, 'filter', false)!
    expect(failed.selfReports).toEqual(['filtered'])
    expect(paperPassed(failed, mixtures.id, 'do-filter')).toBe(false)
    // Passed on paper, then edited and failed: the step is no longer ticked.
    const passed = withPaperCheck(emptyProgress(), mixtures, filter, 'filter', true)!
    const redone = withPaperCheck(passed, mixtures, filter, 'filter', false)!
    expect(redone.selfReports).toEqual([])
    expect(paperPassed(redone, mixtures.id, 'do-filter')).toBe(false)
  })

  it('steps without a paper setup take no result', () => {
    expect(withPaperCheck(emptyProgress(), mixtures, at('do-settle'), 'filter', true)).toBeNull()
  })
})

describe('session continuity (P7-21)', () => {
  async function virtualAt(stepId: string, mode: Mode = 'virtual') {
    const s = await createSession(mixtures, mode, owner)
    const index = mixSteps.findIndex((x) => x.id === stepId)
    const state = { ...emptyProgress(), ...(s.state as object), stepIndex: index, kitReady: true }
    await saveSession({ ...s, state })
    return s.id
  }

  it('switching to the bench and back, and retrying, keep the same session and step', async () => {
    const id = await virtualAt('do-filter')
    const { result } = renderHook(() => usePlayer(id))
    await waitFor(() => expect(result.current.step?.id).toBe('do-filter'))
    act(() => result.current.actions.setPaperUse('bench'))
    act(() => result.current.actions.setPaperUse('paper'))
    let ok = false
    act(() => {
      ok = result.current.actions.recordPaperCheck('filter', false)
    })
    expect(ok).toBe(true)
    act(() => {
      ok = result.current.actions.recordPaperCheck('filter', true)
    })
    expect(ok).toBe(true)
    await waitFor(async () => {
      const saved = await loadSession(id)
      const p = saved!.state as ReturnType<typeof emptyProgress>
      expect(p.paper?.['do-filter']).toEqual({ use: 'paper', stage: 'filter', passed: true })
    })
    const saved = await loadSession(id)
    const p = saved!.state as ReturnType<typeof emptyProgress>
    expect(p.stepIndex).toBe(mixSteps.findIndex((x) => x.id === 'do-filter'))
    expect(p.selfReports).toContain('filtered')
    expect(saved!.currentStepId).toBe('do-filter')
    expect(await db.sessions.count()).toBe(1)
  })

  it('refuses another step’s setup and any physical-mode session', async () => {
    const id = await virtualAt('do-filter')
    const { result } = renderHook(() => usePlayer(id))
    await waitFor(() => expect(result.current.step?.id).toBe('do-filter'))
    let ok = true
    act(() => {
      ok = result.current.actions.recordPaperCheck('evaporate', true)
    })
    expect(ok).toBe(false)
    expect(result.current.progress.paper).toBeUndefined()

    const imp = await virtualAt('do-filter', 'improvised')
    const other = renderHook(() => usePlayer(imp))
    await waitFor(() => expect(other.result.current.step?.id).toBe('do-filter'))
    act(() => {
      ok = other.result.current.actions.recordPaperCheck('filter', true)
      other.result.current.actions.setPaperUse('bench')
    })
    expect(ok).toBe(false)
    expect(other.result.current.progress.paper).toBeUndefined()
  })
})
