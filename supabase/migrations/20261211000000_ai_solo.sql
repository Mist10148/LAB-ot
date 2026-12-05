-- Solo mode for the AI Lab Guide (docs/AI-LAB-GUIDE.md §9): devices with no class may ask
-- the live guide under stricter limits, counted per device, per network and for the whole
-- service. Each usage row now says who called and, for solo callers, a salted hash of the
-- network address (never the address itself). Rows are still token estimates only, never
-- content, and the existing 30-day purge (purge_old_ai_usage) removes them.

alter table public.ai_usage
  add column caller text not null default 'group'
    constraint ai_usage_caller_check check (caller in ('group', 'teacher', 'solo')),
  add column ip_hash text
    constraint ai_usage_ip_hash_check check (ip_hash is null or ip_hash ~ '^[0-9a-f]{32}$');

-- The solo counts: per network address per day, and for the whole service per day.
create index ai_usage_ip_ts_idx on public.ai_usage (ip_hash, ts desc) where ip_hash is not null;
create index ai_usage_caller_ts_idx on public.ai_usage (caller, ts desc);

comment on column public.ai_usage.caller is 'Who called: a class group, a teacher, or a solo device (no class).';
comment on column public.ai_usage.ip_hash is 'Solo calls only: salted SHA-256 of the network address (first 16 bytes, hex), for the daily network cap.';
