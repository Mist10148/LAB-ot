/**
 * AI Teacher client: streams a reply from the `ai-teacher` Supabase Edge Function.
 * The function speaks a tiny SSE protocol: `data: {"text":"..."}` chunks, then `data: [DONE]`.
 */
import { functionsUrl, getAccessToken } from '@/lib/supabase'
import type { TutorPayload } from './context'

export class TutorUnavailableError extends Error {
  constructor(reason: 'not_configured' | 'offline' | 'http' | 'rate_limited', detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason)
    this.name = 'TutorUnavailableError'
    this.reason = reason
  }
  reason: 'not_configured' | 'offline' | 'http' | 'rate_limited'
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
  if (!res.ok || !res.body) throw new TutorUnavailableError('http', String(res.status))

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const { events, rest } = parseSse(buffer)
    buffer = rest
    for (const data of events) {
      if (data === '[DONE]') return full
      try {
        const { text } = JSON.parse(data) as { text?: string }
        if (text) {
          full += text
          onText(text)
        }
      } catch {
        /* ignore malformed chunk */
      }
    }
  }
  return full
}
