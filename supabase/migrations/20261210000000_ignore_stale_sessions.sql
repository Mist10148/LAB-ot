-- B-114: a replayed upload must not roll a session back.
-- The service worker's Background Sync queue replays failed session upserts later, and
-- the page's own outbox may already have sent a newer row by then. Rows carry the
-- device's `updated_at`, so an update from a group that is older than the stored row is
-- kept out (the stored row wins). Teachers and the service role are not affected.
create or replace function public.ignore_stale_session()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or public.jwt_role() = 'teacher' then
    return new;
  end if;
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;
drop trigger if exists sessions_ignore_stale on public.sessions;
-- Runs after sessions_guard_score (triggers fire in name order).
create trigger sessions_ignore_stale before update on public.sessions
  for each row execute function public.ignore_stale_session();
