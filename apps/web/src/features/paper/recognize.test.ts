// P7-04, P7-23: the recognition client sends only the lesson, the active step, the language
// and the image, maps provider errors, and validates the server's answer again for that step
// before using it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecognitionError, recognizeSetup } from './recognize'
import { evaporateSetup, filterWithFunnel } from './setupFixtures'

vi.mock('@/lib/supabase', () => ({
  functionsUrl: (name: string) => `https://example.test/functions/v1/${name}`,
  getAccessToken: async () => 'token-123',
}))

const args = {
  lessonId: 'separating-mixtures',
  stepId: 'do-filter',
  language: 'en' as const,
  imageBase64: 'abcd',
}

function reply(status: number, body: unknown) {
  return vi
    .fn()
    .mockResolvedValue(
      new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
    )
}

async function reason(p: Promise<unknown>) {
  try {
    await p
  } catch (e) {
    return e instanceof RecognitionError ? e.reason : 'other'
  }
  return 'resolved'
}

describe('recognizeSetup', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  })

  it('sends only the lesson, step, language and image, and returns a validated draft', async () => {
    const fetch = reply(200, { setup: filterWithFunnel(), ignored: 0 })
    vi.stubGlobal('fetch', fetch)
    const { setup, ignored } = await recognizeSetup(args)
    expect(setup.apparatus).toHaveLength(4)
    expect(ignored).toBe(0)
    const body = JSON.parse(fetch.mock.calls[0][1].body as string)
    expect(Object.keys(body).sort()).toEqual(['image', 'kind', 'language', 'lessonId', 'stepId'])
    expect(body).toEqual({
      kind: 'paper_setup',
      lessonId: 'separating-mixtures',
      stepId: 'do-filter',
      language: 'en',
      image: { mimeType: 'image/jpeg', base64: 'abcd' },
    })
  })

  it('refuses a step without a drawable setup before calling the server', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    for (const stepId of ['do-settle', 'prep-mix', '', 'do-filter ', 'DO-FILTER'])
      expect(await reason(recognizeSetup({ ...args, stepId }))).toBe('unsupported_step')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('maps the server refusing the step', async () => {
    vi.stubGlobal('fetch', reply(400, { error: 'unsupported step' }))
    expect(await reason(recognizeSetup(args))).toBe('unsupported_step')
  })

  it('leaves out apparatus of the other step and counts it', async () => {
    // A filtering drawing that also shows the evaporating dish and a pour into it.
    const s = filterWithFunnel()
    s.apparatus.push({
      id: 'D',
      type: 'shallow_dish',
      label: 'Dish',
      x: 20,
      y: 230,
      w: 50,
      h: 12,
      unsure: false,
    })
    s.relations.push({ type: 'flow', from: 'B', to: 'D', unsure: false })
    vi.stubGlobal('fetch', reply(200, { setup: s, ignored: 0 }))
    const out = await recognizeSetup(args)
    expect(out.ignored).toBe(1)
    expect(out.setup.apparatus.map((a) => a.type)).not.toContain('shallow_dish')
    expect(out.setup.relations).toHaveLength(3)
    // The evaporating step drops the cloth and funnel, and the relations that use them.
    vi.stubGlobal('fetch', reply(200, { setup: filterWithFunnel(), ignored: 0 }))
    const evap = await recognizeSetup({ ...args, stepId: 'do-evaporate' })
    expect(evap.setup.apparatus.map((a) => a.type)).toEqual(['cup', 'cup'])
    expect(evap.setup.relations).toEqual([])
    expect(evap.ignored).toBe(2)
  })

  it('adds the server’s count of left-out items only when it is sane', async () => {
    for (const [ignored, expected] of [
      [3, 3],
      [-1, 0],
      [1.5, 0],
      ['2', 0],
      [99, 0],
      [undefined, 0],
    ] as const) {
      vi.stubGlobal('fetch', reply(200, { setup: evaporateSetup(), ignored }))
      expect((await recognizeSetup({ ...args, stepId: 'do-evaporate' })).ignored).toBe(expected)
    }
  })

  it('rejects a pour the active step does not allow', async () => {
    // At the evaporating step liquid only goes from a cup into the dish.
    const s = evaporateSetup()
    s.relations = [{ type: 'flow', from: 'D', to: 'B', unsure: false }]
    vi.stubGlobal('fetch', reply(200, { setup: s }))
    expect(await reason(recognizeSetup({ ...args, stepId: 'do-evaporate' }))).toBe('invalid_output')
  })

  it('does not call the server when offline', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    expect(await reason(recognizeSetup(args))).toBe('offline')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses lessons without a setup spec', async () => {
    expect(await reason(recognizeSetup({ ...args, lessonId: 'simple-circuits' }))).toBe(
      'unsupported_step',
    )
  })

  it.each([
    [404, { error: 'not enabled' }, 'not_enabled'],
    [401, { error: 'unauthorized' }, 'unauthorized'],
    [403, { error: 'join a class first' }, 'unauthorized'],
    [429, { error: 'rate limited' }, 'rate_limited'],
    [502, { error: 'provider_error' }, 'provider'],
    [502, { error: 'invalid_output' }, 'invalid_output'],
    [500, 'Internal Server Error', 'provider'],
  ])('maps HTTP %i to %s', async (status, body, expected) => {
    vi.stubGlobal('fetch', reply(status, body))
    expect(await reason(recognizeSetup(args))).toBe(expected)
  })

  it('maps a network failure to provider', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await reason(recognizeSetup(args))).toBe('provider')
  })

  it('rejects a 200 reply that is malformed, oversized or fails validation', async () => {
    vi.stubGlobal('fetch', reply(200, 'not json'))
    expect(await reason(recognizeSetup(args))).toBe('invalid_output')
    vi.stubGlobal('fetch', reply(200, { setup: { ...filterWithFunnel(), heatSource: 'no' } }))
    expect(await reason(recognizeSetup(args))).toBe('invalid_output')
    const s = filterWithFunnel()
    s.apparatus[0].type = 'bunsen_burner'
    vi.stubGlobal('fetch', reply(200, { setup: s }))
    expect(await reason(recognizeSetup(args))).toBe('invalid_output')
    vi.stubGlobal('fetch', reply(200, 'x'.repeat(40_000)))
    expect(await reason(recognizeSetup(args))).toBe('invalid_output')
    vi.stubGlobal('fetch', reply(200, {}))
    expect(await reason(recognizeSetup(args))).toBe('invalid_output')
  })
})
