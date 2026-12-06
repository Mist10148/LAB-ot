/**
 * Demo data for the teacher dashboard (Demo Day / no backend). Generates plausible
 * group sessions with real event logs scored by the actual scoring module.
 */
import { flags } from '@/lib/flags'
import { getLesson } from '@/content'
import { makeEvent, newId, type EventType, type LabEvent } from '@/features/assessment/events'
import { scoreSession } from '@/features/assessment/scoring'
import { db, type SessionRecord } from '@/lib/db'

interface Profile {
  name: string
  skill: number // 0..1
  complete: boolean
  flag?: 'stuck' | 'safety'
}

const PROFILES: Profile[] = [
  { name: 'Grupo 1', skill: 0.95, complete: true },
  { name: 'Grupo 2', skill: 0.7, complete: true },
  { name: 'Grupo 3', skill: 0.85, complete: true },
  { name: 'Grupo 4', skill: 0.5, complete: true },
  { name: 'Grupo 5', skill: 0.6, complete: false, flag: 'stuck' },
  { name: 'Grupo 6', skill: 0.8, complete: false },
  { name: 'Grupo 7', skill: 0.4, complete: false, flag: 'safety' },
  { name: 'Grupo 8', skill: 0.9, complete: true },
]

/** Deterministic pseudo-random generator so demos look the same every time. */
function rng(seed: number) {
  let s = seed
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
}

/** Typical student questions for the demo dashboard (most-asked questions, P7-14). */
const DEMO_QUESTIONS = [
  'Why did cup A turn pink?',
  'Is soap an acid or a base?',
  'Why did cup A turn pink?',
  'Bakit hindi nagbago ang kulay ng tubig?',
]

export function buildDemoSession(
  p: Profile,
  seed: number,
): { session: SessionRecord; events: LabEvent[] } {
  const lesson = getLesson('red-cabbage-ph')!
  const rand = rng(seed)
  const id = newId()
  const start = Date.now() - 40 * 60_000 + seed * 60_000
  let ts = start
  const ev = (
    type: LabEvent['type'],
    payload: Record<string, unknown> = {},
    stepId?: string,
  ): LabEvent => {
    ts += 20_000 + rand() * 40_000
    return { ...makeEvent(id, type, payload, stepId), clientTs: ts }
  }
  const events: LabEvent[] = [ev('session_started', { mode: 'improvised' })]
  const steps = lesson.stages.flatMap((s) => s.steps)
  const limit = p.complete ? steps.length : Math.max(3, Math.floor(steps.length * p.skill * 0.8))
  for (const note of Object.keys(lesson.safety.notes))
    if (rand() < p.skill + 0.2) events.push(ev('safety_ack', { noteId: note }))
  for (const pr of lesson.predictions)
    if (rand() < p.skill + 0.15) events.push(predictionEvent(ev, pr, rand() < p.skill))
  let current = steps[0].id
  for (const step of steps.slice(0, limit)) {
    current = step.id
    if (step.checks.length) {
      const fails = rand() < p.skill ? 0 : 1 + Math.floor(rand() * 2)
      for (let i = 0; i < fails; i++)
        events.push(
          ev(
            'check_attempt',
            { result: 'not_yet', failedRules: [step.checks[step.checks.length - 1].id] },
            step.id,
          ),
        )
      if (fails && rand() < 0.5)
        events.push(
          rand() < 0.6
            ? ev(
                'hint_used',
                { level: 1, source: 'ai', question: DEMO_QUESTIONS[Math.floor(rand() * 4)] },
                step.id,
              )
            : ev('hint_used', { level: 1, source: 'offline' }, step.id),
        )
      else if (fails) events.push(ev('self_correction', { stepId: step.id }, step.id))
      events.push(ev('check_attempt', { result: 'correct', failedRules: [] }, step.id))
    }
    events.push(ev('step_completed', {}, step.id))
  }
  if (p.flag === 'safety')
    events.push(ev('safety_violation', { ruleId: 'no-bleach' }, 'prep-liquids'))
  if (p.complete) {
    for (const r of ['cupA', 'cupB', 'cupC', 'cupD', 'cupE'])
      if (rand() < p.skill + 0.2) events.push(ev('observation_recorded', { region: r }))
    events.push(reflectionEvent(ev, 'refl-acids', ['A', 'B'], rand() < p.skill))
    events.push(reflectionEvent(ev, 'refl-bases', ['D', 'E'], rand() < p.skill))
    events.push(ev('reflection_answered', { reflectionId: 'refl-water', answer: 'neutral' }))
    events.push(ev('session_completed'))
  }
  const score = scoreSession(lesson, events)
  const session: SessionRecord = {
    id,
    lessonId: lesson.id,
    mode: 'improvised',
    groupName: p.name,
    classCode: 'DEMO01',
    status: p.complete ? 'completed' : 'in_progress',
    currentStepId: p.complete ? null : current,
    flag: p.flag ?? null,
    startedAt: start,
    updatedAt: ts,
    completedAt: p.complete ? ts : null,
    state: null,
    score: p.complete ? score : null,
    demo: true,
  }
  return { session, events }
}

/** One group in the sandbox (P8-76), so the demo shows what free play looks like. */
export function buildDemoSandbox(n: number, now = Date.now()) {
  const id = `demo-sandbox-${n}`
  const start = now - 12 * 60_000
  const events = [
    ...['vinegar', 'baking_soda', 'red_cabbage'].map((materialId) =>
      makeEvent(id, 'sandbox_explored', { materialId }),
    ),
    makeEvent(id, 'sandbox_found', { experimentId: 'red-cabbage-ph' }),
  ].map((e, i) => ({ ...e, clientTs: start + (i + 1) * 60_000 }))
  const session: SessionRecord = {
    id,
    lessonId: 'sandbox',
    mode: 'virtual',
    groupName: 'Grupo Sandbox',
    classCode: 'DEMO01',
    status: 'in_progress',
    currentStepId: null,
    flag: null,
    startedAt: start,
    updatedAt: now - 60_000,
    completedAt: null,
    state: null,
    score: null,
    demo: true,
  }
  return { session, events }
}

export async function loadDemoData(): Promise<void> {
  await clearDemoData()
  const all = PROFILES.map((p, i) => buildDemoSession(p, i + 1))
  if (flags.sandbox) all.push(buildDemoSandbox(1))
  await db.transaction('rw', db.sessions, db.events, async () => {
    await db.sessions.bulkPut(all.map((a) => a.session))
    await db.events.bulkPut(all.flatMap((a) => a.events))
  })
}

export async function clearDemoData(): Promise<void> {
  const demo = await db.sessions.filter((s) => !!s.demo).toArray()
  const ids = demo.map((s) => s.id)
  await db.transaction('rw', db.sessions, db.events, async () => {
    await db.sessions.bulkDelete(ids)
    await db.events.where('sessionId').anyOf(ids).delete()
  })
}

type DemoEv = (type: EventType, payload?: Record<string, unknown>, stepId?: string) => LabEvent

/** A prediction event whose choice matches (or misses) the answer key, as the player logs it. */
function predictionEvent(
  ev: DemoEv,
  pr: { id: string; answer: string; options: { id: string }[] },
  right: boolean,
): LabEvent {
  const choice = right ? pr.answer : (pr.options.find((o) => o.id !== pr.answer)?.id ?? pr.answer)
  return ev('prediction_made', { predictionId: pr.id, choice, correct: right })
}

/** A multi-choice reflection: the right set, or the right set missing one item. */
function reflectionEvent(ev: DemoEv, id: string, key: string[], right: boolean): LabEvent {
  const answer = right ? key : key.slice(1)
  return ev('reflection_answered', { reflectionId: id, answer, correct: right })
}
