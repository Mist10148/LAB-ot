/**
 * AI Lab Guide client: streams a reply from the `ai-teacher` Supabase Edge Function.
 * The function speaks a tiny SSE protocol: `data: {"text":"..."}` chunks, then `data: [DONE]`.
 */
import { functionsUrl, getAccessToken } from '@/lib/supabase'
import type {
  SecondOpinion,
  SecondOpinionPayload,
} from '../../../../../supabase/functions/ai-teacher/second-opinion.ts'
import type { Pick, PickPayload } from '../../../../../supabase/functions/ai-teacher/pick.ts'
import type { LabbookPayload } from '../../../../../supabase/functions/ai-teacher/labbook.ts'
import type { TutorPayload } from './context'

export type { Pick, SecondOpinion }

/**
 * Ask the AI which of the Finder's own suggestions to try first (EXPERIMENT-FINDER §6).
 * Only ids that were sent come back; the rule-based Finder stays the source of truth.
 */
export async function askPicks(
  payload: Omit<PickPayload, 'kind'>,
  signal?: AbortSignal,
): Promise<Pick[]> {
  const res = await callAiTeacher({ kind: 'pick', ...payload }, signal)
  const body = (await res.json()) as { picks?: unknown }
  const sent = new Set(payload.candidates.map((c) => c.id))
  return Array.isArray(body.picks)
    ? (body.picks as Pick[]).filter((p) => typeof p?.id === 'string' && sent.has(p.id))
    : []
}

/**
 * POST to the `ai-teacher` function and turn every way it can fail into a reason the
 * student can read (B-222). Returns only an OK response.
 */
export async function callAiTeacher(body: unknown, signal?: AbortSignal): Promise<Response> {
  const url = functionsUrl('ai-teacher')
  if (!url) throw new TutorUnavailableError('not_configured')
  if (!navigator.onLine) throw new TutorUnavailableError('offline')
  const token = await getAccessToken()
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
      },
      body: JSON.stringify(body),
      signal,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    // The browser hides why a request failed: a dropped network, or a function that is
    // not deployed (its 404 preflight shows up as a CORS error). Both land here.
    throw new TutorUnavailableError(navigator.onLine ? 'unreachable' : 'offline', String(e))
  }
  const refused = await refusal(res)
  if (refused) throw refused
  return res
}

/**
 * Why the server refused, from its status and body. A solo device that used up its limit
 * gets `solo_limit` (the panel says so kindly and shows a prepared hint, no Retry).
 */
export async function refusal(res: Response): Promise<TutorUnavailableError | null> {
  if (res.ok) return null
  const body = (await res
    .clone()
    .json()
    .catch(() => null)) as { error?: string; code?: string } | null
  const code = body?.error ?? body?.code ?? ''
  const detail = `${res.status} ${code}`.trim()
  if (res.status === 429) {
    return new TutorUnavailableError(code === 'solo_limit' ? 'solo_limit' : 'rate_limited', detail)
  }
  if (code === 'ai_off') return new TutorUnavailableError('ai_off', detail)
  // 401/403: not signed in, or solo mode is off and the device has not joined a class.
  if (res.status === 401 || res.status === 403) {
    return new TutorUnavailableError('unauthorized', detail)
  }
  // 404 is the gateway's "Requested function was not found": the function is not deployed.
  // A setup_* code (or a 500/503 from a missing secret) is also a setup problem.
  if (res.status === 404 || code.startsWith('setup') || code === 'not_configured') {
    return new TutorUnavailableError('setup', detail)
  }
  return new TutorUnavailableError('http', detail)
}

export class TutorUnavailableError extends Error {
  constructor(reason: TutorFailure, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason)
    this.name = 'TutorUnavailableError'
    this.reason = reason
    this.detail = detail
  }
  reason: TutorFailure
  /** The status and server code, for the console; never shown as is. */
  detail?: string
}

export type TutorFailure =
  | 'not_configured'
  | 'offline'
  | 'http'
  | 'rate_limited'
  /** A solo device (no class) asked a lot today: stricter limits than a class (solo mode). */
  | 'solo_limit'
  | 'provider'
  | 'timeout'
  | 'unauthorized'
  | 'empty'
  /** The function is not deployed, or a secret or migration is missing on the server. */
  | 'setup'
  /** The request never reached the server (network, firewall or an undeployed function). */
  | 'unreachable'
  /** The teacher turned the AI off for this class. */
  | 'ai_off'

/** One SSE data payload: text to append, the end marker, or a server error. */
export function readChunk(data: string): { text?: string; done?: true; error?: string } {
  if (data === '[DONE]') return { done: true }
  try {
    const obj = JSON.parse(data) as { text?: unknown; error?: unknown }
    if (typeof obj.error === 'string') return { error: obj.error }
    if (typeof obj.text === 'string' && obj.text) return { text: obj.text }
  } catch {
    /* malformed chunk: ignore */
  }
  return {}
}

/** Parse SSE text into data payloads. Returns parsed chunks and the unconsumed remainder. */
export function parseSse(buffer: string): { events: string[]; rest: string } {
  const parts = buffer.split(/\r?\n\r?\n/)
  const rest = parts.pop() ?? ''
  const events: string[] = []
  for (const part of parts) {
    const data = part
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n')
    if (data) events.push(data)
  }
  return { events, rest }
}

export async function askTutor(
  payload: TutorPayload | LabbookPayload,
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const res = await callAiTeacher(payload, signal)
  if (!res.body) throw new TutorUnavailableError('http', 'no body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''
  const handle = (events: string[]): boolean => {
    for (const data of events) {
      const c = readChunk(data)
      if (c.done) return true
      if (c.error) throw new TutorUnavailableError('provider', c.error)
      if (c.text) {
        full += c.text
        onText(c.text)
      }
    }
    return false
  }
  for (;;) {
    const { value, done } = await reader.read()
    if (done) {
      // Flush the decoder and any last event that had no trailing blank line.
      buffer += decoder.decode()
      handle(parseSse(buffer + '\n\n').events)
      break
    }
    buffer += decoder.decode(value, { stream: true })
    const { events, rest } = parseSse(buffer)
    buffer = rest
    if (handle(events)) {
      void reader.cancel().catch(() => undefined)
      break
    }
  }
  // A blocked or token-starved model can finish with no text at all: use the
  // prepared hints instead of showing an empty bubble.
  if (!full.trim()) throw new TutorUnavailableError('empty')
  return full
}

/**
 * The Lab Book assistant (P8-308): a question about the group's own journal, answered from
 * the summary they were shown (buildLabBookContext). Streams like the tutor, and fails with
 * the same reasons.
 */
export function askLabBook(
  payload: Omit<LabbookPayload, 'kind'>,
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  return askTutor({ kind: 'labbook', ...payload }, onText, signal)
}

/**
 * Advisory second opinion on a low-confidence colour reading (P4-12, behind
 * flags.secondOpinion). The reply never changes a rule result.
 */
export async function askSecondOpinion(
  payload: Omit<SecondOpinionPayload, 'kind'>,
  signal?: AbortSignal,
): Promise<SecondOpinion> {
  // 401/403 count as "unauthorized" here too, as in the other two calls (B-129).
  const res = await callAiTeacher({ kind: 'second_opinion', ...payload }, signal)
  const body = (await res.json()) as Partial<SecondOpinion>
  const verdict = body.verdict === 'agree' || body.verdict === 'disagree' ? body.verdict : 'unsure'
  return {
    verdict,
    colour: typeof body.colour === 'string' ? body.colour : null,
    note: typeof body.note === 'string' ? body.note : '',
  }
}
