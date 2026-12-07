// Safer substitutes and adult supervision: no sharp knife is ever offered, measuring and
// dropping roles keep a spoon-like substitute, and a step that uses sharp items,
// chemicals or hot water waits for an adult's confirmation in Full Kit and Improvised.
import 'fake-indexeddb/auto'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { catalogById, getLesson, hazardsFile, lessons, materialById } from '@/content'
import type { Mode } from '@/content/types'
import { db, saveSession, type SessionRecord } from '@/lib/db'
import { SupervisionNotice } from './components/SupervisionNotice'
import { emptyProgress, type PlayerProgress } from './session'
import { substituteOptions } from './substitutes'
import { stepSupervision, supervisionNoteId } from './supervision'
import { usePlayer } from './usePlayer'

const data = { materials: materialById, catalog: catalogById, hazards: hazardsFile }
const lesson = (id: string) => getLesson(id)!
const step = (lessonId: string, stepId: string) =>
  lesson(lessonId)
    .stages.flatMap((s) => s.steps)
    .find((s) => s.id === stepId)!
const kinds = (
  lessonId: string,
  stepId: string,
  mode: Mode = 'improvised',
  substitutes?: Record<string, string>,
) => stepSupervision(lesson(lessonId), step(lessonId, stepId), { mode, substitutes, ...data })

describe('substitutes stay safe and accurate', () => {
  it('never offers a sharp knife: the metal utensil is a fork or butter knife', () => {
    expect(materialById.get('metal_utensil')!.name.en).toBe('Metal fork or butter knife')
    for (const l of lessons)
      for (const m of l.materials)
        for (const o of substituteOptions(l, m.id, data))
          expect(o.name.en.toLowerCase().replace('butter knife', '')).not.toContain('knife')
  })

  it('a spoon that measures or drops gets a plastic spoon, never a fork', () => {
    for (const id of [
      'separating-mixtures',
      'solubility-rate',
      'baking-soda-balloon',
      'starch-iodine-test',
      'red-cabbage-ph',
    ]) {
      const lm = lesson(id).materials.find((m) => m.materialIds.includes('spoon'))!
      const ids = substituteOptions(lesson(id), lm.id, data).map((o) => o.id)
      expect(ids, id).toEqual(['plastic_spoon'])
    }
  })

  it('the magnet lesson tests another metal utensil, which stays blunt', () => {
    const opts = substituteOptions(lesson('magnet-properties'), 'spoon', data)
    expect(opts.map((o) => o.id)).toEqual(['metal_utensil'])
    expect(opts[0].supervision).toEqual([])
  })

  it('a bottle cut into a funnel is marked as needing an adult', () => {
    const opts = substituteOptions(lesson('separating-mixtures'), 'funnel', data)
    expect(opts.find((o) => o.id === 'bottle')?.supervision).toEqual(['sharp'])
  })

  it('the simple-circuits switch no longer uses thumbtacks', () => {
    const l = lesson('simple-circuits')
    const text = JSON.stringify([l.materials, l.stages])
    expect(text.toLowerCase()).not.toContain('thumbtack')
  })
})

describe('stepSupervision', () => {
  it('asks for an adult when a step uses a chemical', () => {
    expect(kinds('starch-iodine-test', 'do-drop')).toEqual(['chemical'])
    expect(kinds('red-cabbage-ph', 'do-e')).toEqual(['chemical'])
    expect(kinds('red-cabbage-ph', 'do-e', 'full_kit')).toEqual(['chemical'])
  })

  it('does not ask for steps with only food-safe items', () => {
    expect(kinds('red-cabbage-ph', 'do-a')).toEqual([])
    expect(kinds('separating-mixtures', 'prep-mix')).toEqual([])
    expect(kinds('magnet-properties', 'do-sort', 'improvised', { spoon: 'metal_utensil' })).toEqual(
      [],
    )
  })

  it('does not ask twice when the step already has its own adult confirmation', () => {
    expect(kinds('starch-iodine-test', 'prep-iodine')).toEqual([])
    expect(kinds('solubility-rate', 'do-warm')).toEqual([])
  })

  it('depends on what the group uses: a cut bottle as a funnel needs an adult', () => {
    expect(kinds('separating-mixtures', 'do-filter')).toEqual([])
    expect(kinds('separating-mixtures', 'do-filter', 'improvised', { funnel: 'bottle' })).toEqual([
      'sharp',
    ])
  })

  it('never asks in Virtual mode, where nothing is real', () => {
    expect(kinds('starch-iodine-test', 'do-drop', 'virtual')).toEqual([])
    expect(kinds('red-cabbage-ph', 'do-e', 'virtual')).toEqual([])
  })
})

describe('SupervisionNotice', () => {
  it('says why and confirms once an adult is watching', () => {
    const onConfirm = vi.fn()
    const { rerender } = render(
      <SupervisionNotice kinds={['chemical']} confirmed={false} onConfirm={onConfirm} />,
    )
    expect(screen.getByText('An adult watches this step')).toBeInTheDocument()
    expect(screen.getByText('It uses a chemical or a medicine.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'An adult is watching' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    rerender(<SupervisionNotice kinds={['chemical']} confirmed onConfirm={onConfirm} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows nothing when the step needs no adult', () => {
    const { container } = render(
      <SupervisionNotice kinds={[]} confirmed={false} onConfirm={() => {}} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})

describe('usePlayer waits for the adult', () => {
  beforeEach(async () => {
    await db.sessions.clear()
    await db.events.clear()
  })

  function session(mode: Mode): SessionRecord {
    const l = lesson('starch-iodine-test')
    const stepIndex = l.stages.flatMap((s) => s.steps).findIndex((s) => s.id === 'do-drop')
    const state: PlayerProgress = { ...emptyProgress(), stepIndex }
    return {
      id: `s-${mode}`,
      lessonId: l.id,
      mode,
      groupName: 'G',
      classCode: null,
      classId: null,
      assignmentId: null,
      status: 'in_progress',
      currentStepId: 'do-drop',
      flag: null,
      startedAt: 1,
      updatedAt: 1,
      completedAt: null,
      state,
      score: null,
    }
  }

  it('checks nothing and logs nothing until the adult confirms', async () => {
    await saveSession(session('improvised'))
    const { result } = renderHook(() => usePlayer('s-improvised'))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.supervision).toEqual(['chemical'])
    expect(result.current.supervised).toBe(false)
    expect(result.current.canAdvance).toBe(false)
    let out: ReturnType<typeof result.current.actions.check> = null
    act(() => {
      out = result.current.actions.check()
    })
    expect(out).toBeNull()
    expect(await db.events.where('type').equals('check_attempt').count()).toBe(0)

    act(() => result.current.actions.acknowledge(supervisionNoteId('do-drop')))
    expect(result.current.supervised).toBe(true)
    act(() => {
      out = result.current.actions.check()
    })
    expect(out).not.toBeNull()
    await waitFor(async () =>
      expect(await db.events.where('type').equals('check_attempt').count()).toBe(1),
    )
    const acks = await db.events.where('type').equals('safety_ack').toArray()
    expect(acks.map((e) => e.payload.noteId)).toEqual(['supervision:do-drop'])
  })

  it('Virtual mode never waits', async () => {
    await saveSession(session('virtual'))
    const { result } = renderHook(() => usePlayer('s-virtual'))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.supervision).toEqual([])
    expect(result.current.supervised).toBe(true)
  })
})
