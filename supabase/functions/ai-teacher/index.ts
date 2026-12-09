// Sinag Lab AI Lab Guide Edge Function (Deno).
// - verifies the caller's Supabase JWT: a group in a class, a teacher, or (solo mode) any
//   other signed-in device, which gets stricter limits and never the escalation model
// - rate-limits per caller (ai_usage table; no content stored), reserving the slot first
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
  validatePaperSetup,
} from './paper-setup.ts'
import { parseStepReply, SETUP_LIMITS } from '../_shared/paper-setups.ts'
import {
  buildLabbookPrompt,
  isLabbook,
  labbookMessages,
  type LabbookPayload,
  validateLabbook,
} from './labbook.ts'
import { normalizeLanguage, type LLMAdapter, type TutorPayload, type TutorTurn } from './types.ts'
import {
  checkSoloQuota,
  classifyCaller,
  clientIp,
  envNumber,
  hashIp,
  mayEscalate,
  soloConfig,
} from './access.ts'
import { imageTooLarge } from './image.ts'

const env = (k: string) => Deno.env.get(k) ?? undefined
const MAX_TOKENS = envNumber(env('LLM_MAX_OUTPUT_TOKENS'), 400)
// Gemini thinking budget (tokens). Default 0: short tutoring replies don't need it and
// thinking tokens would otherwise eat the output budget. Unset with LLM_THINKING_BUDGET=.
const THINKING_BUDGET =
  env('LLM_THINKING_BUDGET') === '' ? undefined : envNumber(env('LLM_THINKING_BUDGET'), 0)
const RATE_PER_MIN = envNumber(env('LLM_RATE_LIMIT_PER_GROUP_PER_MIN'), 6)
/** Explanations on the stronger model, per group per hour (cost guard). */
const ESCALATIONS_PER_HOUR = envNumber(env('LLM_ESCALATIONS_PER_GROUP_PER_HOUR'), 10)
// Solo mode: devices with no class (AI_SOLO_MODE=on|off, default on; the older
// AI_ALLOW_UNJOINED=true also turns it on). Stricter limits, see access.ts.
const SOLO = soloConfig(env)
/** Longest image side the server accepts, px (the client sends 768). */
const MAX_IMAGE_PX = envNumber(env('LLM_MAX_IMAGE_PX'), 1024)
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
      admin.from('groups').select('id, class_id').eq('id', user.id).maybeSingle(),
      admin.from('teachers').select('id').eq('id', user.id).maybeSingle(),
    ])
    const caller = classifyCaller({ isGroup: !!group, isTeacher: !!teacher }, SOLO)
    if (!caller) return json(403, { error: 'join a class first' })
    // The teacher turned the AI off for this class (P8-323): the app says so, with no Retry.
    // Before the class_settings migration the column is missing: the AI stays on.
    if (group?.class_id) {
      const { data: cls, error: clsErr } = await admin
        .from('classes')
        .select('ai_enabled')
        .eq('id', group.class_id)
        .maybeSingle()
      if (!clsErr && cls?.ai_enabled === false) return json(403, { error: 'ai_off' })
    }
    // Solo calls are counted per network too; without a salt the hash can't be made
    // safely, so solo mode fails closed rather than storing addresses or skipping the cap.
    let ipHash: string | null = null
    if (caller === 'solo') {
      if (!SOLO.salt) {
        console.error('ai-teacher: AI_IP_SALT is not set (solo mode needs it)')
        return json(503, { error: 'setup_salt' })
      }
      ipHash = await hashIp(clientIp(req.headers), SOLO.salt)
    }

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
      console.error('ai-teacher: setup_key', (e as Error).message)
      return json(500, { error: 'setup_key' })
    }

    // ---- rate limit: reserve the slot first, then count (no race, fails closed)
    const reserve = async (
      model: string,
      kind: 'tutor' | 'pick' | 'second_opinion' | 'paper_setup' | 'labbook',
    ): Promise<string | Response> => {
      const { data: slot, error: slotErr } = await admin
        .from('ai_usage')
        .insert({
          group_id: user.id,
          provider: adapter.provider,
          model,
          caller,
          ip_hash: ipHash,
          kind,
        })
        .select('id')
        .single()
      if (slotErr || !slot) {
        // A missing ai_usage column (migrations not applied) fails every call the same way.
        console.error('ai-teacher: setup_db', slotErr?.code, slotErr?.message)
        return json(503, { error: 'setup_db' })
      }
      const minute = new Date(Date.now() - 60_000).toISOString()
      const release = async (body: Record<string, string>) => {
        await admin.from('ai_usage').delete().eq('id', slot.id)
        return json(429, body)
      }
      if (caller === 'solo') {
        // Every count includes the slot just reserved; a failed count fails closed.
        const day = new Date(Date.now() - 24 * 60 * 60_000).toISOString()
        const rows = () => admin.from('ai_usage').select('id', { count: 'exact', head: true })
        const [m, d, n, s] = await Promise.all([
          rows().eq('group_id', user.id).gte('ts', minute),
          rows().eq('group_id', user.id).gte('ts', day),
          rows().eq('caller', 'solo').eq('ip_hash', ipHash!).gte('ts', day),
          SOLO.globalPerDay !== null
            ? rows().eq('caller', 'solo').gte('ts', day)
            : Promise.resolve({ count: 0, error: null }),
        ])
        const verdict = checkSoloQuota(
          {
            deviceMinute: m.error ? undefined : (m.count ?? undefined),
            deviceDay: d.error ? undefined : (d.count ?? undefined),
            networkDay: n.error ? undefined : (n.count ?? undefined),
            serviceDay: s.error ? undefined : (s.count ?? undefined),
          },
          SOLO,
        )
        if (!verdict.ok) return release({ error: 'solo_limit', scope: verdict.scope })
        return slot.id as string
      }
      const { count, error: countErr } = await admin
        .from('ai_usage')
        .select('id', { count: 'exact', head: true })
        .eq('group_id', user.id)
        .gte('ts', minute)
      if (countErr || count === null || count > RATE_PER_MIN)
        return release({ error: 'rate limited' })
      return slot.id as string
    }

    // ---- stream a reply as SSE (the tutor and the Lab Book assistant); usage counters only
    const streamReply = (
      model: string,
      system: string,
      messages: TutorTurn[],
      slotId: string,
      image?: TutorPayload['image'],
    ): Response => {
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
              system,
              messages,
              image,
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
              .eq('id', slotId)
          }
        },
        cancel() {
          closed = true
          upstream.abort() // stop paying for tokens nobody will read
        },
      })

      return new Response(stream, {
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      })
    }

    // ---- Lab Book assistant (P8-308): answers from the journal summary the app showed first
    if (isLabbook(body)) {
      const lp = body as LabbookPayload
      const bad = validateLabbook(lp)
      if (bad) return json(400, { error: bad })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'setup_model' })
      const slotId = await reserve(model, 'labbook')
      if (slotId instanceof Response) return slotId
      return streamReply(model, buildLabbookPrompt(lp), labbookMessages(lp), slotId)
    }

    // ---- Finder pick: which of the app's own suggestions to try first (JSON, not streamed)
    if (isPick(body)) {
      const pp = body as PickPayload
      const bad = validatePick(pp)
      if (bad) return json(400, { error: bad })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'setup_model' })
      const slotId = await reserve(model, 'pick')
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
      // The same pixel cap as the tutor path, not only the 1.5 MB length (B-154).
      if (imageTooLarge(ps.image.base64, MAX_IMAGE_PX))
        return json(400, { error: 'image too large' })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'setup_model' })
      const slotId = await reserve(model, 'paper_setup')
      if (slotId instanceof Response) return slotId
      let text = ''
      const upstream = new AbortController()
      const onAbort = () => upstream.abort()
      req.signal.addEventListener('abort', onAbort)
      try {
        for await (const chunk of adapter.stream({
          system: buildPaperSetupPrompt(ps),
          messages: [{ role: 'user', text: 'Describe the setup drawn on this page as JSON.' }],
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
        req.signal.removeEventListener('abort', onAbort)
        // Usage counters only; the image and the reply are never stored.
        await admin
          .from('ai_usage')
          .update({ tokens_out: Math.round(text.length / 4) })
          .eq('id', slotId)
      }
      // Only the active step's apparatus counts; other steps' items are left out (P7-23).
      const parsed = parseStepReply(text, ps.lessonId, ps.stepId)
      if (!parsed.ok) {
        console.error('ai-teacher paper setup rejected:', parsed.errors.slice(0, 3).join('; '))
        return json(502, { error: 'invalid_output' })
      }
      return json(200, { setup: parsed.setup, ignored: parsed.ignored })
    }

    // ---- second opinion: one short JSON verdict, not streamed
    if (isSecondOpinion(body)) {
      if (!SECOND_OPINION) return json(404, { error: 'not enabled' })
      const so = body as SecondOpinionPayload
      const bad = validateSecondOpinion(so)
      if (bad) return json(400, { error: bad })
      if (imageTooLarge(so.image.base64, MAX_IMAGE_PX))
        return json(400, { error: 'image too large' })
      const model = env('LLM_MODEL')
      if (!model) return json(500, { error: 'setup_model' })
      const slotId = await reserve(model, 'second_opinion')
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
    // The client sends at most 768 px; check the JPEG's own size too (LLM_MAX_IMAGE_PX).
    if (payload.image && imageTooLarge(payload.image.base64, MAX_IMAGE_PX))
      return json(400, { error: 'image too large' })

    // ---- model selection (escalate to a stronger model for explanations)
    // `hintsUsedThisStep` comes from the client, so a crafted request could ask for the
    // stronger (dearer) model every time. Escalate only when the group's own recent
    // requests back the claim, and at most ESCALATIONS_PER_HOUR times.
    const claimed = Math.min(Math.max(Math.floor(payload.hintsUsedThisStep), 0), 10)
    const rung = hintRung(claimed, payload.hintLevel)
    const escalationModel = env('LLM_MODEL_ESCALATION')
    let escalate = false
    // Solo callers never get the stronger (dearer) model.
    if (rung === 2 && escalationModel && mayEscalate(caller)) {
      const needed = payload.hintLevel === 'supportive' ? 1 : payload.hintLevel === 'strict' ? 3 : 2
      const [recent, escalated] = await Promise.all([
        // Only tutor requests back the claim: picks and second opinions are not hints (B-155).
        admin
          .from('ai_usage')
          .select('id', { count: 'exact', head: true })
          .eq('group_id', user.id)
          .eq('kind', 'tutor')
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
    let model = (escalate && escalationModel) || env('LLM_MODEL')
    if (!model) {
      console.error('ai-teacher: LLM_MODEL is not set')
      return json(500, { error: 'setup_model' })
    }
    const slotId = await reserve(model, 'tutor')
    if (slotId instanceof Response) return slotId
    // Parallel requests may all have read "under the limit": count again now that this slot
    // is reserved, and fall back to the normal model past ESCALATIONS_PER_HOUR (B-155).
    if (escalate && escalationModel && env('LLM_MODEL')) {
      const { count } = await admin
        .from('ai_usage')
        .select('id', { count: 'exact', head: true })
        .eq('group_id', user.id)
        .eq('model', escalationModel)
        .gte('ts', new Date(Date.now() - 60 * 60_000).toISOString())
      if ((count ?? Infinity) > ESCALATIONS_PER_HOUR) {
        model = env('LLM_MODEL')!
        await admin.from('ai_usage').update({ model }).eq('id', slotId)
      }
    }
    const slot = { id: slotId }

    const question = clean(payload.question, LIMITS.question)
    const messages = [
      ...normalizeHistory(payload.history),
      { role: 'user' as const, text: question },
    ]
    return streamReply(model, buildSystemPrompt(payload), messages, slot.id, payload.image)
  } catch (e) {
    console.error('ai-teacher unexpected error', (e as Error).message)
    return json(500, { error: 'internal error' })
  }
})
