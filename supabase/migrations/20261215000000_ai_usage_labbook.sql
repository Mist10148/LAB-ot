-- The Lab Book assistant (P8-308) counts its requests as their own kind, so the tutor's
-- escalation check (kind = 'tutor') never counts them as hints. Rows stay counters only.

alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage
  add constraint ai_usage_kind_check
    check (kind in ('tutor', 'pick', 'second_opinion', 'paper_setup', 'labbook'));

comment on column public.ai_usage.kind is 'Request kind: tutor (hints and chat), pick (Finder), second_opinion, paper_setup or labbook (Lab Book assistant).';
