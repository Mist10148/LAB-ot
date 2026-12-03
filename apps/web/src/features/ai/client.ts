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
  const url = functionsUrl('ai-teacher')
  if (!url) throw new TutorUnavailableError('not_configured')
  if (!navigator.onLine) throw new TutorUnavailableError('offline')
  const token = await getAccessToken()
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
    },
    body: JSON.stringify({ kind: 'pick', ...payload }),
    signal,
  })
  if (res.status === 429) throw new TutorUnavailableError('rate_limited')
  if (res.status === 401 || res.status === 403) throw new TutorUnavailableError('unauthorized')
  if (!res.ok) throw new TutorUnavailableError('http', String(res.status))
  const body = (await res.json()) as { picks?: unknown }
  const sent = new Set(payload.candidates.map((c) => c.id))
  return Array.isArray(body.picks)
    ? (body.picks as Pick[]).filter((p) => typeof p?.id === 'string' && sent.has(p.id))
    : []
}

export class TutorUnavailableError extends Error {
  constructor(reason: TutorFailure, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason)
    this.name = 'TutorUnavailableError'
    this.reason = reason
  }
  reason: TutorFailure
}

export type TutorFailure =
  | 'not_configured'
  | 'offline'
  | 'http'
  | 'rate_limited'
  | 'provider'
  | 'timeout'
  | 'unauthorized'
  | 'empty'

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
  payload: TutorPayload,
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const url = functionsUrl('ai-teacher')
  if (!url) throw new TutorUnavailableError('not_configured')
  if (!navigator.onLine) throw new TutorUnavailableError('offline')
  const token = await getAccessToken()
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
    },
    body: JSON.stringify(payload),
    signal,
  })
  if (res.status === 429) throw new TutorUnavailableError('rate_limited')
  // 401/403: not signed in, or the group has not joined a class yet.
  if (res.status === 401 || res.status === 403) throw new TutorUnavailableError('unauthorized')
  if (!res.ok || !res.body) throw new TutorUnavailableError('http', String(res.status))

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
 * Advisory second opinion on a low-confidence colour reading (P4-12, behind
 * flags.secondOpinion). The reply never changes a rule result.
 */
export async function askSecondOpinion(
  payload: Omit<SecondOpinionPayload, 'kind'>,
  signal?: AbortSignal,
): Promise<SecondOpinion> {
  const url = functionsUrl('ai-teacher')
  if (!url) throw new TutorUnavailableError('not_configured')
  if (!navigator.onLine) throw new TutorUnavailableError('offline')
  const token = await getAccessToken()
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
    },
    body: JSON.stringify({ kind: 'second_opinion', ...payload }),
    signal,
  })
  if (res.status === 429) throw new TutorUnavailableError('rate_limited')
  if (!res.ok) throw new TutorUnavailableError('http', String(res.status))
  const body = (await res.json()) as Partial<SecondOpinion>
  const verdict = body.verdict === 'agree' || body.verdict === 'disagree' ? body.verdict : 'unsure'
  return {
    verdict,
    colour: typeof body.colour === 'string' ? body.colour : null,
    note: typeof body.note === 'string' ? body.note : '',
  }
}
