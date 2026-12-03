-- Challenge Mode event types (ASSESSMENT §7). The app's EventType list and this check
-- were out of step: 'minigame_played' was missing here. Mini-games and the weekly kit
-- are kept on the device today, but a later sync must not be rejected. 'role_passed'
-- and 'prediction_result' were never sent; old rows (if any) stay valid because the
-- constraint is added NOT VALID, like the one it replaces.
alter table public.events drop constraint if exists events_type_check;
alter table public.events add constraint events_type_check check (type in (
  'session_started', 'material_detected', 'gap_filled', 'prediction_made',
  'safety_ack', 'safety_violation', 'check_attempt', 'self_correction', 'hint_used', 'step_completed',
  'observation_recorded', 'reflection_answered', 'session_completed', 'ai_reported',
  'challenge_started', 'challenge_fixed', 'minigame_played', 'kit_challenge_solved'
)) not valid;
