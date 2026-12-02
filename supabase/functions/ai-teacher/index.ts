// Sinag Lab AI Teacher Edge Function (Deno).
// - verifies the caller's Supabase JWT (anonymous group sessions allowed)
// - rate-limits per group (ai_usage table; no content stored)
// - builds the system prompt (hint ladder, language, safety) and streams the reply
// - provider/model come from env: LLM_PROVIDER, LLM_MODEL, LLM_MODEL_ESCALATION
// Deploy: supabase functions deploy ai-teacher
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { getAdapter } from './adapters.ts'
import { buildSystemPrompt, hintRung, validatePayload } from './prompt.ts'
import type { TutorPayload } from './types.ts'

const env = (k: string) => Deno.env.get(k) ?? undefined
const MAX_TOKENS = Number(env('LLM_MAX_OUTPUT_TOKENS') ?? 400)
const RATE_PER_MIN = Number(env('LLM_RATE_LIMIT_PER_GROUP_PER_MIN') ?? 6)

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' })

  // ---- auth
  const admin = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } }
  const user = userData.user
  if (!user) return json(401, { error: 'unauthorized' })

  // ---- payload
  let payload: TutorPayload
  try {
    payload = await req.json()
  } catch {
    return json(400, { error: 'invalid json' })
  }
  const invalid = validatePayload(payload)
  if (invalid) return json(400, { error: invalid })

  // ---- rate limit
  const since = new Date(Date.now() - 60_000).toISOString()
  const { count } = await admin
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', user.id)
    .gte('ts', since)
  if ((count ?? 0) >= RATE_PER_MIN) return json(429, { error: 'rate limited' })

  // ---- model selection (escalate to a stronger model for explanations)
  const rung = hintRung(payload.hintsUsedThisStep, payload.hintLevel)
  const model = (rung === 2 && env('LLM_MODEL_ESCALATION')) || env('LLM_MODEL')
  if (!model) return json(500, { error: 'LLM_MODEL is not set' })

  let adapter
  try {
    adapter = getAdapter(env)
  } catch (e) {
    return json(500, { error: (e as Error).message })
  }

  const messages = [...payload.history.slice(-6), { role: 'user' as const, text: payload.question }]
  const encoder = new TextEncoder()
  let chars = 0

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (data: string) => controller.enqueue(encoder.encode(`data: ${data}\n\n`))
      try {
        for await (const text of adapter.stream({
          system: buildSystemPrompt(payload),
          messages,
          image: payload.image,
          maxOutputTokens: MAX_TOKENS,
          model,
        })) {
          chars += text.length
          send(JSON.stringify({ text }))
        }
        send('[DONE]')
      } catch (e) {
        console.error('ai-teacher provider error', (e as Error).message)
        send(JSON.stringify({ error: 'provider_error' }))
        send('[DONE]')
      } finally {
        controller.close()
        // Usage counters only — never prompt, image or reply content.
        await admin.from('ai_usage').insert({
          group_id: user.id,
          provider: adapter.provider,
          model,
          tokens_out: Math.round(chars / 4),
        })
      }
    },
  })

  return new Response(stream, {
    headers: { ...corsHeaders, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  })
})
