// P7-04: the recognition client sends only the lesson, language and image, maps provider
// errors, and validates the server's answer again before using it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecognitionError, recognizeSetup } from './recognize'
import { filterWithFunnel } from './setupFixtures'

vi.mock('@/lib/supabase', () => ({
  functionsUrl: (name: string) => `https://example.test/functions/v1/${name}`,
  getAccessToken: async () => 'token-123',
}))

const args = { lessonId: 'separating-mixtures', language: 'en' as const, imageBase64: 'abcd' }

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

  it('sends only the lesson, language and image, and returns a validated setup', async () => {
    const fetch = reply(200, { setup: filterWithFunnel() })
    vi.stubGlobal('fetch', fetch)
    const setup = await recognizeSetup(args)
    expect(setup.apparatus).toHaveLength(4)
    const body = JSON.parse(fetch.mock.calls[0][1].body as string)
    expect(Object.keys(body).sort()).toEqual(['image', 'kind', 'language', 'lessonId'])
    expect(body).toEqual({
      kind: 'paper_setup',
      lessonId: 'separating-mixtures',
      language: 'en',
      image: { mimeType: 'image/jpeg', base64: 'abcd' },
    })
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
      'not_enabled',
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
