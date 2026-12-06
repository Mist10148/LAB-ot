-- Which kind of AI request a usage row counts (B-155). The tutor's escalation check asks
-- "did this group really ask for hints recently?"; Finder picks, second opinions and Paper
-- Mode setups are not hints and must not back up that claim. Rows stay counters only.

alter table public.ai_usage
  add column kind text not null default 'tutor'
    constraint ai_usage_kind_check check (kind in ('tutor', 'pick', 'second_opinion', 'paper_setup'));

comment on column public.ai_usage.kind is 'Request kind: tutor (hints and chat), pick (Finder), second_opinion or paper_setup.';
