/**
 * Process events recorded during a lesson. Spec: docs/ASSESSMENT.md §3
 */

export type EventType =
  | 'session_started'
  | 'material_detected'
  | 'gap_filled'
  | 'prediction_made'
  | 'safety_ack'
  | 'safety_violation'
  | 'check_attempt'
  | 'self_correction'
  | 'hint_used'
  | 'step_completed'
  | 'observation_recorded'
  | 'reflection_answered'
  | 'session_completed'
  | 'ai_reported'
  | 'challenge_started'
  | 'challenge_fixed'
  | 'minigame_played'
  | 'kit_challenge_solved'
  /** Sandbox mode (P8-74): a material explored, an experiment the guide recognised. */
  | 'sandbox_explored'
  | 'sandbox_found'
  /** A weekly quest accepted or dropped (P8-106), so a learner's account can restore it. */
  | 'quest_chosen'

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

/**
 * RFC 4122 v4 UUID. `crypto.randomUUID` only exists in secure contexts (HTTPS or
 * localhost), so on plain-HTTP LAN testing we build one from `getRandomValues`,
 * which the server's `uuid` columns accept.
 */
export function newId(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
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
