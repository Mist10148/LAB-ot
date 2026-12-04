// Sinag Lab AI Lab Guide Edge Function (Deno).
// - verifies the caller's Supabase JWT and that it is a group in a class (or a teacher)
// - rate-limits per group (ai_usage table; no content stored), reserving the slot first
// - builds the system prompt (hint ladder, language, safety) and streams the reply
// - provider/model come from env: LLM_PROVIDER, LLM_MODEL, LLM_MODEL_ESCALATION
// - JSON request kinds besides tutoring: pick, second_opinion and paper_setup (Paper Mode, P7-04)
// Deploy: supabase functions deploy ai-teacher
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { getAdapter } from './adapters.ts'
import {
  buildSystemPrompt,
  clean,
  hintRung,
  LIMITS,
  normalizeHistory,
  validatePayload,
} from './prompt.ts'
import {
  buildSecondOpinionPrompt,
  isSecondOpinion,
  parseSecondOpinion,
  type SecondOpinionPayload,
  validateSecondOpinion,
} from './second-opinion.ts'
import { buildPickPrompt, isPick, parsePicks, type PickPayload, validatePick } from './pick.ts'
import {
  buildPaperSetupPrompt,
  isPaperSetup,
  PAPER_SETUP_MAX_TOKENS,
  type PaperSetupPayload,
  specFor,
  validatePaperSetup,
} from './paper-setup.ts'
import { parseSetupReply, SETUP_LIMITS } from '../_shared/paper-setups.ts'
import { normalizeLanguage, type LLMAdapter, type TutorPayload } from './types.ts'

const env = (k: string) => Deno.env.get(k) ?? undefined
const MAX_TOKENS = Number(env('LLM_MAX_OUTPUT_TOKENS') ?? 400)
// Gemini thinking budget (tokens). Default 0: short tutoring replies don't need it and
// thinking tokens would otherwise eat the output budget. Unset with LLM_THINKING_BUDGET=.
const THINKING_BUDGET =
  env('LLM_THINKING_BUDGET') === '' ? undefined : Number(env('LLM_THINKING_BUDGET') ?? 0)
const RATE_PER_MIN = Number(env('LLM_RATE_LIMIT_PER_GROUP_PER_MIN') ?? 6)
/** Explanations on the stronger model, per group per hour (cost guard). */
const ESCALATIONS_PER_HOUR = Number(env('LLM_ESCALATIONS_PER_GROUP_PER_HOUR') ?? 10)
// Demo deployments may allow signed-in devices that have not joined a class yet.
const ALLOW_UNJOINED = env('AI_ALLOW_UNJOINED') === 'true'
// Second opinion on low-confidence colour checks (P4-12): off unless enabled server-side too.
const SECOND_OPINION = env('AI_SECOND_OPINION') === 'true'
// Paper Mode setup recognition (P7-04): off unless enabled server-side too.
const PAPER_SETUP = env('AI_PAPER_SETUP') === 'true'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' })

  try {
    const admin = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!)

    // ---- auth: a signed-in group that joined a class, or a teacher
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } }
    const user = userData.user
    if (!user) return json(401, { error: 'unauthorized' })
    const [{ data: group }, { data: teacher }] = await Promise.all([
      admin.from('groups').select('id').eq('id', user.id).maybeSingle(),
      admin.from('teachers').select('id').eq('id', user.id).maybeSingle(),
    ])
    if (!group && !teacher && !ALLOW_UNJOINED) return json(403, { error: 'join a class first' })

    // ---- payload
    let body: unknown
    try {
      body = normalizeLanguage((await req.json()) as { language?: unknown })
    } catch {
      return json(400, { error: 'invalid json' })
    }

    let adapter: LLMAdapter
    try {
      adapter = getAdapter(env)
    } catch (e) {
      console.error('ai-teacher:', (e as Error).message)
      return json(500, { error: 'server not configured' })
    }

    // ---- rate limit: reserve the slot first, then count (no race, fails closed)
    const reserve = async (model: string): Promise<string | Response> => {
      const { data: slot, error: slotErr } = await admin
        .from('ai_usage')
        .insert({ group_id: user.id, provider: adapter.provider, model })
        .select('id')
        .single()
      if (slotErr || !slot) return json(503, { error: 'try again' })
      const since = new Date(Date.now() - 60_000).toISOString()
      const { count, error: countErr } = await admin
        .from('ai_usage')
        .select('id', { count: 'exact', head: true })
        .eq('group_id', user.id)
        .gte('ts', since)
      if (countErr || count === null || count > RATE_PER_MIN) {
        await admin.from('ai_usage').delete().eq('id', slot.id)
        return json(429, { error: 'rate limited' })
      }
      return slot.id as string
    }

    // ---- Finder pick: which of the app's own suggestions to try first (JSON, not streamed)
    if (isPick(body)) {
      const pp = body as PickPayload
      const bad = validatePick(pp)
      if (bad) return json(400, { error: bad })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'server not configured' })
      const slotId = await reserve(model)
      if (slotId instanceof Response) return slotId
      let text = ''
      try {
        for await (const chunk of adapter.stream({
          system: buildPickPrompt(pp),
          messages: [{ role: 'user', text: 'Which should we try first?' }],
          maxOutputTokens: 300,
          model,
          thinkingBudget: THINKING_BUDGET,
          signal: req.signal,
        }))
          text += chunk
      } catch (e) {
        console.error('ai-teacher pick error', (e as Error).message)
        return json(502, { error: 'provider_error' })
      } finally {
        await admin
          .from('ai_usage')
          .update({ tokens_out: Math.round(text.length / 4) })
          .eq('id', slotId)
      }
      return json(200, {
        picks: parsePicks(
          text,
          pp.candidates.map((c) => c.id),
        ),
      })
    }

    // ---- Paper Mode: name the apparatus in one straightened sheet image (JSON, not streamed)
    if (isPaperSetup(body)) {
      if (!PAPER_SETUP) return json(404, { error: 'not enabled' })
      const ps = body as PaperSetupPayload
      const bad = validatePaperSetup(ps)
      if (bad) return json(400, { error: bad })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'server not configured' })
      const slotId = await reserve(model)
      if (slotId instanceof Response) return slotId
      let text = ''
      const upstream = new AbortController()
      req.signal.addEventListener('abort', () => upstream.abort())
      try {
        for await (const chunk of adapter.stream({
          system: buildPaperSetupPrompt(ps),
          messages: [{ role: 'user', text: 'Describe the setup drawn on this sheet as JSON.' }],
          image: ps.image,
          maxOutputTokens: PAPER_SETUP_MAX_TOKENS,
          model,
          thinkingBudget: THINKING_BUDGET,
          signal: upstream.signal,
        })) {
          text += chunk
          // Stop paying for an answer that is already too long to accept.
          if (text.length > SETUP_LIMITS.replyChars) {
            upstream.abort()
            break
          }
        }
      } catch (e) {
        if (text.length <= SETUP_LIMITS.replyChars) {
          console.error('ai-teacher paper setup error', (e as Error).message)
          return json(502, { error: 'provider_error' })
        }
      } finally {
        // Usage counters only; the image and the reply are never stored.
        await admin
          .from('ai_usage')
          .update({ tokens_out: Math.round(text.length / 4) })
          .eq('id', slotId)
      }
      const parsed = parseSetupReply(text, specFor(ps.lessonId))
      if (!parsed.ok) {
        console.error('ai-teacher paper setup rejected:', parsed.errors.slice(0, 3).join('; '))
        return json(502, { error: 'invalid_output' })
      }
      return json(200, { setup: parsed.setup })
    }

    // ---- second opinion: one short JSON verdict, not streamed
    if (isSecondOpinion(body)) {
      if (!SECOND_OPINION) return json(404, { error: 'not enabled' })
      const so = body as SecondOpinionPayload
      const bad = validateSecondOpinion(so)
      if (bad) return json(400, { error: bad })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'server not configured' })
      const slotId = await reserve(model)
      if (slotId instanceof Response) return slotId
      let text = ''
      try {
        for await (const chunk of adapter.stream({
          system: buildSecondOpinionPrompt(so),
          messages: [{ role: 'user', text: `Check ${clean(so.region, 40)}.` }],
          image: so.image,
          maxOutputTokens: 160,
          model,
          thinkingBudget: THINKING_BUDGET,
          // Stop the provider if the student closes the app mid-request.
          signal: req.signal,
        }))
          text += chunk
      } catch (e) {
        console.error('ai-teacher second opinion error', (e as Error).message)
        return json(502, { error: 'provider_error' })
      } finally {
        await admin
          .from('ai_usage')
          .update({ tokens_out: Math.round(text.length / 4) })
          .eq('id', slotId)
      }
      return json(200, parseSecondOpinion(text))
    }

    const payload = body as TutorPayload
    const invalid = validatePayload(payload)
    if (invalid) return json(400, { error: invalid })

    // ---- model selection (escalate to a stronger model for explanations)
    // `hintsUsedThisStep` comes from the client, so a crafted request could ask for the
    // stronger (dearer) model every time. Escalate only when the group's own recent
    // requests back the claim, and at most ESCALATIONS_PER_HOUR times.
    const claimed = Math.min(Math.max(Math.floor(payload.hintsUsedThisStep), 0), 10)
    const rung = hintRung(claimed, payload.hintLevel)
    const escalationModel = env('LLM_MODEL_ESCALATION')
    let escalate = false
    if (rung === 2 && escalationModel) {
      const needed = payload.hintLevel === 'supportive' ? 1 : payload.hintLevel === 'strict' ? 3 : 2
      const [recent, escalated] = await Promise.all([
        admin
          .from('ai_usage')
          .select('id', { count: 'exact', head: true })
          .eq('group_id', user.id)
          .gte('ts', new Date(Date.now() - 15 * 60_000).toISOString()),
        admin
          .from('ai_usage')
          .select('id', { count: 'exact', head: true })
          .eq('group_id', user.id)
          .eq('model', escalationModel)
          .gte('ts', new Date(Date.now() - 60 * 60_000).toISOString()),
      ])
      escalate =
        (recent.count ?? 0) >= needed && (escalated.count ?? Infinity) < ESCALATIONS_PER_HOUR
    }
    const model = (escalate && escalationModel) || env('LLM_MODEL')
    if (!model) {
      console.error('ai-teacher: LLM_MODEL is not set')
      return json(500, { error: 'server not configured' })
    }
    const slotId = await reserve(model)
    if (slotId instanceof Response) return slotId
    const slot = { id: slotId }

    const question = clean(payload.question, LIMITS.question)
    const messages = [
      ...normalizeHistory(payload.history),
      { role: 'user' as const, text: question },
    ]
    const encoder = new TextEncoder()
    const upstream = new AbortController()
    let chars = 0
    let closed = false

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (data: string) => {
          if (closed) return
          try {
            controller.enqueue(encoder.encode(`data: ${data}\n\n`))
          } catch {
            closed = true // client went away
          }
        }
        try {
          for await (const text of adapter.stream({
            system: buildSystemPrompt(payload),
            messages,
            image: payload.image,
            maxOutputTokens: MAX_TOKENS,
            model,
            signal: upstream.signal,
            thinkingBudget: THINKING_BUDGET,
          })) {
            if (closed) break
            chars += text.length
            send(JSON.stringify({ text }))
          }
          send('[DONE]')
        } catch (e) {
          if (!closed) {
            console.error('ai-teacher provider error', (e as Error).message)
            send(JSON.stringify({ error: 'provider_error' }))
            send('[DONE]')
          }
        } finally {
          if (!closed) {
            closed = true
            try {
              controller.close()
            } catch {
              /* already closed */
            }
          }
          // Usage counters only, never prompt, image or reply content.
          await admin
            .from('ai_usage')
            .update({
              tokens_out: Math.round(chars / 4),
              tokens_in: Math.round(JSON.stringify(messages).length / 4),
            })
            .eq('id', slot.id)
        }
      },
      cancel() {
        closed = true
        upstream.abort() // stop paying for tokens nobody will read
      },
    })

    return new Response(stream, {
      headers: { ...corsHeaders, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    })
  } catch (e) {
    console.error('ai-teacher unexpected error', (e as Error).message)
    return json(500, { error: 'internal error' })
  }
})
