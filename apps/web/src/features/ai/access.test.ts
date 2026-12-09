// Solo mode access and limits for the AI Lab Guide (Edge Function, pure TS shared with
// supabase/functions): who may call, how often, and that solo callers are no less safe.
import {
  checkSoloQuota,
  classifyCaller,
  clientIp,
  hashIp,
  mayEscalate,
  SOLO_DEFAULTS,
  soloConfig,
} from '../../../../../supabase/functions/ai-teacher/access.ts'
import { imageTooLarge, jpegSize } from '../../../../../supabase/functions/ai-teacher/image.ts'
import { buildSystemPrompt, hintRung } from '../../../../../supabase/functions/ai-teacher/prompt.ts'

const env = (vars: Record<string, string>) => (k: string) => vars[k]
const SALT = 'a-salt-of-sixteen-chars'

describe('solo mode settings', () => {
  it('is on by default with strict limits and no global cap', () => {
    const cfg = soloConfig(env({}))
    expect(cfg).toMatchObject({ enabled: true, ...SOLO_DEFAULTS, globalPerDay: null, salt: null })
    expect(SOLO_DEFAULTS).toEqual({ perMin: 4, perDay: 40, perIpPerDay: 200 })
  })

  it('can be turned off for a school deployment', () => {
    for (const v of ['off', 'OFF', 'false', '0', 'no'])
      expect(soloConfig(env({ AI_SOLO_MODE: v })).enabled).toBe(false)
  })

  it('keeps the older AI_ALLOW_UNJOINED=true working (turns solo on)', () => {
    expect(soloConfig(env({ AI_SOLO_MODE: 'off', AI_ALLOW_UNJOINED: 'true' })).enabled).toBe(true)
  })

  it('reads the limits, ignoring nonsense values', () => {
    const cfg = soloConfig(
      env({
        AI_SOLO_PER_MIN: '2',
        AI_SOLO_PER_DAY: 'lots',
        AI_SOLO_PER_IP_PER_DAY: '-5',
        AI_SOLO_GLOBAL_PER_DAY: '1000',
        AI_IP_SALT: SALT,
      }),
    )
    expect(cfg).toMatchObject({ perMin: 2, perDay: 40, perIpPerDay: 200, globalPerDay: 1000 })
    expect(cfg.salt).toBe(SALT)
  })

  it('refuses a short salt (solo mode then fails closed)', () => {
    expect(soloConfig(env({ AI_IP_SALT: 'short' })).salt).toBeNull()
  })
})

describe('who may call', () => {
  const on = { enabled: true }
  const off = { enabled: false }
  it('teachers and class groups keep their own paths', () => {
    expect(classifyCaller({ isTeacher: true, isGroup: false }, off)).toBe('teacher')
    expect(classifyCaller({ isTeacher: false, isGroup: true }, off)).toBe('group')
  })
  it('a device with no class is a solo caller when solo mode is on, else must join', () => {
    expect(classifyCaller({ isTeacher: false, isGroup: false }, on)).toBe('solo')
    expect(classifyCaller({ isTeacher: false, isGroup: false }, off)).toBeNull()
  })
  it('solo callers never get the stronger escalation model', () => {
    expect(mayEscalate('solo')).toBe(false)
    expect(mayEscalate('group')).toBe(true)
    expect(mayEscalate('teacher')).toBe(true)
  })
})

describe('solo limits', () => {
  const cfg = { ...soloConfig(env({ AI_IP_SALT: SALT })), globalPerDay: 100 }
  const ok = { deviceMinute: 1, deviceDay: 1, networkDay: 1, serviceDay: 1 }

  it('allows calls up to each limit, including the call being made', () => {
    expect(checkSoloQuota(ok, cfg)).toEqual({ ok: true })
    expect(
      checkSoloQuota({ deviceMinute: 4, deviceDay: 40, networkDay: 200, serviceDay: 100 }, cfg),
    ).toEqual({ ok: true })
  })

  it('says which limit stopped the call', () => {
    expect(checkSoloQuota({ ...ok, deviceMinute: 5 }, cfg)).toEqual({ ok: false, scope: 'minute' })
    expect(checkSoloQuota({ ...ok, deviceDay: 41 }, cfg)).toEqual({ ok: false, scope: 'day' })
    expect(checkSoloQuota({ ...ok, networkDay: 201 }, cfg)).toEqual({ ok: false, scope: 'network' })
    expect(checkSoloQuota({ ...ok, serviceDay: 101 }, cfg)).toEqual({ ok: false, scope: 'service' })
  })

  it('fails closed when a count is missing (a database error)', () => {
    expect(checkSoloQuota({ ...ok, networkDay: undefined }, cfg).ok).toBe(false)
    expect(checkSoloQuota({ ...ok, deviceMinute: Number.NaN }, cfg).ok).toBe(false)
  })

  it('ignores the service count when there is no global cap', () => {
    const noCap = { ...cfg, globalPerDay: null }
    expect(checkSoloQuota({ ...ok, serviceDay: undefined }, noCap)).toEqual({ ok: true })
  })
})

describe('network address', () => {
  const h = (o: Record<string, string>) => new Headers(o)
  it("prefers the platform's own header", () => {
    expect(clientIp(h({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' }))).toBe(
      '203.0.113.7',
    )
    expect(clientIp(h({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2')
  })

  it('takes the LAST forwarded hop, not the one the client wrote (spoofing)', () => {
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 10.0.0.1, 203.0.113.9' }))).toBe('203.0.113.9')
  })

  it('rejects junk and returns null without a usable header', () => {
    expect(clientIp(h({ 'x-real-ip': "1.2.3.4'; drop table" }))).toBeNull()
    expect(clientIp(h({}))).toBeNull()
  })

  it('stores only a salted hash; unknown addresses share one bucket', async () => {
    const a = await hashIp('203.0.113.7', SALT)
    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(a).not.toContain('203')
    expect(await hashIp('203.0.113.7', SALT)).toBe(a)
    expect(await hashIp('203.0.113.7', `${SALT}x`)).not.toBe(a)
    expect(await hashIp(null, SALT)).toBe(await hashIp(null, SALT))
  })
})

describe('solo mode is no less safe (red team)', () => {
  const payload = {
    lesson: { title: 'x', topicSummary: 'x', keyConcepts: [], misconceptions: [], safety: [] },
    lessonId: 'red-cabbage-ph',
    lessonVersion: 1,
    mode: 'virtual',
    stepId: 'do-a',
    stepTitle: 'Cup A',
    language: 'en',
    hintLevel: 'balanced',
    question: 'Can I taste it?',
    detectedObjects: [],
    virtualObjects: [],
    failedRules: [],
    colorReadings: {},
    hintsUsedThisStep: 0,
    history: [],
  } as never

  it('uses the same system prompt for every caller (nothing in it depends on a class)', () => {
    const prompt = buildSystemPrompt(payload)
    expect(prompt).toContain('teacher or another adult')
    // The prompt takes no caller: a solo device gets exactly this text.
    expect(buildSystemPrompt.length).toBe(1)
  })

  it('keeps the hint ladder: no worked explanation on a first ask', () => {
    expect(hintRung(0, 'balanced')).toBe(0)
    expect(hintRung(0, 'strict')).toBe(0)
  })
})

describe('image size from the JPEG header (LLM_MAX_IMAGE_PX)', () => {
  /** A tiny JPEG: SOI, a JFIF APP0 segment, then a baseline SOF0 frame header. */
  function jpeg(width: number, height: number) {
    const bytes = [
      0xff,
      0xd8,
      0xff,
      0xe0,
      0x00,
      0x10,
      0x4a,
      0x46,
      0x49,
      0x46,
      0x00,
      0x01,
      0x01,
      0x00,
      0x00,
      0x01,
      0x00,
      0x01,
      0x00,
      0x00,
      0xff,
      0xc0,
      0x00,
      0x11,
      0x08,
      height >> 8,
      height & 255,
      width >> 8,
      width & 255,
      0x03,
      0x01,
      0x22,
      0x00,
      0x02,
      0x11,
      0x01,
      0x03,
      0x11,
      0x01,
      0xff,
      0xd9,
    ]
    return btoa(String.fromCharCode(...bytes))
  }

  it('reads width and height without decoding the image', () => {
    expect(jpegSize(jpeg(768, 576))).toEqual({ width: 768, height: 576 })
  })

  it('refuses images over the limit and anything that is not a JPEG', () => {
    expect(imageTooLarge(jpeg(768, 576), 1024)).toBe(false)
    expect(imageTooLarge(jpeg(4000, 3000), 1024)).toBe(true)
    expect(imageTooLarge(btoa('not a jpeg at all'), 1024)).toBe(true)
  })
})

describe('envNumber (B-222)', () => {
  it('uses the default for unset, blank or bad values, never 0 from an empty secret', async () => {
    const { envNumber } = await import('../../../../../supabase/functions/ai-teacher/access.ts')
    expect(envNumber(undefined, 6)).toBe(6)
    expect(envNumber('', 6)).toBe(6)
    expect(envNumber('  ', 400)).toBe(400)
    expect(envNumber('abc', 10)).toBe(10)
    expect(envNumber('0', 6)).toBe(0)
    expect(envNumber('12', 6)).toBe(12)
  })
})
