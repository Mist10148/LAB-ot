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
  validateSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import {
  buildPaperSetupPrompt,
  isPaperSetup,
  validatePaperSetup,
  type PaperSetupPayload,
} from '../../../../../supabase/functions/ai-teacher/paper-setup.ts'
import { PAPER_SHEET } from './sheet'
import { PAPER_LESSON_IDS } from './lessons'
import { filterWithFunnel } from './setupFixtures'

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
    language: 'fil',
    image: { mimeType: 'image/jpeg', base64: 'abcd' },
  }

  it('accepts only the lesson, language and one JPEG image', () => {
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

  it('builds a bounded prompt from the lesson spec only', () => {
    const p = buildPaperSetupPrompt(base)
    for (const a of spec.apparatus) expect(p).toContain(`"${a.type}"`)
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
