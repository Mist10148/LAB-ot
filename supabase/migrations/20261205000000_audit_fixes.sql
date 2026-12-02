-- Audit fixes (docs/BUGFIX-LOG.md §3).
--   1. join_class: the failed-attempt row was rolled back by the exception raised right
--      after it, so the guessing limit never triggered. Failures now return null.
--      A per-network limit is added because a new anonymous sign-in resets the
--      per-user count.
--   2. guard_session_score also runs before insert: a group could insert a completed
--      session with any score and stars.
--   3. class_goal_progress compares dates in Philippine time (UTC+8), not UTC, and star
--      goals count only server- or teacher-confirmed scores.
--   4. sessions.score_source records who computed a score (client / server / teacher)
--      so the server recompute (Edge Function score-session, P6-08) can be audited.

-- ---------------------------------------------------------------- 1. join_class
alter table public.join_attempts add column if not exists ip text;
create index if not exists join_attempts_ip_ts_idx on public.join_attempts (ip, ts desc);

-- The caller's network address as PostgREST passes it (first X-Forwarded-For hop).
create or replace function public.request_ip() returns text
language sql stable set search_path = '' as $$
  select nullif(trim(split_part(
    coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), '')
$$;

create or replace function public.join_class(p_code text, p_group_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class uuid;
  v_name text := left(trim(coalesce(p_group_name, '')), 30);
  v_ip text := public.request_ip();
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.jwt_is_anonymous() then
    raise exception 'groups join with an anonymous session' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'group name is required' using errcode = '22023';
  end if;
  -- Slow down code guessing: 10 failed tries per user and 40 per network in 10 minutes.
  if (select count(*) from public.join_attempts a
      where a.user_id = auth.uid() and a.ts > now() - interval '10 minutes') >= 10
     or (v_ip is not null and (select count(*) from public.join_attempts a
      where a.ip = v_ip and a.ts > now() - interval '10 minutes') >= 40) then
    raise exception 'too many attempts, wait a few minutes' using errcode = '54000';
  end if;
  select c.id into v_class from public.classes c where c.join_code = upper(trim(p_code)) and c.join_open;
  if v_class is null then
    -- No exception here: raising would roll back this row and the limit would never count.
    insert into public.join_attempts (user_id, ip) values (auth.uid(), v_ip);
    return null;
  end if;
  insert into public.groups (id, class_id, name)
  values (auth.uid(), v_class, v_name)
  on conflict (id) do update set class_id = excluded.class_id, name = excluded.name;
  return v_class;
end;
$$;
grant execute on function public.join_class(text, text) to authenticated;

-- ---------------------------------------------------------------- 2 + 4. score guard on insert and update
alter table public.sessions add column if not exists score_source text
  check (score_source in ('client', 'server', 'teacher'));

create or replace function public.guard_session_score() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- The service role (Edge Functions) and teachers may write scores freely.
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if public.jwt_role() = 'teacher' then
    if new.score is distinct from (case when tg_op = 'UPDATE' then old.score end) then
      new.score_source := 'teacher';
    end if;
    return new;
  end if;
  -- Groups: a score only arrives together with completion, is advisory (the server
  -- recomputes it from the events), and is frozen once the session is completed.
  if tg_op = 'UPDATE' and old.status = 'completed' then
    new.score := old.score;
    new.score_source := old.score_source;
    new.status := old.status;
    new.completed_at := old.completed_at;
  elsif new.status <> 'completed' then
    new.score := null;
    new.score_source := null;
  else
    new.score_source := 'client';
  end if;
  return new;
end;
$$;
drop trigger if exists sessions_guard_score on public.sessions;
create trigger sessions_guard_score before insert or update on public.sessions
  for each row execute function public.guard_session_score();

-- ---------------------------------------------------------------- 3. class goals in Philippine time
create or replace function public.class_goal_progress(p_goal uuid)
returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.class_goals;
  v int;
begin
  select * into g from public.class_goals where id = p_goal;
  if g.id is null then return 0; end if;
  if not (
    g.class_id = public.jwt_class_id()
    or exists (select 1 from public.classes c where c.id = g.class_id and c.teacher_id = auth.uid())
  ) then
    raise exception 'not your class' using errcode = '42501';
  end if;
  select case g.metric
    when 'lessons_completed' then count(*)
    -- Star goals only count scores the server recomputed (or a teacher set), so a
    -- forged client score can't fill the class lantern.
    when 'safety_stars' then count(*) filter (
      where s.score_source in ('server', 'teacher') and s.score -> 'stars' ? 'safety')
    else coalesce(sum(jsonb_array_length(coalesce(s.score -> 'stars', '[]'::jsonb)))
      filter (where s.score_source in ('server', 'teacher')), 0)
  end::int into v
  from public.sessions s
  where s.class_id = g.class_id
    and s.status = 'completed'
    and (s.completed_at at time zone 'Asia/Manila')::date >= g.starts_on
    and (g.ends_on is null or (s.completed_at at time zone 'Asia/Manila')::date <= g.ends_on);
  return coalesce(v, 0);
end;
$$;
grant execute on function public.class_goal_progress(uuid) to authenticated;
