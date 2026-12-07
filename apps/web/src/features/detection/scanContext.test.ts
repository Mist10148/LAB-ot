import { expectedFirst, labEveryFrame, PREFER, trackerOptions } from './scanContext'
import { Thresholds } from './thresholds'

const materials = [
  { id: 'container_clear', detectClasses: ['cup', 'wine glass', 'lab_beaker'] },
  { id: 'bottle', detectClasses: ['bottle'] },
  { id: 'spoon', detectClasses: ['spoon'] },
]
const t = new Thresholds(undefined, undefined, ['bleach_bottle'])
const rule = (l: string) => t.rule(l)
const hazards = new Set(['bleach_bottle'])

describe('scan context (P8-91)', () => {
  it('prefers the lab label in Full Kit and the household label in Improvised', () => {
    const kit = trackerOptions({ mode: 'full_kit' }, materials, rule, hazards)
    const home = trackerOptions({ mode: 'improvised' }, materials, rule, hazards)
    expect(kit.weight!('lab_beaker')).toBe(PREFER)
    expect(kit.weight!('cup')).toBe(1)
    expect(home.weight!('cup')).toBe(PREFER)
    expect(home.weight!('lab_beaker')).toBe(1)
  })

  it('asks "beaker or cup?" in Full Kit, but not in Improvised where both are the same', () => {
    const kit = trackerOptions({ mode: 'full_kit' }, materials, rule, hazards)
    const home = trackerOptions({ mode: 'improvised' }, materials, rule, hazards)
    expect(kit.askable!('lab_beaker', 'cup')).toBe(true)
    expect(home.askable!('lab_beaker', 'cup')).toBe(false)
    expect(home.askable!('cup', 'wine glass')).toBe(false)
    expect(home.askable!('cup', 'bottle')).toBe(true)
  })

  it('makes an item the lesson does not need wait one more frame, never a hazard', () => {
    const o = trackerOptions(
      { mode: 'improvised', expected: ['container_clear'] },
      materials,
      rule,
      hazards,
    )
    expect(o.extraNeed!('cup')).toBe(0)
    expect(o.extraNeed!('spoon')).toBe(1)
    expect(o.extraNeed!('bleach_bottle')).toBe(0)
  })

  it('runs the lab model every frame only where the mode wants it and the device can afford it', () => {
    expect(labEveryFrame({ mode: 'full_kit' }, 'high', null)).toBe(true)
    expect(labEveryFrame({ mode: 'full_kit' }, 'medium', 80)).toBe(true)
    expect(labEveryFrame({ mode: 'full_kit' }, 'medium', 200)).toBe(false)
    expect(labEveryFrame({ mode: 'full_kit' }, 'low', 20)).toBe(false)
    expect(labEveryFrame({ mode: 'improvised' }, 'high', 20)).toBe(false)
    // The Finder and the sandbox look for both kinds: every frame on a High device only.
    expect(labEveryFrame({ mode: 'finder' }, 'high', null)).toBe(true)
    expect(labEveryFrame({ mode: 'sandbox' }, 'medium', 20)).toBe(false)
  })

  it('lists expected items first, keeping the rest in order', () => {
    const items = ['spoon', 'bottle', 'container_clear', 'salt']
    expect(expectedFirst(items, (x) => x, ['container_clear', 'bottle'])).toEqual([
      'container_clear',
      'bottle',
      'spoon',
      'salt',
    ])
    expect(expectedFirst(items, (x) => x, undefined)).toEqual(items)
  })
})
