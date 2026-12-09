-- Class settings for the Teacher area (P8-323): whether the class may use the AI Lab Guide
-- and the Lab Book assistant, and the hint level new assignments start from. Until now
-- these lived only per assignment or per device. The existing teacher-owns-class policies
-- cover reading and changing them; groups never update classes.

alter table public.classes
  add column ai_enabled boolean not null default true,
  add column default_hint_level text not null default 'balanced'
    constraint classes_default_hint_level_check
      check (default_hint_level in ('strict', 'balanced', 'supportive'));

comment on column public.classes.ai_enabled is 'Off: the ai-teacher function refuses this class''s groups (ai_off).';
comment on column public.classes.default_hint_level is 'The hint level a new assignment starts from.';
