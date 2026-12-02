/**
 * Process events recorded during a lesson. Spec: docs/ASSESSMENT.md §3
 */

export type EventType =
  | 'session_started'
  | 'material_detected'
  | 'gap_filled'
  | 'prediction_made'
  | 'prediction_result'
  | 'safety_ack'
  | 'safety_violation'
  | 'check_attempt'
  | 'self_correction'
  | 'hint_used'
  | 'step_completed'
  | 'observation_recorded'
  | 'reflection_answered'
  | 'session_completed'

export interface LabEvent {
  /** Client-generated UUID (idempotent sync). */
  id: string
  sessionId: string
  type: EventType
  stepId?: string
  payload: Record<string, unknown>
  /** Device time, ms since epoch. */
  clientTs: number
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function makeEvent(
  sessionId: string,
  type: EventType,
  payload: Record<string, unknown> = {},
  stepId?: string,
): LabEvent {
  return { id: newId(), sessionId, type, stepId, payload, clientTs: Date.now() }
}

/**
 * A self-correction is a failed check followed by a correct check on the same step
 * with no hint shown in between.
 */
export function detectSelfCorrection(stepEvents: readonly LabEvent[]): boolean {
  let failedSinceHint = false
  for (const e of stepEvents) {
    if (e.type === 'hint_used') failedSinceHint = false
    if (e.type === 'check_attempt') {
      if (e.payload.result === 'not_yet') failedSinceHint = true
      else if (e.payload.result === 'correct') return failedSinceHint
    }
  }
  return false
}
