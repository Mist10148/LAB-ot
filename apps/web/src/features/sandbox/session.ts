/**
 * Saving the sandbox (P8-74, docs/plans/sandbox-mode.md §8). A sandbox is a local
 * session like a lesson's: `lessonId: 'sandbox'`, an existing mode (so the server's mode
 * check is unchanged), its state kept on the device, and two event types that sync so the
 * teacher sees what was explored and found. The scorer skips it (no lesson to score).
 * Pure; the page saves with `saveSession` / `recordEvent`.
 */
import type { Mode } from '@/content/types'
import { makeEvent, type LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import type { SandboxKind, SandboxState } from './bench'

export const SANDBOX_LESSON_ID = 'sandbox'

/** Each sandbox maps to the lesson mode it is closest to. */
export const SANDBOX_MODE: Readonly<Record<SandboxKind, Mode>> = {
  virtual: 'virtual',
  real: 'full_kit',
  mixed: 'improvised',
}

/** What a sandbox session keeps (no log entries beyond the state's own cap). */
export interface SandboxProgress {
  sandbox: true
  kind: SandboxKind
  explored: string[]
  found: string[]
  log: SandboxState['log']
}

export const isSandboxSession = (s: Pick<SessionRecord, 'lessonId'>) =>
  s.lessonId === SANDBOX_LESSON_ID

export function sandboxRecord(
  id: string,
  state: SandboxState,
  owner: { groupName: string; classCode: string; classId?: string | null },
  startedAt: number,
  now = Date.now(),
): SessionRecord {
  const progress: SandboxProgress = {
    sandbox: true,
    kind: state.kind,
    explored: state.explored,
    found: state.found,
    log: state.log,
  }
  return {
    id,
    lessonId: SANDBOX_LESSON_ID,
    mode: SANDBOX_MODE[state.kind],
    groupName: owner.groupName || 'Group',
    classCode: owner.classCode || null,
    classId: owner.classId ?? null,
    assignmentId: null,
    // Free play never "finishes": it stays out of lesson completions, stars and medals.
    status: 'in_progress',
    currentStepId: null,
    flag: null,
    startedAt,
    updatedAt: now,
    completedAt: null,
    state: progress,
    score: null,
  }
}

/** Events for what is new since the last save: each material and experiment once. */
export function sandboxEvents(
  sessionId: string,
  before: Pick<SandboxState, 'explored' | 'found'> | null,
  after: Pick<SandboxState, 'explored' | 'found'>,
): LabEvent[] {
  const out: LabEvent[] = []
  for (const id of after.explored)
    if (!before?.explored.includes(id))
      out.push(makeEvent(sessionId, 'sandbox_explored', { materialId: id }))
  for (const id of after.found)
    if (!before?.found.includes(id))
      out.push(makeEvent(sessionId, 'sandbox_found', { experimentId: id }))
  return out
}

/** The explored and found ids of a session's events, in order, for the teacher. */
export function sandboxSummaryIds(events: readonly Pick<LabEvent, 'type' | 'payload'>[]) {
  const explored: string[] = []
  const found: string[] = []
  for (const e of events) {
    const m = e.payload.materialId
    const x = e.payload.experimentId
    if (e.type === 'sandbox_explored' && typeof m === 'string' && !explored.includes(m))
      explored.push(m)
    if (e.type === 'sandbox_found' && typeof x === 'string' && !found.includes(x)) found.push(x)
  }
  return { explored, found }
}
