// P5-12: documented substitutes only, lesson list first, good quality only, never
// another lesson material or a hazard; accepted substitutes stay labelled as substitutes.
import { catalogById, getLesson, hazardsFile, materialById } from '@/content'
import type { CatalogEntry, Lesson, Material } from '@/content/types'
import { kitStatus } from './kitGate'
import { substituteOptions, withAcceptedSubstitutes } from './substitutes'

const data = { materials: materialById, catalog: catalogById, hazards: hazardsFile }
const mixtures = getLesson('separating-mixtures')!
const cabbage = getLesson('red-cabbage-ph')!
const ids = (o: { id: string }[]) => o.map((x) => x.id)

describe('substituteOptions', () => {
  it('uses the material list when the lesson has none, good quality only', () => {
    const cups = substituteOptions(mixtures, 'cups', data)
    // container_clear: bottle 0.8 (offered), bowl 0.5 (workable only: not offered)
    expect(ids(cups)).toEqual(['bottle'])
    expect(cups[0]).toMatchObject({ from: 'general', quality: 0.8 })
    expect(cups[0].name.en).toBe('Plastic bottle')
  })

  it("prefers the lesson's own catalog list and keeps to it", () => {
    const entry = catalogById.get('separating-mixtures')!
    const catalog = new Map<string, CatalogEntry>([
      [
        'separating-mixtures',
        { ...entry, substitutes: { container_clear: [{ id: 'bowl', quality: 0.8 }] } },
      ],
    ])
    const cups = substituteOptions(mixtures, 'cups', { ...data, catalog })
    expect(ids(cups)).toEqual(['bowl'])
    expect(cups[0].from).toBe('lesson')
    // An empty lesson list means "no substitute here", even if the material has some.
    const none = new Map<string, CatalogEntry>([
      ['separating-mixtures', { ...entry, substitutes: { container_clear: [] } }],
    ])
    expect(substituteOptions(mixtures, 'cups', { ...data, catalog: none })).toEqual([])
  })

  it('offers no sugar for salt or salt for sugar where the lesson depends on which (C-20)', () => {
    // Evaporating sugar water leaves syrup, not the salt crystals the lesson checks for;
    // the starch test needs sugar to show that sugar is not starch.
    expect(substituteOptions(mixtures, 'salt', data)).toEqual([])
    expect(substituteOptions(getLesson('starch-iodine-test')!, 'sugar', data)).toEqual([])
    // Dissolving speed still works with salt: the general list applies there.
    expect(ids(substituteOptions(getLesson('solubility-rate')!, 'sugar', data))).toContain('salt')
  })

  it('never offers another material of the same lesson', () => {
    // Vinegar's documented substitute is citrus, but calamansi already has its own role here.
    expect(ids(substituteOptions(cabbage, 'acid2', data))).not.toContain('citrus')
  })

  it('shows the safety note recorded for the substitute with a lesson material', () => {
    const lesson = {
      id: 'demo',
      materials: [
        {
          id: 'acid',
          materialIds: ['vinegar'],
          name: { en: 'Vinegar' },
          quantity: 1,
          required: true,
        },
        {
          id: 'extract',
          materialIds: ['red_cabbage'],
          name: { en: 'Extract' },
          quantity: 1,
          required: true,
        },
      ],
    } as unknown as Lesson
    const [citrus] = substituteOptions(lesson, 'acid', data)
    expect(citrus.id).toBe('citrus')
    expect(citrus.safety?.en).toBeTruthy()
  })

  it('never offers a household hazard, even if data listed one', () => {
    const materials = new Map<string, Material>(materialById)
    const salt = materials.get('salt')!
    materials.set('salt', { ...salt, substitutes: [{ id: 'bleach', quality: 1 }] })
    materials.set('bleach', { ...salt, id: 'bleach', substitutes: [] })
    expect(substituteOptions(mixtures, 'salt', { ...data, materials })).toEqual([])
  })

  it('returns nothing when no substitute is documented', () => {
    expect(substituteOptions(mixtures, 'sand', data)).toEqual([])
    expect(substituteOptions(mixtures, 'cloth', data)).toEqual([])
  })
})

describe('accepted substitutes', () => {
  it('cover a missing material in the lesson quantity, labelled as a substitute', () => {
    const out = withAcceptedSubstitutes(
      mixtures,
      { cups: { count: 0, source: 'none' } },
      {
        cups: 'bottle',
      },
    )
    expect(out.cups).toEqual({ count: 2, source: 'substitute' })
  })

  it('never replace an item the group has', () => {
    const states = {
      cups: { count: 2, source: 'manual' as const },
      salt: { count: 1, source: 'detected' as const },
    }
    expect(withAcceptedSubstitutes(mixtures, states, { cups: 'bottle', salt: 'sugar' })).toEqual(
      states,
    )
  })

  it('cover a required item in the preparation check, but a confirmed item wins', () => {
    const rest = ['sand', 'salt', 'water', 'cloth']
    expect(kitStatus(mixtures, rest).ready).toBe(false)
    const k = kitStatus(mixtures, rest, {}, { cups: 'bottle' })
    expect(k.ready).toBe(true)
    expect(k.items.find((i) => i.id === 'cups')).toMatchObject({
      confirmed: false,
      covered: true,
      substitute: 'bottle',
    })
    const both = kitStatus(mixtures, ['cups', ...rest], {}, { cups: 'bottle' })
    expect(both.items.find((i) => i.id === 'cups')?.substitute).toBeUndefined()
  })
})
