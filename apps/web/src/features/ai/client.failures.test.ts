// Every way the ai-teacher call can fail becomes a reason the student can read (B-222).
// The bug: the function was not deployed, its preflight got a 404, the browser called
// it a CORS error, and the panel showed "could not answer" + Retry every time.
import { askTutor, refusal, TutorUnavailableError, type TutorFailure } from './client'
import { canRetry, failureNoteKey } from './AiTeacherPanel'
import type { TutorPayload } from './context'

vi.mock('@/lib/supabase', () => ({
  functionsUrl: () => 'https://example.test/functions/v1/ai-teacher',
  getAccessToken: async () => 'token',
}))

const payload = {} as TutorPayload
const sse = (...chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        for (const ch of chunks) c.enqueue(new TextEncoder().encode(ch))
        c.close()
      },
    }),
    { status: 200 },
  )
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

async function reasonOf(p: Promise<unknown>): Promise<TutorFailure> {
  try {
    await p
  } catch (e) {
    if (e instanceof TutorUnavailableError) return e.reason
    throw e
  }
  throw new Error('did not fail')
}

afterEach(() => vi.unstubAllGlobals())

describe('refusal (status and body to a reason)', () => {
  it.each([
    [404, { code: 'NOT_FOUND', message: 'Requested function was not found' }, 'setup'],
    [503, { error: 'setup_salt' }, 'setup'],
    [503, { error: 'setup_db' }, 'setup'],
    [500, { error: 'setup_key' }, 'setup'],
    [429, { error: 'solo_limit' }, 'solo_limit'],
    [429, { error: 'rate_limited' }, 'rate_limited'],
    [401, { error: 'unauthorized' }, 'unauthorized'],
    [403, { error: 'ai_off' }, 'ai_off'],
    [500, { error: 'internal error' }, 'http'],
  ] as const)('%i %j → %s', async (status, body, reason) => {
    expect((await refusal(json(status, body)))?.reason).toBe(reason)
  })

  it('an OK response is not a refusal', async () => {
    expect(await refusal(json(200, {}))).toBeNull()
  })
})

describe('askTutor', () => {
  it('a request the browser blocks (undeployed function, CORS) is "unreachable", not a generic error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await reasonOf(askTutor(payload, () => undefined))).toBe('unreachable')
  })

  it('offline before sending', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false)
    expect(await reasonOf(askTutor(payload, () => undefined))).toBe('offline')
  })

  it('reads a stream split across reads, in order', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          sse('data: {"text":"Hel', 'lo"}\n\ndata: {"text":" there"}\n', '\ndata: [DONE]\n\n'),
        ),
    )
    const seen: string[] = []
    expect(await askTutor(payload, (t) => seen.push(t))).toBe('Hello there')
    expect(seen).toEqual(['Hello', ' there'])
  })

  it('an error inside the stream is a provider failure; no text is empty', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sse('data: {"error":"provider_error"}\n\n')))
    expect(await reasonOf(askTutor(payload, () => undefined))).toBe('provider')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sse('data: [DONE]\n\n')))
    expect(await reasonOf(askTutor(payload, () => undefined))).toBe('empty')
  })
})

describe('the panel: why, and Retry only when it can help', () => {
  it('a setup problem, a limit or AI turned off has no Retry', () => {
    for (const r of ['setup', 'solo_limit', 'unauthorized', 'not_configured', 'ai_off'] as const) {
      expect(canRetry(r)).toBe(false)
    }
    for (const r of [
      'timeout',
      'provider',
      'empty',
      'unreachable',
      'offline',
      'rate_limited',
    ] as const) {
      expect(canRetry(r)).toBe(true)
    }
  })

  it('each reason has its own note', () => {
    const keys = new Set(
      (
        [
          'setup',
          'unreachable',
          'ai_off',
          'timeout',
          'offline',
          'rate_limited',
          'solo_limit',
        ] as const
      ).map(failureNoteKey),
    )
    expect(keys.size).toBe(7)
  })
})
