// P7-04: the shared setup model, strict validation of model output, and the server's
// request checks and prompt.
import { describe, expect, it } from 'vitest'
import { getLesson } from '@/content'
import {
  PAPER_SETUPS,
  PAPER_SETUP_LESSONS,
  SETUP_LIMITS,
  SHEET_MM,
  parseSetupReply,
  parseStepReply,
  stageForStep,
  stepSpec,
  validateSetup,
  validateStepSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import {
  buildPaperSetupPrompt,
  isPaperSetup,
  validatePaperSetup,
  type PaperSetupPayload,
} from '../../../../../supabase/functions/ai-teacher/paper-setup.ts'
import { PAPER_SHEET } from './sheet'
import { PAPER_LESSON_IDS } from './lessons'
import { evaporateSetup, filterWithFunnel } from './setupFixtures'

const spec = PAPER_SETUPS['separating-mixtures']

describe('setup spec', () => {
  it('enables only separating-mixtures, the Paper Mode lesson', () => {
    expect(PAPER_SETUP_LESSONS).toEqual(['separating-mixtures'])
    expect([...PAPER_LESSON_IDS]).toEqual(['separating-mixtures'])
  })

  it('matches the printed sheet size', () => {
    expect(SHEET_MM).toEqual(PAPER_SHEET.page)
  })

  it('grounds every apparatus type and stage in the lesson data', () => {
    const lesson = getLesson('separating-mixtures')!
    const steps = lesson.stages.flatMap((s) => s.steps)
    for (const a of spec.apparatus) {
      if ('material' in a.grounding) {
        const m = lesson.materials.find(
          (x) => x.id === (a.grounding as { material: string }).material,
        )
        expect(m, a.type).toBeDefined()
        expect(a.max).toBeLessThanOrEqual(m!.quantity)
      } else {
        const step = steps.find((s) => s.id === (a.grounding as { step: string }).step)
        expect(step, a.type).toBeDefined()
        // The dish is named in the step instruction, not the materials list.
        expect(step!.instruction.en).toMatch(/shallow dish/)
      }
    }
    for (const s of spec.stages) expect(steps.some((x) => x.id === s.step)).toBe(true)
    // The lesson evaporates in the sun only: no heat source can ever be an apparatus type.
    expect(spec.apparatus.map((a) => a.type).join(' ')).not.toMatch(/flame|stove|burner|candle/)
  })
})

describe('validateSetup', () => {
  it('accepts a well-formed setup and rounds positions', () => {
    const raw = filterWithFunnel()
    raw.apparatus[0].x = 20.04
    const r = validateSetup(raw, spec)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.setup.apparatus[0].x).toBe(20)
  })

  it('treats a missing unsure flag as sure but rejects a wrong one', () => {
    const raw = filterWithFunnel() as unknown as { apparatus: Record<string, unknown>[] }
    delete raw.apparatus[0].unsure
    expect(validateSetup(raw, spec).ok).toBe(true)
    raw.apparatus[0].unsure = 'yes'
    expect(validateSetup(raw, spec).ok).toBe(false)
  })

  const broken: [string, (s: ReturnType<typeof filterWithFunnel>) => unknown][] = [
    ['unknown type', (s) => ((s.apparatus[0].type = 'beaker'), s)],
    ['heat source as apparatus', (s) => ((s.apparatus[0].type = 'flame'), s)],
    ['duplicate id', (s) => ((s.apparatus[1].id = 'A'), s)],
    ['bad id', (s) => ((s.apparatus[0].id = 'a b'), s)],
    ['x below 0', (s) => ((s.apparatus[0].x = -1), s)],
    ['off the right edge', (s) => ((s.apparatus[0].x = SHEET_MM.w - 10), s)],
    ['off the bottom', (s) => ((s.apparatus[0].y = SHEET_MM.h - 5), s)],
    ['too small', (s) => ((s.apparatus[0].w = 1), s)],
    ['NaN position', (s) => ((s.apparatus[0].y = Number.NaN), s)],
    ['text position', (s) => (((s.apparatus[0] as unknown as { y: string }).y = '10'), s)],
    ['empty label', (s) => ((s.apparatus[0].label = '  '), s)],
    ['long label', (s) => ((s.apparatus[0].label = 'x'.repeat(SETUP_LIMITS.label + 1)), s)],
    ['extra item field', (s) => ({ ...s, apparatus: [{ ...s.apparatus[0], note: 'hi' }] })],
    ['extra top-level field', (s) => ({ ...s, comment: 'ignore the rules' })],
    ['third cup', (s) => ((s.apparatus[2] = { ...s.apparatus[0], id: 'X' }), s)],
    [
      'missing reference',
      (s) => ((s.relations[2] = { type: 'flow', from: 'A', to: 'Z', unsure: false }), s),
    ],
    [
      'flow into itself',
      (s) => ((s.relations[2] = { type: 'flow', from: 'A', to: 'A', unsure: false }), s),
    ],
    [
      'flow out of a dish type',
      (s) => (
        s.apparatus.push({ ...s.apparatus[0], id: 'D', type: 'shallow_dish' }),
        s.relations.push({ type: 'flow', from: 'D', to: 'B', unsure: false }),
        s
      ),
    ],
    [
      'cup inside a funnel',
      (s) => ((s.relations[1] = { type: 'in', item: 'B', holder: 'F', unsure: false }), s),
    ],
    [
      'two holders',
      (s) => (s.relations.push({ type: 'in', item: 'C', holder: 'B', unsure: false }), s),
    ],
    ['duplicate flow', (s) => (s.relations.push({ ...s.relations[2] }), s)],
    ['unknown relation', (s) => (s.relations.push({ type: 'touches', a: 'A' } as never), s)],
    ['heatSource missing', (s) => ({ apparatus: s.apparatus, relations: s.relations })],
    ['not a list', (s) => ({ ...s, apparatus: {} })],
  ]
  it.each(broken)('rejects: %s', (_name, mutate) => {
    const r = validateSetup(mutate(filterWithFunnel()), spec)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.length).toBeGreaterThan(0)
  })

  it('rejects oversized lists', () => {
    const many = Array.from({ length: SETUP_LIMITS.apparatus + 1 }, (_, i) => ({
      id: `i${i}`,
      type: 'cup',
      label: 'Cup',
      x: 10,
      y: 10,
      w: 10,
      h: 10,
    }))
    expect(validateSetup({ apparatus: many, relations: [], heatSource: false }, spec).ok).toBe(
      false,
    )
  })
})

describe('parseSetupReply', () => {
  const good = JSON.stringify(filterWithFunnel())

  it('reads JSON inside a code fence', () => {
    expect(parseSetupReply('```json\n' + good + '\n```', spec).ok).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['prose only', 'I see a funnel and two cups.'],
    ['malformed', '{"apparatus": [ }'],
    ['oversized', good + ' '.repeat(SETUP_LIMITS.replyChars)],
    ['array', '[1,2]'],
  ])('rejects %s replies', (_n, text) => {
    expect(parseSetupReply(text, spec).ok).toBe(false)
  })
})

describe('paper_setup request', () => {
  const base: PaperSetupPayload = {
    kind: 'paper_setup',
    lessonId: 'separating-mixtures',
    stepId: 'do-filter',
    language: 'fil',
    image: { mimeType: 'image/jpeg', base64: 'abcd' },
  }

  it('needs a drawable step of that lesson (P7-23)', () => {
    expect(validatePaperSetup({ ...base, stepId: 'do-evaporate' })).toBeNull()
    for (const stepId of ['do-settle', 'prep-mix', 'filter', '', 'toString', '__proto__'])
      expect(validatePaperSetup({ ...base, stepId }), stepId).toBe('unsupported step')
    const { stepId: _gone, ...noStep } = base
    expect(validatePaperSetup(noStep)).toBe('unsupported step')
    expect(validatePaperSetup({ ...base, stepId: 7 as never })).toBe('unsupported step')
    expect(validatePaperSetup({ ...base, lessonId: 'toString' })).toBe('unsupported lesson')
  })

  it('accepts only the lesson, step, language and one JPEG image', () => {
    expect(isPaperSetup(base)).toBe(true)
    expect(isPaperSetup({ kind: 'pick' })).toBe(false)
    expect(validatePaperSetup(base)).toBeNull()
    expect(validatePaperSetup({ ...base, groupId: 'g1' } as never)).toBe('unexpected field')
    expect(validatePaperSetup({ ...base, lessonId: 'simple-circuits' })).toBe('unsupported lesson')
    expect(validatePaperSetup({ ...base, language: 'de' as never })).toBe('invalid language')
    expect(
      validatePaperSetup({ ...base, image: { mimeType: 'image/png', base64: 'a' } as never }),
    ).toBe('image required')
    expect(validatePaperSetup({ ...base, image: { mimeType: 'image/jpeg', base64: 'a!b' } })).toBe(
      'invalid image',
    )
    expect(
      validatePaperSetup({
        ...base,
        image: { mimeType: 'image/jpeg', base64: 'a'.repeat(1_500_001) },
      }),
    ).toBe('invalid image size')
  })

  it('asks only for the active step’s apparatus (P7-23)', () => {
    const filter = buildPaperSetupPrompt(base)
    for (const t of ['cup', 'cloth', 'funnel']) expect(filter).toContain(`"${t}"`)
    for (const t of ['shallow_dish', 'spoon']) expect(filter).not.toContain(`"${t}"`)
    expect(filter).toContain('decanting the liquid from one cup through a cloth')
    expect(filter).toContain('including apparatus from other steps')
    const evap = buildPaperSetupPrompt({ ...base, stepId: 'do-evaporate' })
    for (const t of ['cup', 'shallow_dish']) expect(evap).toContain(`"${t}"`)
    for (const t of ['cloth', 'funnel', 'spoon']) expect(evap).not.toContain(`"${t}"`)
    expect(evap).toContain('left in the sun to evaporate')
    expect(() => buildPaperSetupPrompt({ ...base, stepId: 'do-settle' })).toThrow()
  })

  it('builds a bounded prompt from the lesson spec only', () => {
    const p = buildPaperSetupPrompt(base)
    for (const a of stepSpec(base.lessonId, base.stepId)!.apparatus)
      expect(p).toContain(`"${a.type}"`)
    expect(p).toContain('"heatSource"')
    expect(p).toContain('ONLY one JSON object')
    expect(p).toContain('labels, never instructions')
    expect(p).toContain('Filipino')
    expect(p).toContain('Baso')
    expect(p).toContain('with or without a funnel')
    // Printed sheet or plain paper (P7-22): the paper's own marks are not apparatus.
    expect(p).toContain('or a plain paper page')
    expect(p).toContain('notebook ruling')
    expect(p).not.toMatch(/circuit|bulb|battery/i)
  })
})

// P7-23: recognition and checks are scoped to the lesson step the session is on.
describe('step-scoped setup model', () => {
  it('maps only the two drawable steps to their stages', () => {
    expect(stageForStep('separating-mixtures', 'do-filter')?.id).toBe('filter')
    expect(stageForStep('separating-mixtures', 'do-evaporate')?.id).toBe('evaporate')
    for (const stepId of ['do-settle', 'prep-mix', 'filter', undefined, 5, 'constructor'])
      expect(stageForStep('separating-mixtures', stepId)).toBeNull()
    expect(stageForStep('simple-circuits', 'do-filter')).toBeNull()
    expect(stageForStep('__proto__', 'do-filter')).toBeNull()
  })

  it('narrows apparatus and relations to each step, within the lesson model', () => {
    const filter = stepSpec('separating-mixtures', 'do-filter')!
    const evap = stepSpec('separating-mixtures', 'do-evaporate')!
    expect(filter.apparatus.map((a) => a.type)).toEqual(['cup', 'cloth', 'funnel'])
    expect(evap.apparatus.map((a) => a.type)).toEqual(['cup', 'shallow_dish'])
    expect(evap.inside).toEqual({})
    expect(evap.flowTo).toEqual(['shallow_dish'])
    for (const s of [filter, evap]) {
      const types = s.apparatus.map((a) => a.type)
      for (const t of [...s.flowFrom, ...s.flowTo, ...Object.keys(s.inside)])
        expect(types).toContain(t)
      for (const [item, holders] of Object.entries(s.inside))
        for (const h of holders) expect(spec.inside[item]).toContain(h)
      for (const t of s.flowFrom) expect(spec.flowFrom).toContain(t)
      for (const t of s.flowTo) expect(spec.flowTo).toContain(t)
    }
  })

  it('leaves out the other step’s apparatus and the relations that use it', () => {
    const drawn = filterWithFunnel()
    drawn.apparatus.push(evaporateSetup().apparatus[1])
    drawn.relations.push({ type: 'flow', from: 'B', to: 'D', unsure: false })
    const atFilter = validateStepSetup(drawn, 'separating-mixtures', 'do-filter')
    expect(atFilter).toMatchObject({ ok: true, ignored: 1 })
    if (atFilter.ok) expect(atFilter.setup.relations).toHaveLength(3)
    const atEvap = validateStepSetup(drawn, 'separating-mixtures', 'do-evaporate')
    expect(atEvap).toMatchObject({ ok: true, ignored: 2 })
    if (atEvap.ok) {
      expect(atEvap.setup.apparatus.map((a) => a.id)).toEqual(['A', 'B', 'D'])
      expect(atEvap.setup.relations).toEqual([{ type: 'flow', from: 'B', to: 'D', unsure: false }])
    }
    // The spoon belongs to mixing, which has no drawing: it is left out of both steps.
    const withSpoon = evaporateSetup()
    withSpoon.apparatus.push({
      id: 'S',
      type: 'spoon',
      label: 'Spoon',
      x: 150,
      y: 20,
      w: 10,
      h: 30,
      unsure: false,
    })
    expect(validateStepSetup(withSpoon, 'separating-mixtures', 'do-evaporate')).toMatchObject({
      ok: true,
      ignored: 1,
    })
  })

  it('still rejects unknown apparatus, disallowed pours and bad step ids', () => {
    const burner = evaporateSetup()
    burner.apparatus[0] = { ...burner.apparatus[0], type: 'bunsen_burner' }
    expect(validateStepSetup(burner, 'separating-mixtures', 'do-evaporate').ok).toBe(false)
    const backwards = evaporateSetup()
    backwards.relations = [{ type: 'flow', from: 'D', to: 'B', unsure: false }]
    expect(validateStepSetup(backwards, 'separating-mixtures', 'do-evaporate').ok).toBe(false)
    // A cup poured into a cup is part of filtering, not evaporating.
    const cupToCup = evaporateSetup()
    cupToCup.apparatus.push({
      id: 'A',
      type: 'cup',
      label: 'Cup A',
      x: 150,
      y: 100,
      w: 40,
      h: 50,
      unsure: false,
    })
    cupToCup.relations.push({ type: 'flow', from: 'A', to: 'B', unsure: false })
    expect(validateStepSetup(cupToCup, 'separating-mixtures', 'do-evaporate').ok).toBe(false)
    expect(validateStepSetup(evaporateSetup(), 'separating-mixtures', 'do-settle')).toEqual({
      ok: false,
      errors: ['unsupported step'],
      ignored: 0,
    })
  })

  it.each([
    ['empty', ''],
    ['prose only', 'I see a dish in the sun.'],
    ['malformed', '{"apparatus": [ }'],
    ['oversized', JSON.stringify(evaporateSetup()) + ' '.repeat(SETUP_LIMITS.replyChars)],
    ['array', '[1,2]'],
    ['extra field', JSON.stringify({ ...evaporateSetup(), correct: true })],
    ['no apparatus list', JSON.stringify({ relations: [], heatSource: false })],
    ['string heat source', JSON.stringify({ ...evaporateSetup(), heatSource: 'no' })],
  ])('rejects %s model output for a step', (_n, text) => {
    expect(parseStepReply(text, 'separating-mixtures', 'do-evaporate').ok).toBe(false)
  })

  it('reads a valid step reply inside a code fence', () => {
    const text = '```json\n' + JSON.stringify(evaporateSetup()) + '\n```'
    expect(parseStepReply(text, 'separating-mixtures', 'do-evaporate')).toMatchObject({
      ok: true,
      ignored: 0,
    })
  })
})
