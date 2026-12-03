// Provider adapters for the AI Lab Guide. Adding a provider = adding one class here.
// Spec: docs/AI-LAB-GUIDE.md §3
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
      signal: req.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents,
        generationConfig: {
          maxOutputTokens: req.maxOutputTokens,
          temperature: 0.4,
          ...(req.thinkingBudget === undefined
            ? {}
            : { thinkingConfig: { thinkingBudget: req.thinkingBudget } }),
        },
      }),
    })
    if (!res.ok || !res.body) throw new Error(`gemini ${res.status}: ${await res.text()}`)
    let produced = false
    for await (const data of readSse(res.body)) {
      let json
      try {
        json = JSON.parse(data)
      } catch {
        continue // skip malformed chunk
      }
      if (json?.error) throw new Error(`gemini stream error: ${json.error.message ?? 'unknown'}`)
      const block = json?.promptFeedback?.blockReason
      if (block) throw new Error(`gemini blocked the prompt: ${block}`)
      const cand = json?.candidates?.[0]
      for (const p of cand?.content?.parts ?? [])
        // Skip thought summaries if a model returns them; only the answer is shown.
        if (typeof p.text === 'string' && p.text && !p.thought) {
          produced = true
          yield p.text
        }
      const finish = cand?.finishReason as string | undefined
      // A safety stop or an exhausted budget with nothing said must reach the caller as an
      // error (the app then shows a prepared hint), not end as an empty reply.
      if (finish && finish !== 'STOP' && !produced)
        throw new Error(`gemini finished without text: ${finish}`)
    }
  }
}

/** Anthropic Claude (alternative): Messages API with stream=true. */
export class AnthropicAdapter implements LLMAdapter {
  readonly provider = 'anthropic' as const
  constructor(
    private apiKey: string,
    // The Messages API version header; 2023-06-01 is the stable, documented value.
    private version = '2023-06-01',
  ) {}

  async *stream(req: TutorRequest): AsyncIterable<string> {
    const messages = req.messages.map((m, i) => {
      const content: Record<string, unknown>[] = []
      if (req.image && i === req.messages.length - 1)
        content.push({
          type: 'image',
          source: { type: 'base64', media_type: req.image.mimeType, data: req.image.base64 },
        })
      content.push({ type: 'text', text: m.text })
      return { role: m.role, content }
    })
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: req.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': this.version,
      },
      body: JSON.stringify({
        model: req.model,
        max_tokens: req.maxOutputTokens,
        system: req.system,
        stream: true,
        messages,
      }),
    })
    if (!res.ok || !res.body) throw new Error(`anthropic ${res.status}: ${await res.text()}`)
    for await (const data of readSse(res.body)) {
      let json
      try {
        json = JSON.parse(data)
      } catch {
        continue // skip malformed chunk
      }
      // Errors (overloaded, invalid request…) must reach the caller, not end in silence.
      if (json.type === 'error')
        throw new Error(`anthropic stream error: ${json.error?.message ?? 'unknown'}`)
      if (json.type === 'content_block_delta' && json.delta?.type === 'text_delta')
        yield json.delta.text as string
    }
  }
}

export function getAdapter(env: (k: string) => string | undefined): LLMAdapter {
  const provider = (env('LLM_PROVIDER') ?? 'gemini').toLowerCase()
  if (provider === 'anthropic') {
    const key = env('ANTHROPIC_API_KEY')
    if (!key) throw new Error('ANTHROPIC_API_KEY is not set')
    return new AnthropicAdapter(key, env('ANTHROPIC_VERSION') ?? '2023-06-01')
  }
  const key = env('GEMINI_API_KEY')
  if (!key) throw new Error('GEMINI_API_KEY is not set')
  return new GeminiAdapter(key)
}
