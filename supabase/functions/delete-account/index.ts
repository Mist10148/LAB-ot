// LAB-ot delete-account Edge Function (Deno), P8-103.
// "Delete my account" for a learner (docs/plans/student-accounts.md §1): deletes the
// caller's own user with the service role. The foreign keys cascade to everything the
// server holds for that user: its sessions and their events, its learner row, and a
// group row if it joined a class. A teacher or a plain group cannot use it (a teacher's
// classes belong to the school; a group has no account to delete).
//
// POST {} with the learner's JWT. Returns { deleted: true }.
// Deploy: supabase functions deploy delete-account
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

const env = (k: string) => Deno.env.get(k) ?? ''

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

/** Who may delete: a signed-in, non-anonymous user with a learner row and no teacher row. */
export function mayDelete(
  user: { is_anonymous?: boolean } | null,
  isLearner: boolean,
  isTeacher: boolean,
) {
  return !!user && !user.is_anonymous && isLearner && !isTeacher
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1]
  if (!token) return json(401, { error: 'unauthorized' })
  try {
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    })
    const { data, error } = await admin.auth.getUser(token)
    if (error || !data.user) return json(401, { error: 'unauthorized' })
    const uid = data.user.id
    const [learner, teacher] = await Promise.all([
      admin.from('learners').select('id').eq('id', uid).maybeSingle(),
      admin.from('teachers').select('id').eq('id', uid).maybeSingle(),
    ])
    if (!mayDelete(data.user, !!learner.data, !!teacher.data))
      return json(403, { error: 'only a learner account can be deleted here' })
    const { error: delErr } = await admin.auth.admin.deleteUser(uid)
    if (delErr) return json(500, { error: 'could not delete the account' })
    return json(200, { deleted: true })
  } catch {
    return json(500, { error: 'could not delete the account' })
  }
})
