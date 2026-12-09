/**
 * Classes, assignments, goals and class sessions in Supabase (P6-04, P6-05, P6-10, P7-11).
 * Row mappers are pure (and tested); the calls return null/[] when Supabase is off.
 * RLS decides what each caller sees: teachers their own classes, groups their class.
 */
import type { Mode } from '@/content/types'
import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import type { HintLevel } from '@/lib/settings'
import { loadSupabase } from '@/lib/backend'

export interface ClassRow {
  id: string
  name: string
  gradeLevel: number | null
  joinCode: string
  joinOpen: boolean
  /** Class settings (P8-323); a server without the migration reads as on and balanced. */
  aiEnabled: boolean
  defaultHintLevel: HintLevel
}

export type AiLanguage = 'en' | 'fil' | 'auto'

export interface Assignment {
  id: string
  classId: string
  lessonId: string
  allowedModes: Mode[]
  aiLanguage: AiLanguage
  hintLevel: HintLevel
  allowVoice: boolean
  opensAt: string | null
  closesAt: string | null
}

export type GoalMetric = 'safety_stars' | 'process_stars' | 'lessons_completed'

export interface Goal {
  id: string
  classId: string
  title: string
  metric: GoalMetric
  target: number
  startsOn: string
  endsOn: string | null
}

type Row = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const strOrNull = (v: unknown) => (typeof v === 'string' ? v : null)
const ms = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : 0)

export function classFromRow(r: Row): ClassRow {
  return {
    id: str(r.id),
    name: str(r.name),
    gradeLevel: typeof r.grade_level === 'number' ? r.grade_level : null,
    joinCode: str(r.join_code),
    joinOpen: r.join_open !== false,
    aiEnabled: r.ai_enabled !== false,
    defaultHintLevel:
      r.default_hint_level === 'strict' || r.default_hint_level === 'supportive'
        ? r.default_hint_level
        : 'balanced',
  }
}

export function assignmentFromRow(r: Row): Assignment {
  return {
    id: str(r.id),
    classId: str(r.class_id),
    lessonId: str(r.lesson_id),
    allowedModes: (Array.isArray(r.allowed_modes)
      ? r.allowed_modes
      : ['full_kit', 'improvised', 'virtual']) as Mode[],
    aiLanguage: (str(r.ai_language) || 'auto') as AiLanguage,
    hintLevel: (str(r.hint_level) || 'balanced') as HintLevel,
    allowVoice: r.allow_voice !== false,
    opensAt: strOrNull(r.opens_at),
    closesAt: strOrNull(r.closes_at),
  }
}

export function goalFromRow(r: Row): Goal {
  return {
    id: str(r.id),
    classId: str(r.class_id),
    title: str(r.title),
    metric: (str(r.metric) || 'process_stars') as GoalMetric,
    target: typeof r.target === 'number' ? r.target : 1,
    startsOn: str(r.starts_on),
    endsOn: strOrNull(r.ends_on),
  }
}

/** A server session row in the app's local shape (so dashboard aggregation is shared). */
export function sessionFromRow(r: Row): SessionRecord {
  return {
    id: str(r.id),
    lessonId: str(r.lesson_id),
    mode: str(r.mode) as Mode,
    groupName: str(r.group_name),
    classCode: strOrNull(r.class_code),
    classId: strOrNull(r.class_id),
    assignmentId: strOrNull(r.assignment_id),
    status: str(r.status) as SessionRecord['status'],
    currentStepId: strOrNull(r.current_step_id),
    flag: (strOrNull(r.flag) as SessionRecord['flag']) ?? null,
    startedAt: ms(r.started_at),
    updatedAt: ms(r.updated_at),
    completedAt: r.completed_at ? ms(r.completed_at) : null,
    state: null,
    score: (r.score as SessionRecord['score']) ?? null,
    scoreSource: (strOrNull(r.score_source) as SessionRecord['scoreSource']) ?? null,
  }
}

export function eventFromRow(r: Row): LabEvent {
  return {
    id: str(r.id),
    sessionId: str(r.session_id),
    type: str(r.type) as LabEvent['type'],
    stepId: strOrNull(r.step_id) ?? undefined,
    payload: (r.payload as Record<string, unknown>) ?? {},
    clientTs: ms(r.client_ts),
  }
}

/** Is an assignment open right now? */
export function isOpen(a: Pick<Assignment, 'opensAt' | 'closesAt'>, now = Date.now()): boolean {
  if (a.opensAt && Date.parse(a.opensAt) > now) return false
  if (a.closesAt && Date.parse(a.closesAt) < now) return false
  return true
}

// ---------------------------------------------------------------- calls

async function rows(q: PromiseLike<{ data: Row[] | null; error: unknown }>): Promise<Row[]> {
  const { data, error } = await q
  if (error) throw error
  return data ?? []
}

export async function listClasses(): Promise<ClassRow[]> {
  const supabase = await loadSupabase()
  if (!supabase) return []
  return (await rows(supabase.from('classes').select('*').order('created_at'))).map(classFromRow)
}

export async function createClass(name: string, grade: number | null): Promise<ClassRow> {
  const supabase = await loadSupabase()
  if (!supabase) throw new Error('offline')
  const { data, error } = await supabase.rpc('create_class', { p_name: name, p_grade: grade })
  if (error) throw error
  return classFromRow(data as Row)
}

export async function setJoinOpen(classId: string, open: boolean): Promise<void> {
  const supabase = await loadSupabase()
  if (!supabase) return
  const { error } = await supabase.from('classes').update({ join_open: open }).eq('id', classId)
  if (error) throw error
}

/** The class's AI switch and default hint level (P8-323; the teacher-owns-class policy). */
export async function setClassSettings(
  classId: string,
  patch: Partial<Pick<ClassRow, 'aiEnabled' | 'defaultHintLevel'>>,
): Promise<void> {
  const supabase = await loadSupabase()
  if (!supabase) return
  const row: Record<string, unknown> = {}
  if (patch.aiEnabled !== undefined) row.ai_enabled = patch.aiEnabled
  if (patch.defaultHintLevel !== undefined) row.default_hint_level = patch.defaultHintLevel
  const { error } = await supabase.from('classes').update(row).eq('id', classId)
  if (error) throw error
}

/** Teachers pass a class id; groups omit it (RLS limits them to their class). */
export async function listAssignments(classId?: string): Promise<Assignment[]> {
  const supabase = await loadSupabase()
  if (!supabase) return []
  let q = supabase.from('assignments').select('*')
  if (classId) q = q.eq('class_id', classId)
  return (await rows(q)).map(assignmentFromRow)
}

export async function createAssignment(a: Omit<Assignment, 'id'>): Promise<Assignment> {
  const supabase = await loadSupabase()
  if (!supabase) throw new Error('offline')
  const { data, error } = await supabase
    .from('assignments')
    .insert({
      class_id: a.classId,
      lesson_id: a.lessonId,
      allowed_modes: a.allowedModes,
      ai_language: a.aiLanguage,
      hint_level: a.hintLevel,
      allow_voice: a.allowVoice,
      opens_at: a.opensAt,
      closes_at: a.closesAt,
    })
    .select()
    .single()
  if (error) throw error
  return assignmentFromRow(data as Row)
}

export async function deleteAssignment(id: string): Promise<void> {
  const supabase = await loadSupabase()
  if (!supabase) return
  const { error } = await supabase.from('assignments').delete().eq('id', id)
  if (error) throw error
}

export async function listGoals(classId?: string): Promise<Goal[]> {
  const supabase = await loadSupabase()
  if (!supabase) return []
  let q = supabase.from('class_goals').select('*').order('created_at', { ascending: false })
  if (classId) q = q.eq('class_id', classId)
  return (await rows(q)).map(goalFromRow)
}

export async function createGoal(
  g: Pick<Goal, 'classId' | 'title' | 'metric' | 'target'>,
): Promise<Goal> {
  const supabase = await loadSupabase()
  if (!supabase) throw new Error('offline')
  const { data, error } = await supabase
    .from('class_goals')
    .insert({ class_id: g.classId, title: g.title, metric: g.metric, target: g.target })
    .select()
    .single()
  if (error) throw error
  return goalFromRow(data as Row)
}

export async function goalProgress(goalId: string): Promise<number> {
  const supabase = await loadSupabase()
  if (!supabase) return 0
  const { data, error } = await supabase.rpc('class_goal_progress', { p_goal: goalId })
  if (error) throw error
  return typeof data === 'number' ? data : 0
}

const PAGE = 1000
const MAX_PAGES = 20
/** Session ids per `in.(…)` filter, so the request URL stays short. */
const IDS_PER_QUERY = 200

/**
 * Read every page of a query: PostgREST returns at most 1000 rows per request, which
 * silently cut off big classes (B-35, B-94). `query(from, to)` builds one page.
 */
export async function allPages(
  query: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[]> {
  const out: Row[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await rows(query(page * PAGE, page * PAGE + PAGE - 1))
    out.push(...batch)
    if (batch.length < PAGE) break
  }
  return out
}

/** Split a list into chunks of `size`. */
export function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/** Every session of a class, newest first (the score CSV must not stop at 200, B-94). */
export async function fetchClassSessions(classId: string): Promise<SessionRecord[]> {
  const client = await loadSupabase()
  if (!client) return []
  return (
    await allPages((from, to) =>
      client
        .from('sessions')
        .select('*')
        .eq('class_id', classId)
        .order('updated_at', { ascending: false })
        .order('id')
        .range(from, to),
    )
  ).map(sessionFromRow)
}

/** Events of some types for a set of sessions, oldest first, for any number of sessions. */
export async function fetchClassEvents(
  sessionIds: string[],
  types: readonly string[] = ['check_attempt'],
): Promise<LabEvent[]> {
  const client = await loadSupabase()
  if (!client || !sessionIds.length) return []
  const out: LabEvent[] = []
  for (const ids of chunks(sessionIds, IDS_PER_QUERY)) {
    const batch = await allPages((from, to) =>
      client
        .from('events')
        .select('*')
        .in('type', [...types])
        .in('session_id', ids)
        .order('client_ts', { ascending: true })
        .order('id')
        .range(from, to),
    )
    out.push(...batch.map(eventFromRow))
  }
  return out.sort((a, b) => a.clientTs - b.clientTs)
}

/** @deprecated use fetchClassEvents */
export const fetchCheckEvents = (ids: string[]) => fetchClassEvents(ids, ['check_attempt'])

/** Every event of one session, oldest first (group timeline, P6-11). */
export async function fetchSessionEvents(sessionId: string): Promise<LabEvent[]> {
  const client = await loadSupabase()
  if (!client) return []
  return (
    await allPages((from, to) =>
      client
        .from('events')
        .select('*')
        .eq('session_id', sessionId)
        .order('client_ts', { ascending: true })
        .order('id')
        .range(from, to),
    )
  ).map(eventFromRow)
}

/** Ask the server to recompute scores (Edge Function score-session, P6-08). */
export async function recomputeScores(sessionIds: string[]): Promise<number> {
  const supabase = await loadSupabase()
  if (!supabase || !sessionIds.length) return 0
  const { data, error } = await supabase.functions.invoke('score-session', {
    body: { sessionIds: sessionIds.slice(0, 50) },
  })
  if (error) return 0
  return Number((data as { updated?: number } | null)?.updated ?? 0)
}

/** Live session changes for one class (needs `sessions` in the realtime publication). */
export function subscribeClassSessions(
  classId: string,
  onChange: (s: SessionRecord) => void,
): () => void {
  // The client loads on first use (P8-228); an unsubscribe before then stops it subscribing.
  let stopped = false
  let unsubscribe = () => {}
  void loadSupabase().then((client) => {
    if (!client || stopped) return
    // A unique topic per subscription: realtime-js returns the existing channel for a
    // topic, and re-subscribing (StrictMode, A→B→A) would add listeners to a joined
    // channel, which throws.
    const channel = client
      .channel(`class-${classId}-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions', filter: `class_id=eq.${classId}` },
        (payload) => {
          if (payload.new && typeof payload.new === 'object' && 'id' in payload.new)
            onChange(sessionFromRow(payload.new as Row))
        },
      )
      .subscribe()
    unsubscribe = () => void client.removeChannel(channel)
  })
  return () => {
    stopped = true
    unsubscribe()
  }
}
