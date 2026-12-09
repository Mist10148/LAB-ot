// P7-25: on the Paper Mode path the deterministic setup check controls the lesson step:
// "Check my step" and Next open only while the step's saved setup passes. The result is
// saved per step, survives a reload, never carries to another step, is forgotten when the
// drawing changes, and the on-screen bench fallback uses the step's normal checks.
import 'fake-indexeddb/auto'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flattenSteps, getLesson } from '@/content'
import type { Mode } from '@/content/types'
import type { Assignment } from '@/features/classroom/api'
import { useClassroom } from '@/features/classroom/store'
import { filterClothOnly, filterWithFunnel } from '@/features/paper/setupFixtures'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { initialContents, pour, virtualSetup, type BenchContents } from '@/features/rules/reactions'
import { db, saveSession } from '@/lib/db'
import { createSession, loadSession, type PlayerProgress } from './session'
import { usePlayer } from './usePlayer'

vi.mock('@/lib/flags', async (orig) => {
  const real = await orig<typeof import('@/lib/flags')>()
  return { flags: { ...real.flags, paperMode: true } }
})

const mixtures = getLesson('separating-mixtures')!
const steps = flattenSteps(mixtures)
const indexOf = (id: string) => steps.findIndex((s) => s.id === id)
const before = (id: string) => steps.slice(0, indexOf(id)).map((s) => s.id)

/** What the Virtual bench holds after these pours (the step's bench checks read it). */
function benchAfter(...pours: [string, string][]): BenchContents {
  const setup = virtualSetup(mixtures)
  let c = initialContents(setup)
  for (const [source, vessel] of pours) {
    const out = pour(setup, c, { source, vessel }, (i) => CATALOG[i as ItemId].capacityMl)
    if (out.ok) c = out.contents
  }
  return c
}
const mixed: [string, string][] = [
  ['water', 'cupA'],
  ['sand', 'cupA'],
  ['salt', 'cupA'],
]

/** A Virtual session at a step, with the earlier steps done and the step's safety notes read. */
async function sessionAt(
  stepId: string,
  opts: { mode?: Mode; assignmentId?: string; progress?: Partial<PlayerProgress> } = {},
) {
  const s = await createSession(mixtures, opts.mode ?? 'virtual', {
    groupName: 'G',
    classCode: '',
    assignmentId: opts.assignmentId,
  })
  const state: PlayerProgress = {
    ...(s.state as PlayerProgress),
    stepIndex: indexOf(stepId),
    completedSteps: before(stepId),
    acknowledged: ['eyes', 'no-flame', 'wash-hands'],
    kitReady: true,
    ...opts.progress,
  }
  await saveSession({ ...s, state })
  return s.id
}

async function open(id: string) {
  const hook = renderHook(() => usePlayer(id))
  await waitFor(() => expect(hook.result.current.loaded).toBe(true))
  return hook
}

const broken = () => {
  const s = filterClothOnly()
  s.relations = s.relations.filter((r) => r.type !== 'flow')
  return s
}

beforeEach(async () => {
  await db.sessions.clear()
  await db.events.clear()
  useClassroom.setState({ assignments: [], classId: null })
})

describe('paper path gates the step (P7-25)', () => {
  it('keeps Check and Next shut until the setup check passes, whatever is ticked by hand', async () => {
    const { result } = await open(await sessionAt('do-filter'))
    expect(result.current.paper).toEqual({ stage: 'filter', onPaper: true, passed: false })
    // Ticking the self-report by hand does not stand in for the drawing.
    act(() => result.current.actions.setSelfReport('filtered', true))
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).not.toBe('correct')
    expect(result.current.canAdvance).toBe(false)
    // A failed setup keeps it shut.
    act(() => void result.current.actions.recordPaperCheck(broken()))
    expect(result.current.paper.passed).toBe(false)
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).not.toBe('correct')
    expect(result.current.canAdvance).toBe(false)
    // A passing setup opens the normal checks, and then Next.
    act(() => void result.current.actions.recordPaperCheck(filterWithFunnel()))
    expect(result.current.paper.passed).toBe(true)
    expect(result.current.canAdvance).toBe(false)
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).toBe('correct')
    expect(result.current.canAdvance).toBe(true)
  })

  it('an unreviewed setup never passes', async () => {
    const { result } = await open(await sessionAt('do-filter'))
    const unsure = filterWithFunnel()
    unsure.relations[2] = { ...unsure.relations[2], unsure: true }
    act(() => void result.current.actions.recordPaperCheck(unsure))
    expect(result.current.paper.passed).toBe(false)
  })

  it('keeps the safety acknowledgement: a passing setup alone is not enough', async () => {
    const { result } = await open(await sessionAt('do-filter', { progress: { acknowledged: [] } }))
    act(() => void result.current.actions.recordPaperCheck(filterWithFunnel()))
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).not.toBe('correct')
    expect(result.current.canAdvance).toBe(false)
  })

  it('Next refuses to move on while the step is shut', async () => {
    const id = await sessionAt('do-filter')
    const { result } = await open(id)
    await act(async () => void (await result.current.actions.next()))
    expect(result.current.progress.stepIndex).toBe(indexOf('do-filter'))
    expect((await loadSession(id))!.state).toMatchObject({ stepIndex: indexOf('do-filter') })
  })

  it('a saved pass survives a reload; the step is checked again before Next', async () => {
    const id = await sessionAt('do-filter')
    const first = await open(id)
    act(() => void first.result.current.actions.recordPaperCheck(filterWithFunnel()))
    await waitFor(async () =>
      expect(((await loadSession(id))!.state as PlayerProgress).paper?.['do-filter']).toMatchObject(
        {
          stage: 'filter',
          passed: true,
        },
      ),
    )
    first.unmount()
    const { result } = await open(id)
    expect(result.current.paper.passed).toBe(true)
    expect(result.current.canAdvance).toBe(false)
    act(() => void result.current.actions.check())
    expect(result.current.canAdvance).toBe(true)
  })

  it('a result never carries to another step', async () => {
    const id = await sessionAt('do-filter')
    const { result } = await open(id)
    act(() => void result.current.actions.recordPaperCheck(filterWithFunnel()))
    act(() => void result.current.actions.check())
    await act(async () => void (await result.current.actions.next()))
    expect(result.current.step?.id).toBe('do-evaporate')
    expect(result.current.paper).toEqual({ stage: 'evaporate', onPaper: true, passed: false })
    expect(result.current.canAdvance).toBe(false)
    // The filtering drawing does not pass the evaporating step either.
    act(() => void result.current.actions.recordPaperCheck(filterWithFunnel()))
    expect(result.current.paper.passed).toBe(false)
  })

  it('editing the drawing forgets the result and shuts the step again', async () => {
    const id = await sessionAt('do-filter')
    const { result } = await open(id)
    act(() => void result.current.actions.recordPaperCheck(filterWithFunnel()))
    act(() => void result.current.actions.check())
    expect(result.current.canAdvance).toBe(true)
    act(() => result.current.actions.invalidatePaperCheck())
    expect(result.current.paper.passed).toBe(false)
    expect(result.current.lastResult).toBeNull()
    expect(result.current.canAdvance).toBe(false)
    await waitFor(async () =>
      expect(((await loadSession(id))!.state as PlayerProgress).paper?.['do-filter']).toEqual({
        use: 'paper',
      }),
    )
  })
})

describe('the on-screen bench fallback (P7-25)', () => {
  it('stays in the same session and step and uses the normal checks, not the paper pass', async () => {
    const id = await sessionAt('do-filter')
    const { result } = await open(id)
    act(() => void result.current.actions.recordPaperCheck(filterWithFunnel()))
    act(() => void result.current.actions.check())
    expect(result.current.canAdvance).toBe(true)
    act(() => result.current.actions.setPaperUse('bench'))
    // Choosing the bench is not a pass: the step is checked again, the normal way.
    expect(result.current.paper).toMatchObject({ onPaper: false })
    expect(result.current.lastResult).toBeNull()
    expect(result.current.canAdvance).toBe(false)
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).not.toBe('correct')
    // Ticking the box is not enough: the bench has to show the filtering (P8-231).
    act(() => result.current.actions.setSelfReport('filtered', true))
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).toBe('not_yet')
    act(() => result.current.actions.setBench(benchAfter(...mixed, ['decant', 'cupB'])))
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).toBe('correct')
    expect(result.current.step?.id).toBe('do-filter')
    expect(result.current.session?.id).toBe(id)
    expect(await db.sessions.count()).toBe(1)
  })
})

describe('compatibility and restrictions (P7-25)', () => {
  it('opens an older session without Paper Mode state on the paper path, not passed', async () => {
    const id = await sessionAt('do-filter')
    const s = (await loadSession(id))!
    const { paper: _none, ...old } = s.state as PlayerProgress
    await saveSession({ ...s, state: old })
    const { result } = await open(id)
    expect(result.current.progress.paper).toBeUndefined()
    expect(result.current.paper).toEqual({ stage: 'filter', onPaper: true, passed: false })
  })

  it('does not trust a pass saved before setups were kept', async () => {
    const id = await sessionAt('do-filter', {
      progress: { paper: { 'do-filter': { use: 'paper', stage: 'filter', passed: true } } },
    })
    const { result } = await open(id)
    expect(result.current.paper.passed).toBe(false)
    expect(result.current.canAdvance).toBe(false)
  })

  it('a teacher assignment without Virtual, or a physical mode, keeps the normal step', async () => {
    const assignment: Assignment = {
      id: 'a1',
      classId: 'c1',
      lessonId: mixtures.id,
      allowedModes: ['improvised'],
      aiLanguage: 'en' as Assignment['aiLanguage'],
      hintLevel: 'guided' as Assignment['hintLevel'],
      allowVoice: true,
      opensAt: null,
      closesAt: null,
    }
    useClassroom.setState({ assignments: [assignment], classId: null })
    const restricted = await open(await sessionAt('do-filter', { assignmentId: 'a1' }))
    expect(restricted.result.current.paper).toEqual({ stage: null, onPaper: false, passed: false })
    let ok = true
    act(() => {
      ok = restricted.result.current.actions.recordPaperCheck(filterWithFunnel())
    })
    expect(ok).toBe(false)
    const physical = await open(await sessionAt('do-filter', { mode: 'improvised' }))
    expect(physical.result.current.paper.stage).toBeNull()
  })

  it('every other step keeps its normal checks', async () => {
    const { result } = await open(
      await sessionAt('do-settle', {
        progress: { selfReports: ['sand-settled'], bench: benchAfter(...mixed) },
      }),
    )
    expect(result.current.paper.stage).toBeNull()
    act(() => void result.current.actions.check())
    expect(result.current.lastResult?.status).toBe('correct')
  })
})
