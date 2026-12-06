-- Sandbox mode (docs/plans/sandbox-mode.md §8, P8-74). Two event types: what a group
-- explored in free play and which experiment the guide recognised. Sandbox sessions use
-- lesson_id 'sandbox' and an existing mode, so the sessions table is unchanged; the
-- scorer skips them like custom lessons (no server lesson to score against).
alter table public.events drop constraint if exists events_type_check;
alter table public.events add constraint events_type_check check (type in (
  'session_started', 'material_detected', 'gap_filled', 'prediction_made',
  'safety_ack', 'safety_violation', 'check_attempt', 'self_correction', 'hint_used', 'step_completed',
  'observation_recorded', 'reflection_answered', 'session_completed', 'ai_reported',
  'challenge_started', 'challenge_fixed', 'minigame_played', 'kit_challenge_solved',
  'sandbox_explored', 'sandbox_found'
)) not valid;
