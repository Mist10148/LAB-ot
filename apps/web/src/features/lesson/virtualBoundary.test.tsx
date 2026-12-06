// P5-13: virtual materials are used only while the group is in Virtual mode. Full Kit and
// Improvised count physical equipment and accepted documented substitutes only. Older
// sessions saved with virtual fills in a physical mode still load, keep their history,
// and show those items as missing again.
import 'fake-indexeddb/auto'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { getLesson, materialById } from '@/content'
import { makeEvent } from '@/features/assessment/events'
import { resolveMaterials } from '@/features/rules/engine'
import { db, recordEvent, saveSession, type SessionRecord } from '@/lib/db'
import { showsBench } from './modes'
import {
  createSession,
  emptyProgress,
  progressForMode,
  restoreProgress,
  virtualForMode,
  type PlayerProgress,
} from './session'
import { usePlayer } from './usePlayer'

const cabbage = getLesson('red-cabbage-ph')!
const circuits = getLesson('simple-circuits')!
const allIds = cabbage.materials.map((m) => m.id)
const owner = { groupName: 'G', classCode: '' }

/** A session saved before P5-13: Improvised, with gaps filled virtually. */
function oldSession(mode: SessionRecord['mode'] = 'improvised'): SessionRecord {
  const state: PlayerProgress = {
    ...emptyProgress(),
    virtual: ['container', 'acid1'],
    colors: {
      cupA: { label: 'red_pink', uncertain: false, source: 'virtual' },
      cupB: { label: 'purple', uncertain: false, source: 'camera' },
    },
  }
  return {
    id: `old-${mode}`,
    lessonId: cabbage.id,
    mode,
    groupName: 'G',
    classCode: null,
    classId: null,
    assignmentId: null,
    status: 'in_progress',
    currentStepId: 'prep-cups',
    flag: null,
    startedAt: 1,
    updatedAt: 1,
    completedAt: null,
    state,
    score: null,
  }
}

beforeEach(async () => {
  await db.sessions.clear()
  await db.events.clear()
})

describe('virtualForMode', () => {
  const p = { virtual: allIds }
  it('counts virtual materials in Virtual mode only', () => {
    expect(virtualForMode('virtual', p)).toEqual(allIds)
    expect(virtualForMode('improvised', p)).toEqual([])
    expect(virtualForMode('full_kit', p)).toEqual([])
  })

  it('leaves physical modes with no virtual source at all', () => {
    for (const mode of ['full_kit', 'improvised'] as const) {
      const states = resolveMaterials(
        cabbage,
        new Map(),
        materialById,
        new Set(virtualForMode(mode, p)),
      )
      expect(Object.values(states).some((s) => s.source === 'virtual')).toBe(false)
      expect(states.container).toEqual({ count: 0, source: 'none' })
    }
  })
})

describe('restoreProgress (older sessions)', () => {
  it('loads a physical session with virtual fills, keeping the list but not the simulated readings', () => {
    const p = restoreProgress(oldSession().state, 'improvised')
    expect(p.virtual).toEqual(['container', 'acid1'])
    expect(p.colors.cupA).toBeUndefined()
    expect(p.colors.cupB?.label).toBe('purple')
    // Fields added later still get their defaults.
    expect(p.rejected).toEqual([])
  })

  it('keeps everything in a Virtual session', () => {
    const p = restoreProgress(oldSession('virtual').state, 'virtual')
    expect(p.colors.cupA?.source).toBe('virtual')
  })
})

describe('switching modes', () => {
  it('sets Virtual readings aside when leaving Virtual, and fills again on return', () => {
    const v: PlayerProgress = {
      ...emptyProgress(),
      virtual: allIds,
      colors: { cupA: { label: 'red_pink', uncertain: false, source: 'virtual' } },
    }
    const imp = progressForMode(cabbage, v, 'improvised')
    expect(imp.colors.cupA).toBeUndefined()
    expect(virtualForMode('improvised', imp)).toEqual([])
    const back = progressForMode(cabbage, imp, 'virtual')
    expect(virtualForMode('virtual', back)).toEqual(allIds)
  })
})

describe('the bench and circuit board', () => {
  it('show in Virtual mode only', () => {
    const step = cabbage.stages[1].steps[0]
    const steps = cabbage.stages.flatMap((s) => s.steps)
    expect(showsBench('virtual', step, steps)).toBe(true)
    expect(showsBench('improvised', step, steps)).toBe(false)
    expect(showsBench('full_kit', step, steps)).toBe(false)
  })

  it('keep the circuit board on circuit steps of the Virtual circuits lesson', () => {
    const steps = circuits.stages.flatMap((s) => s.steps)
    const circuitStep = steps.find((s) => s.bench?.circuit)!
    const plain = steps.find((s) => !s.bench?.circuit)!
    expect(showsBench('virtual', circuitStep, steps)).toBe(true)
    expect(showsBench('virtual', plain, steps)).toBe(false)
    expect(showsBench('improvised', circuitStep, steps)).toBe(false)
  })
})

describe('usePlayer mode boundary', () => {
  it('resumes an old Improvised session: history kept, virtual items count as missing', async () => {
    const s = oldSession()
    await saveSession(s)
    const old = makeEvent(s.id, 'gap_filled', { materialId: 'container', how: 'virtual' })
    await recordEvent(old)

    const { result } = renderHook(() => usePlayer(s.id))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect('fillVirtual' in result.current.actions).toBe(false)
    expect(result.current.progress.virtual).toEqual(['container', 'acid1'])

    // Step 1 needs 5 cups: the old virtual cups no longer count.
    let out: ReturnType<typeof result.current.actions.check> = null
    act(() => {
      out = result.current.actions.check()
    })
    expect(out!.status).toBe('not_yet')

    // Simulated readings are refused outside Virtual.
    act(() =>
      result.current.actions.setColors({ cupC: { label: 'blue', uncertain: false } }, 'virtual'),
    )
    expect(result.current.progress.colors.cupC).toBeUndefined()

    // The historical event is untouched, and no new virtual fill is ever logged.
    await waitFor(async () => {
      const events = await db.events.where('sessionId').equals(s.id).toArray()
      expect(events.find((e) => e.id === old.id)).toEqual(old)
      expect(events.filter((e) => e.type === 'gap_filled')).toHaveLength(1)
    })
  })

  it('Improvised accounting: an accepted substitute is logged as a substitute, never virtual', async () => {
    const s = await createSession(cabbage, 'improvised', owner)
    const { result } = renderHook(() => usePlayer(s.id))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    act(() => result.current.actions.acceptSubstitute('container', 'bottle'))
    await waitFor(async () => {
      const filled = await db.events
        .where('sessionId')
        .equals(s.id)
        .filter((e) => e.type === 'gap_filled')
        .toArray()
      expect(filled.map((e) => e.payload.how)).toEqual(['substitute'])
    })
    expect(result.current.progress.virtual).toEqual([])
  })

  it('Full Kit refuses substitutes and virtual readings', async () => {
    const s = await createSession(cabbage, 'full_kit', owner)
    const { result } = renderHook(() => usePlayer(s.id))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    act(() => result.current.actions.acceptSubstitute('container', 'bottle'))
    act(() => result.current.actions.applyVirtualResult())
    expect(result.current.progress.substitutes ?? {}).toEqual({})
    expect(result.current.progress.virtual).toEqual([])
    expect(
      await db.events
        .where('sessionId')
        .equals(s.id)
        .filter((e) => e.type === 'gap_filled')
        .count(),
    ).toBe(0)
  })

  it('Virtual is unchanged: every material counts and simulated readings apply', async () => {
    const s = await createSession(cabbage, 'virtual', owner)
    const { result } = renderHook(() => usePlayer(s.id))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.progress.virtual).toEqual(allIds)
    let out: ReturnType<typeof result.current.actions.check> = null
    act(() => {
      out = result.current.actions.check()
    })
    expect(out!.status).toBe('correct')
    act(() =>
      result.current.actions.setColors(
        { cupA: { label: 'red_pink', uncertain: false } },
        'virtual',
      ),
    )
    expect(result.current.progress.colors.cupA?.source).toBe('virtual')
  })
})
