import type { Check, Step } from '@/content/types'
import { getLesson, materialById } from '@/content'
import { buildInventory } from '@/features/finder/inventory'
import { materialsFile } from '@/content'
import { evaluateCheck, evaluateStep, resolveMaterials, type CheckContext } from './engine'

const fail = { en: 'x' }
const ctx = (over: Partial<CheckContext> = {}): CheckContext => ({
  materials: {},
  detectedClasses: new Set(),
  colors: {},
  completedSteps: new Set(),
  acknowledged: new Set(),
  selfReports: new Set(),
  ...over,
})

describe('evaluateCheck', () => {
  it('present / count', () => {
    const present: Check = { id: 'p', type: 'present', material: 'cup', fail }
    const count: Check = { id: 'c', type: 'count', material: 'cup', min: 5, fail }
    const c = ctx({ materials: { cup: { count: 4, source: 'detected' } } })
    expect(evaluateCheck(present, c)).toBe('pass')
    expect(evaluateCheck(count, c)).toBe('fail')
    expect(
      evaluateCheck(present, ctx({ materials: { cup: { count: 1, source: 'virtual' } } })),
    ).toBe('pass')
  })

  it('absent fails when a forbidden class is detected', () => {
    const check: Check = { id: 'a', type: 'absent', detectClass: 'bleach_bottle', fail }
    expect(evaluateCheck(check, ctx({ detectedClasses: new Set(['bleach_bottle']) }))).toBe('fail')
    // Detected beats a self-report.
    expect(
      evaluateCheck(
        check,
        ctx({ detectedClasses: new Set(['bleach_bottle']), selfReports: new Set(['a']) }),
      ),
    ).toBe('fail')
  })

  it('absent only passes on the camera when the detector can really see that class', () => {
    const check: Check = { id: 'a', type: 'absent', detectClass: 'bleach_bottle', fail }
    const trusted = { ready: true, fresh: true, labels: new Set(['bleach_bottle']) }
    expect(evaluateCheck(check, ctx({ detector: trusted }))).toBe('pass')
    expect(evaluateCheck(check, ctx({ detector: { ...trusted, fresh: false } }))).toBe('uncertain')
    expect(evaluateCheck(check, ctx({ detector: { ...trusted, ready: false } }))).toBe('uncertain')
    // The v0 COCO model has no bleach class: never a silent pass.
    expect(
      evaluateCheck(check, ctx({ detector: { ...trusted, labels: new Set(['bottle']) } })),
    ).toBe('uncertain')
    expect(evaluateCheck(check, ctx())).toBe('uncertain')
  })

  it('absent passes on a self-report when the camera cannot vouch', () => {
    const check: Check = { id: 'a', type: 'absent', detectClass: 'bleach_bottle', fail }
    expect(evaluateCheck(check, ctx({ selfReports: new Set(['a']) }))).toBe('pass')
  })

  it('color_in passes, fails or is uncertain', () => {
    const check: Check = { id: 'k', type: 'color_in', region: 'A', labels: ['red_pink'], fail }
    expect(
      evaluateCheck(check, ctx({ colors: { A: { label: 'red_pink', uncertain: false } } })),
    ).toBe('pass')
    expect(
      evaluateCheck(check, ctx({ colors: { A: { label: 'purple', uncertain: false } } })),
    ).toBe('fail')
    expect(evaluateCheck(check, ctx({ colors: { A: { label: 'purple', uncertain: true } } }))).toBe(
      'uncertain',
    )
    expect(evaluateCheck(check, ctx())).toBe('uncertain')
  })

  it('B-01: an uncertain reading never passes, even when its nearest band is accepted', () => {
    const check: Check = { id: 'k', type: 'color_in', region: 'A', labels: ['red_pink'], fail }
    expect(
      evaluateCheck(check, ctx({ colors: { A: { label: 'red_pink', uncertain: true } } })),
    ).toBe('uncertain')
  })

  it('B-04: missing materials are uncertain, not a scored fail, while the detector warms up', () => {
    const present: Check = { id: 'p', type: 'present', material: 'cup', fail }
    const count: Check = { id: 'c', type: 'count', material: 'cup', min: 5, max: 6, fail }
    const warming = { ready: false, fresh: false, labels: new Set(['cup']) }
    const live = { ready: true, fresh: true, labels: new Set(['cup']) }
    expect(evaluateCheck(present, ctx({ detector: warming }))).toBe('uncertain')
    expect(evaluateCheck(present, ctx({ detector: live }))).toBe('fail')
    expect(evaluateCheck(present, ctx())).toBe('fail') // Virtual Mode: no camera at all
    const three = { cup: { count: 3, source: 'detected' as const } }
    expect(evaluateCheck(count, ctx({ materials: three, detector: warming }))).toBe('uncertain')
    expect(evaluateCheck(count, ctx({ materials: three, detector: live }))).toBe('fail')
    // Too many is a real error, camera or not.
    const eight = { cup: { count: 8, source: 'detected' as const } }
    expect(evaluateCheck(count, ctx({ materials: eight, detector: warming }))).toBe('fail')
  })

  it('color_changed compares with the previous reading', () => {
    const check: Check = { id: 'k', type: 'color_changed', region: 'A', fail }
    const colors = { A: { label: 'green', uncertain: false } }
    expect(evaluateCheck(check, ctx({ colors, previousColors: { A: 'purple' } }))).toBe('pass')
    expect(evaluateCheck(check, ctx({ colors, previousColors: { A: 'green' } }))).toBe('fail')
    expect(evaluateCheck(check, ctx({ colors }))).toBe('uncertain')
  })

  it('order, ack and self_report', () => {
    expect(
      evaluateCheck(
        { id: 'o', type: 'order', after: 's1', fail },
        ctx({ completedSteps: new Set(['s1']) }),
      ),
    ).toBe('pass')
    expect(evaluateCheck({ id: 'k', type: 'ack', safetyNote: 'n', fail }, ctx())).toBe('fail')
    expect(
      evaluateCheck(
        { id: 'sr', type: 'self_report', question: fail, fail },
        ctx({ selfReports: new Set(['sr']) }),
      ),
    ).toBe('pass')
  })

  it('bench: judged from what the bench holds, never from a ticked box', () => {
    const vessel = (contents: Record<string, number>) => ({ contents, state: null })
    const need: Check = {
      id: 'b',
      type: 'bench',
      vessel: 'cupB',
      liquid: 'water',
      min: 80,
      max: 200,
      fail,
    }
    const run = (c: Check, bench?: Record<string, ReturnType<typeof vessel>>) =>
      evaluateCheck(c, ctx({ bench, selfReports: new Set(['b']) }))
    expect(run(need, { cupB: vessel({ water: 120 }) })).toBe('pass')
    expect(run(need, { cupB: vessel({ water: 30 }) })).toBe('fail') // too little
    expect(run(need, { cupB: vessel({ water: 500 }) })).toBe('fail') // too much
    expect(run(need, { cupA: vessel({ water: 120 }) })).toBe('fail') // wrong vessel
    expect(run(need, {})).toBe('fail') // nothing poured, box ticked
    // With no liquid range at all, anything above zero counts; `max: 0` means none.
    const any: Check = { id: 'b', type: 'bench', vessel: 'cupA', liquid: 'sand', fail }
    expect(run(any, { cupA: vessel({ sand: 5 }) })).toBe('pass')
    expect(run(any, { cupA: vessel({}) })).toBe('fail')
    const none: Check = { id: 'b', type: 'bench', vessel: 'cupB', liquid: 'sand', max: 0, fail }
    expect(run(none, { cupB: vessel({ water: 100 }) })).toBe('pass')
    expect(run(none, { cupB: vessel({ sand: 2 }) })).toBe('fail')
  })

  it('bench: does not apply when there is no Virtual bench', () => {
    const c: Check = { id: 'b', type: 'bench', vessel: 'cupB', liquid: 'water', fail }
    expect(evaluateCheck(c, ctx())).toBe('pass')
  })
})

describe('evaluateStep', () => {
  const step: Step = {
    id: 's',
    title: fail,
    instruction: fail,
    checks: [
      { id: 'count', type: 'count', material: 'cup', min: 2, fail },
      { id: 'bleach', type: 'absent', detectClass: 'bleach_bottle', severity: 'unsafe', fail },
    ],
  }

  it('unsafe wins even if other checks fail', () => {
    const r = evaluateStep(step, ctx({ detectedClasses: new Set(['bleach_bottle']) }))
    expect(r.status).toBe('unsafe')
    expect(r.firstIssue?.id).toBe('bleach')
  })

  it('reports the first failing check', () => {
    expect(evaluateStep(step, ctx()).firstIssue?.id).toBe('count')
  })

  it('is correct when all checks pass', () => {
    expect(
      evaluateStep(
        step,
        ctx({
          materials: { cup: { count: 3, source: 'detected' } },
          detector: { ready: true, fresh: true, labels: new Set(['bleach_bottle']) },
        }),
      ).status,
    ).toBe('correct')
  })
})

describe('resolveMaterials', () => {
  const lesson = getLesson('baking-soda-balloon')!

  it('uses detections, substitutes and virtual fills', () => {
    const inventory = buildInventory(new Map([['bottle', 1]]), materialsFile.materials, {
      added: ['plastic_bag'],
      removed: [],
    })
    const states = resolveMaterials(lesson, inventory, materialById, new Set(['soda']))
    expect(states.bottle).toEqual({ count: 1, source: 'detected' })
    expect(states.balloon).toEqual({ count: 1, source: 'manual' }) // plastic_bag is listed in materialIds
    expect(states.soda).toEqual({ count: 1, source: 'virtual' })
    expect(states.vinegar).toEqual({ count: 0, source: 'none' })
  })

  it('falls back to an owned ontology substitute', () => {
    const inventory = buildInventory(new Map(), materialsFile.materials, {
      added: ['citrus'],
      removed: [],
    })
    expect(resolveMaterials(lesson, inventory, materialById, new Set()).vinegar.source).toBe(
      'substitute',
    )
  })

  it('B-05: picks the best substitute and never lets one item fill two roles', () => {
    const fake = {
      ...lesson,
      materials: [
        { id: 'a', materialIds: ['x'], quantity: 1, required: true },
        { id: 'b', materialIds: ['y'], quantity: 1, required: true },
      ],
    } as unknown as typeof lesson
    const onto = new Map([
      [
        'x',
        {
          id: 'x',
          substitutes: [
            { id: 'low', quality: 0.5 },
            { id: 'high', quality: 0.9 },
          ],
        },
      ],
      ['y', { id: 'y', substitutes: [{ id: 'high', quality: 0.9 }] }],
    ]) as unknown as typeof materialById
    const inv = new Map([
      ['low', { materialId: 'low', count: 1, source: 'manual' as const }],
      ['high', { materialId: 'high', count: 1, source: 'manual' as const }],
    ])
    const s = resolveMaterials(fake, inv, onto, new Set())
    expect(s.a).toEqual({ count: 1, source: 'substitute' })
    // "high" went to role a (best first), so role b has nothing left.
    expect(s.b).toEqual({ count: 0, source: 'none' })
  })
})
