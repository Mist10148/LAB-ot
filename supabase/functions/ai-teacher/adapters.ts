// Provider adapters for the AI Teacher. Adding a provider = adding one class here.
// Spec: docs/AI-TEACHER.md §3
import { readSse } from './sse.ts'
import type { LLMAdapter, TutorRequest } from './types.ts'

/** Google Gemini (default): streamGenerateContent with SSE. */
export class GeminiAdapter implements LLMAdapter {
  readonly provider = 'gemini' as const
  constructor(private apiKey: string) {}

  async *stream(req: TutorRequest): AsyncIterable<string> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`
    const contents = req.messages.map((m, i) => {
      const parts: Record<string, unknown>[] = [{ text: m.text }]
      if (req.image && i === req.messages.length - 1)
        parts.push({ inlineData: { mimeType: req.image.mimeType, data: req.image.base64 } })
      return { role: m.role === 'assistant' ? 'model' : 'user', parts }
    })
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents,
        generationConfig: { maxOutputTokens: req.maxOutputTokens, temperature: 0.4 },
      }),
    })
    if (!res.ok || !res.body) throw new Error(`gemini ${res.status}: ${await res.text()}`)
    for await (const data of readSse(res.body)) {
      try {
        const json = JSON.parse(data)
        const parts = json?.candidates?.[0]?.content?.parts ?? []
        for (const p of parts) if (typeof p.text === 'string' && p.text) yield p.text
      } catch {
        /* skip malformed chunk */
      }
    }
  }
}

/** Anthropic Claude (alternative): Messages API with stream=true. */
export class AnthropicAdapter implements LLMAdapter {
  readonly provider = 'anthropic' as const
  constructor(
    private apiKey: string,
    private version = '2026-10-21',
  ) {}

  async *stream(req: TutorRequest): AsyncIterable<string> {
    const messages = req.messages.map((m, i) => {
      const content: Record<string, unknown>[] = []
      if (req.image && i === req.messages.length - 1)
        content.push({ type: 'image', source: { type: 'base64', media_type: req.image.mimeType, data: req.image.base64 } })
      content.push({ type: 'text', text: m.text })
      return { role: m.role, content }
    })
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': this.version,
      },
      body: JSON.stringify({ model: req.model, max_tokens: req.maxOutputTokens, system: req.system, stream: true, messages }),
    })
    if (!res.ok || !res.body) throw new Error(`anthropic ${res.status}: ${await res.text()}`)
    for await (const data of readSse(res.body)) {
      try {
        const json = JSON.parse(data)
        if (json.type === 'content_block_delta' && json.delta?.type === 'text_delta') yield json.delta.text as string
        if (json.type === 'error') throw new Error(json.error?.message ?? 'anthropic stream error')
      } catch (e) {
        if (e instanceof Error && e.message.includes('stream error')) throw e
      }
    }
  }
}

export function getAdapter(env: (k: string) => string | undefined): LLMAdapter {
  const provider = (env('LLM_PROVIDER') ?? 'gemini').toLowerCase()
  if (provider === 'anthropic') {
    const key = env('ANTHROPIC_API_KEY')
    if (!key) throw new Error('ANTHROPIC_API_KEY is not set')
    return new AnthropicAdapter(key, env('ANTHROPIC_VERSION') ?? '2026-10-21')
  }
  const key = env('GEMINI_API_KEY')
  if (!key) throw new Error('GEMINI_API_KEY is not set')
  return new GeminiAdapter(key)
}
