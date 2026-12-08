import { describe, expect, it, vi } from 'vitest'
import { dispatchIntent, intentAllowed, POUR_TILT_DEG, type IntentTargets } from './intents'
import type { ArInteraction } from '@/lib/settings'

function targets(over: { canPour?: boolean; source?: string | null; target?: string | null } = {}) {
  const drag = {
    source: over.source ?? null,
    target: over.target ?? null,
    begin: vi.fn(),
    move: vi.fn(),
    end: vi.fn(),
    cancel: vi.fn(),
  }
  const t = {
    bench: {
      canPour: over.canPour ?? true,
      setSource: vi.fn(),
      pour: vi.fn(),
      knock: vi.fn(),
      standUp: vi.fn(),
    },
    drag,
    view: { zoom: vi.fn(), orbit: vi.fn() },
    changed: vi.fn(),
  } satisfies IntentTargets
  return t
}

const MODES: ArInteraction[] = ['hand', 'touch', 'buttons', 'view']

describe('intentAllowed (P8-175)', () => {
  it('lets every mode look around', () => {
    for (const m of MODES) {
      expect(intentAllowed(m, 'zoom')).toBe(true)
      expect(intentAllowed(m, 'orbit')).toBe(true)
    }
  })
  it('View only pours nothing and chooses nothing', () => {
    for (const type of ['select', 'pour', 'standUp', 'carry', 'knock'] as const)
      expect(intentAllowed('view', type)).toBe(false)
  })
  it('Buttons chooses, pours and stands up but never carries or knocks', () => {
    for (const type of ['select', 'pour', 'standUp'] as const)
      expect(intentAllowed('buttons', type)).toBe(true)
    for (const type of ['carry', 'move', 'tilt', 'release', 'knock'] as const)
      expect(intentAllowed('buttons', type)).toBe(false)
  })
  it('Hand allows exactly what Touch & mouse allows', () => {
    for (const type of [
      'select',
      'carry',
      'move',
      'tilt',
      'release',
      'cancel',
      'pour',
      'knock',
      'standUp',
      'zoom',
      'orbit',
    ] as const)
      expect(intentAllowed('hand', type)).toBe(intentAllowed('touch', type))
  })
})

describe('dispatchIntent (P8-175)', () => {
  it('a button pour goes to useBenchPour with via "button"', () => {
    const t = targets()
    expect(dispatchIntent('buttons', { type: 'pour', vesselId: 'cup-a' }, t)).toBe(true)
    expect(t.bench.pour).toHaveBeenCalledWith('cup-a', undefined, 'button')
  })
  it('refuses a pour when the step has nothing to pour, and in View only', () => {
    const t = targets({ canPour: false })
    expect(dispatchIntent('touch', { type: 'pour', vesselId: 'cup-a' }, t)).toBe(false)
    const v = targets()
    expect(dispatchIntent('view', { type: 'pour', vesselId: 'cup-a' }, v)).toBe(false)
    expect(v.bench.pour).not.toHaveBeenCalled()
  })
  it('carry chooses the source and starts the drag', () => {
    const t = targets()
    expect(dispatchIntent('hand', { type: 'carry', sourceId: 'jar', at: { x: 1, z: 2 } }, t)).toBe(
      true,
    )
    expect(t.bench.setSource).toHaveBeenCalledWith('jar')
    expect(t.drag.begin).toHaveBeenCalledWith('jar', { x: 1, z: 2 })
    expect(t.changed).toHaveBeenCalled()
  })
  it('Buttons cannot carry', () => {
    const t = targets()
    expect(
      dispatchIntent('buttons', { type: 'carry', sourceId: 'jar', at: { x: 0, z: 0 } }, t),
    ).toBe(false)
    expect(t.drag.begin).not.toHaveBeenCalled()
  })
  it('move, release and cancel need something carried', () => {
    const idle = targets()
    expect(dispatchIntent('touch', { type: 'move', at: { x: 0, z: 0 } }, idle)).toBe(false)
    expect(dispatchIntent('touch', { type: 'release' }, idle)).toBe(false)
    expect(dispatchIntent('touch', { type: 'cancel' }, idle)).toBe(false)
    const held = targets({ source: 'jar' })
    expect(dispatchIntent('touch', { type: 'move', at: { x: 5, z: 6 }, now: 10 }, held)).toBe(true)
    expect(held.drag.move).toHaveBeenCalledWith({ x: 5, z: 6 }, 10)
    expect(dispatchIntent('touch', { type: 'release' }, held)).toBe(true)
    expect(held.drag.end).toHaveBeenCalled()
    expect(dispatchIntent('hand', { type: 'cancel' }, held)).toBe(true)
    expect(held.drag.cancel).toHaveBeenCalled()
  })
  it('a wrist tilt pours into the cup under the spout only past the threshold', () => {
    const t = targets({ source: 'jar', target: 'cup-b' })
    expect(dispatchIntent('hand', { type: 'tilt', deg: POUR_TILT_DEG - 1 }, t)).toBe(false)
    expect(dispatchIntent('hand', { type: 'tilt', deg: POUR_TILT_DEG + 10 }, t)).toBe(true)
    expect(t.bench.pour).toHaveBeenCalledWith('cup-b', 'jar', 'tilt')
    const nowhere = targets({ source: 'jar' })
    expect(dispatchIntent('hand', { type: 'tilt', deg: 90 }, nowhere)).toBe(false)
  })
  it('zoom and orbit reach the view, and need one', () => {
    const t = targets()
    expect(dispatchIntent('view', { type: 'zoom', factor: 1.2 }, t)).toBe(true)
    expect(t.view.zoom).toHaveBeenCalledWith(1.2)
    expect(dispatchIntent('view', { type: 'orbit', dx: 3, dy: -2 }, t)).toBe(true)
    expect(t.view.orbit).toHaveBeenCalledWith(3, -2)
    expect(dispatchIntent('view', { type: 'zoom', factor: 0 }, t)).toBe(false)
    expect(dispatchIntent('view', { type: 'zoom', factor: 2 }, { bench: t.bench })).toBe(false)
  })
  it('stand up and knock reach useBenchPour', () => {
    const t = targets()
    expect(dispatchIntent('buttons', { type: 'standUp', vesselId: 'cup-a' }, t)).toBe(true)
    expect(t.bench.standUp).toHaveBeenCalledWith('cup-a')
    expect(
      dispatchIntent(
        'touch',
        { type: 'knock', vesselId: 'cup-a', kind: 'tip', dir: { x: -1, z: 0 } },
        t,
      ),
    ).toBe(true)
    expect(t.bench.knock).toHaveBeenCalledWith('cup-a', 'tip', { x: -1, z: 0 })
  })
})
