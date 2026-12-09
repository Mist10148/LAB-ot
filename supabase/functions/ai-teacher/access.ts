// Who may call the AI Lab Guide, and how often (solo mode, docs/AI-LAB-GUIDE.md §9).
//
// - teacher: a signed-in teacher (teachers row)
// - group:   a device that joined a class (groups row)
// - solo:    any other signed-in device (in practice an anonymous one) when solo mode is
//            on. Solo callers get stricter limits than class groups, a daily cap per
//            network address (one school IP can't burn the budget), and never the
//            stronger escalation model. Every other safety rule is the same.
//
// Pure (no Deno or Supabase APIs beyond Web Crypto): unit-tested from Vitest.

export type Caller = 'teacher' | 'group' | 'solo'

export interface SoloConfig {
  /** AI_SOLO_MODE=on|off (default on); AI_ALLOW_UNJOINED=true also turns it on. */
  enabled: boolean
  /** Calls per device per minute (AI_SOLO_PER_MIN, default 4). */
  perMin: number
  /** Calls per device per 24 h (AI_SOLO_PER_DAY, default 40). */
  perDay: number
  /** Solo calls per network address per 24 h (AI_SOLO_PER_IP_PER_DAY, default 200). */
  perIpPerDay: number
  /** Solo calls for the whole service per 24 h (AI_SOLO_GLOBAL_PER_DAY); null = no cap. */
  globalPerDay: number | null
  /** Salt for hashing network addresses (AI_IP_SALT). Without it solo mode fails closed. */
  salt: string | null
}

export const SOLO_DEFAULTS = { perMin: 4, perDay: 40, perIpPerDay: 200 } as const

type Env = (key: string) => string | undefined

/** A positive whole number from the environment, or the default. */
function count(env: Env, key: string, fallback: number): number {
  const raw = env(key)
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : fallback
}

export function soloConfig(env: Env): SoloConfig {
  const mode = (env('AI_SOLO_MODE') ?? 'on').trim().toLowerCase()
  const legacy = env('AI_ALLOW_UNJOINED') === 'true'
  const global = env('AI_SOLO_GLOBAL_PER_DAY')
  const salt = env('AI_IP_SALT')
  return {
    enabled: legacy || !['off', 'false', '0', 'no'].includes(mode),
    perMin: count(env, 'AI_SOLO_PER_MIN', SOLO_DEFAULTS.perMin),
    perDay: count(env, 'AI_SOLO_PER_DAY', SOLO_DEFAULTS.perDay),
    perIpPerDay: count(env, 'AI_SOLO_PER_IP_PER_DAY', SOLO_DEFAULTS.perIpPerDay),
    globalPerDay: global ? count(env, 'AI_SOLO_GLOBAL_PER_DAY', 0) || null : null,
    salt: salt && salt.length >= 16 ? salt : null,
  }
}

/** The caller's kind, or null when the device must join a class first. */
export function classifyCaller(
  who: { isTeacher: boolean; isGroup: boolean },
  cfg: Pick<SoloConfig, 'enabled'>,
): Caller | null {
  if (who.isTeacher) return 'teacher'
  if (who.isGroup) return 'group'
  return cfg.enabled ? 'solo' : null
}

const IP_CHARS = /^[0-9a-fA-F:.]{2,45}$/

/**
 * The client's network address. The platform's own header first (cf-connecting-ip,
 * x-real-ip), then the LAST x-forwarded-for hop, which the platform's proxy appended;
 * the first hops are whatever the client sent and can be forged. The same order as
 * `public.request_ip()` (migration 20261208000000). Null when nothing usable is there.
 */
export function clientIp(headers: Headers): string | null {
  const pick = (v: string | null) => {
    const ip = v?.trim()
    return ip && IP_CHARS.test(ip) ? ip : null
  }
  const direct = pick(headers.get('cf-connecting-ip')) ?? pick(headers.get('x-real-ip'))
  if (direct) return direct
  const hops = headers.get('x-forwarded-for')?.split(',') ?? []
  return pick(hops.at(-1) ?? null)
}

/**
 * A salted hash of the address: enough to count calls from one network, never the address
 * itself (PRIVACY-AND-SAFETY §3). An unknown address shares one bucket ("unknown"), so a
 * missing header can't escape the network cap.
 */
export async function hashIp(ip: string | null, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip ?? 'unknown'}`)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(digest.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Calls counted for a solo request, each INCLUDING the slot just reserved for it. */
export interface SoloCounts {
  deviceMinute: number
  deviceDay: number
  networkDay: number
  /** Only counted when there is a global cap. */
  serviceDay?: number
}

export type SoloScope = 'minute' | 'day' | 'network' | 'service'
export type SoloVerdict = { ok: true } | { ok: false; scope: SoloScope }

/** Whether a solo call may go ahead. A missing count fails closed. */
export function checkSoloQuota(c: Partial<SoloCounts>, cfg: SoloConfig): SoloVerdict {
  const over = (n: number | undefined, limit: number) => n === undefined || !(n <= limit)
  if (over(c.deviceMinute, cfg.perMin)) return { ok: false, scope: 'minute' }
  if (over(c.deviceDay, cfg.perDay)) return { ok: false, scope: 'day' }
  if (over(c.networkDay, cfg.perIpPerDay)) return { ok: false, scope: 'network' }
  if (cfg.globalPerDay !== null && over(c.serviceDay, cfg.globalPerDay))
    return { ok: false, scope: 'service' }
  return { ok: true }
}

/** Solo callers never get the stronger (dearer) model. */
export const mayEscalate = (caller: Caller) => caller !== 'solo'

/**
 * A numeric secret, or its default when it is unset, blank or not a number. A secret
 * set to an empty string used to become 0 (`Number('')`), which made a rate limit of 0
 * or a 0-token reply (B-222).
 */
export function envNumber(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  return Number.isFinite(n) ? n : fallback
}
