// Sinag Lab score-session Edge Function (Deno), P6-08.
// Recomputes the process score of completed sessions on the server from the synced
// events, with the same shared scoring module the app uses, and stores it with
// score_source = 'server'. Groups' own scores are advisory; class star goals count
// only server- or teacher-confirmed scores.
//
// POST { sessionIds: string[] }  (max 50)
// The caller only gets sessions it may read under RLS: a group its own, a teacher
// those in their classes.
// Deploy: supabase functions deploy score-session
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { LESSONS } from '../_shared/lessons.gen.ts'
import { scoreSession, type ScoringEvent } from '../_shared/scoring.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const MAX_SESSIONS = 50
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

/** Validate the request body: a short list of session UUIDs. */
export function parseIds(body: unknown): string[] | null {
  const ids = (body as { sessionIds?: unknown })?.sessionIds
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_SESSIONS) return null
  if (!ids.every((x) => typeof x === 'string' && UUID.test(x))) return null
  return [...new Set(ids as string[])]
}

interface EventRow {
  session_id: string
  type: string
  step_id: string | null
  payload: Record<string, unknown> | null
  client_ts: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' })

  const authHeader = req.headers.get('Authorization') ?? ''
  if (!/^Bearer\s+\S+/i.test(authHeader)) return json(401, { error: 'unauthorized' })

  let ids: string[] | null
  try {
    ids = parseIds(await req.json())
  } catch {
    return json(400, { error: 'invalid json' })
  }
  if (!ids) return json(400, { error: `sessionIds: 1 to ${MAX_SESSIONS} UUIDs` })

  try {
    // RLS decides which of these sessions the caller may see.
    const asUser = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    })
    const { data: visible, error: visErr } = await asUser
      .from('sessions')
      .select('id, lesson_id, score_source')
      .in('id', ids)
      .eq('status', 'completed')
    if (visErr) return json(401, { error: 'unauthorized' })
    if (!visible?.length) return json(200, { updated: 0, skipped: ids.length })

    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    })
    // PostgREST caps a response at 1000 rows, so page through the events: a long batch
    // must not silently lose a session's `session_completed` event.
    const PAGE = 1000
    const rows: EventRow[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error: evErr } = await admin
        .from('events')
        .select('session_id, type, step_id, payload, client_ts')
        .in(
          'session_id',
          visible.map((s) => s.id),
        )
        .order('client_ts', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE - 1)
      if (evErr) throw evErr
      rows.push(...((data ?? []) as EventRow[]))
      if (!data || data.length < PAGE) break
    }

    const bySession = new Map<string, ScoringEvent[]>()
    for (const r of rows) {
      const list = bySession.get(r.session_id) ?? []
      list.push({
        type: r.type,
        stepId: r.step_id,
        payload: r.payload ?? {},
        clientTs: Date.parse(r.client_ts),
      })
      bySession.set(r.session_id, list)
    }

    let updated = 0
    const unknownLessons: string[] = []
    for (const s of visible) {
      // A teacher's adjustment is final (ASSESSMENT §2: the teacher decides).
      if (s.score_source === 'teacher') continue
      const lesson = LESSONS[s.lesson_id]
      // Custom (teacher-made) lessons live on the device only: keep the client score.
      if (!lesson) {
        unknownLessons.push(s.id)
        continue
      }
      const events = bySession.get(s.id) ?? []
      // Only score sessions whose completion actually reached the server.
      if (!events.some((e) => e.type === 'session_completed')) continue
      const score = scoreSession(lesson, events)
      const { error } = await admin
        .from('sessions')
        .update({ score, score_source: 'server' })
        .eq('id', s.id)
      if (error) throw error
      updated++
    }
    return json(200, { updated, skipped: ids.length - updated, unknownLessons })
  } catch (e) {
    console.error('score-session failed', e)
    return json(500, { error: 'server error' })
  }
})
