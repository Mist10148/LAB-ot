-- Security and integrity fixes found in the December 2026 audit.
-- Spec: docs/DATA-MODEL.md §3–5, docs/PRIVACY-AND-SAFETY.md §5

-- ---------------------------------------------------------------- 1. access token hook can read its tables
-- The hook runs as supabase_auth_admin. RLS is on for teachers and groups, so without
-- these policies the hook saw no rows and every user became a 'group'.
create policy "auth admin reads teachers" on public.teachers
  for select to supabase_auth_admin using (true);
create policy "auth admin reads groups" on public.groups
  for select to supabase_auth_admin using (true);

alter function public.custom_access_token_hook(jsonb) set search_path = '';
alter function public.jwt_role() set search_path = '';

create or replace function public.jwt_is_anonymous() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

create or replace function public.jwt_class_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'class_id', '')::uuid
$$;

-- ---------------------------------------------------------------- 2. anonymous users can't become teachers
drop policy "teacher manages own profile" on public.teachers;
create policy "teacher reads own profile" on public.teachers
  for select using (id = auth.uid());
create policy "teacher updates own profile" on public.teachers
  for update using (id = auth.uid()) with check (id = auth.uid());
create policy "teacher deletes own profile" on public.teachers
  for delete using (id = auth.uid());
create policy "signed-in user creates teacher profile" on public.teachers
  for insert with check (id = auth.uid() and not public.jwt_is_anonymous());

-- ---------------------------------------------------------------- 3. join codes
-- Old default stripped ambiguous letters before upper(), so o/i/l came back as O/I/L.
create or replace function public.new_join_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  bytes bytea := extensions.gen_random_bytes(6);
  code text := '';
begin
  for i in 0..5 loop
    code := code || substr(alphabet, 1 + (get_byte(bytes, i) % length(alphabet)), 1);
  end loop;
  return code;
end;
$$;
alter table public.classes alter column join_code set default public.new_join_code();

-- Creates a class for the calling teacher, retrying on the (rare) join-code collision.
create or replace function public.create_class(p_name text, p_grade int default null)
returns public.classes
language plpgsql security invoker set search_path = '' as $$
declare
  v_row public.classes;
begin
  if public.jwt_is_anonymous() or not exists (select 1 from public.teachers t where t.id = auth.uid()) then
    raise exception 'only teachers can create classes' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'class name is required' using errcode = '22023';
  end if;
  for attempt in 1..5 loop
    begin
      insert into public.classes (teacher_id, name, grade_level, join_code)
      values (auth.uid(), left(trim(p_name), 60), p_grade, public.new_join_code())
      returning * into v_row;
      return v_row;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;
  return v_row;
end;
$$;
grant execute on function public.create_class(text, int) to authenticated;

-- ---------------------------------------------------------------- 4. join_class: validation + attempt limit
create table public.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  ts timestamptz not null default now()
);
create index join_attempts_user_ts_idx on public.join_attempts (user_id, ts desc);
alter table public.join_attempts enable row level security; -- no client access

create or replace function public.join_class(p_code text, p_group_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class uuid;
  v_name text := left(trim(coalesce(p_group_name, '')), 30);
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not public.jwt_is_anonymous() then
    raise exception 'groups join with an anonymous session' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'group name is required' using errcode = '22023';
  end if;
  -- Slow down code guessing: at most 10 failed tries per 10 minutes.
  if (select count(*) from public.join_attempts a
      where a.user_id = auth.uid() and a.ts > now() - interval '10 minutes') >= 10 then
    raise exception 'too many attempts, wait a few minutes' using errcode = '54000';
  end if;
  select c.id into v_class from public.classes c where c.join_code = upper(trim(p_code)) and c.join_open;
  if v_class is null then
    insert into public.join_attempts (user_id) values (auth.uid());
    raise exception 'invalid or closed class code' using errcode = 'P0002';
  end if;
  insert into public.groups (id, class_id, name)
  values (auth.uid(), v_class, v_name)
  on conflict (id) do update set class_id = excluded.class_id, name = excluded.name;
  return v_class;
end;
$$;

-- ---------------------------------------------------------------- 5. sessions belong to a real class
-- Teacher visibility used the free-text class_code from the device, so any group that
-- knew a code could appear on that teacher's dashboard. Now it is the class from the
-- group's JWT (set by join_class), checked on write.
alter table public.sessions add column class_id uuid references public.classes (id) on delete set null;
create index sessions_class_id_idx on public.sessions (class_id);
create index sessions_group_id_idx on public.sessions (group_id);
create index sessions_assignment_id_idx on public.sessions (assignment_id);

drop policy "group writes own sessions" on public.sessions;
drop policy "teacher reads sessions" on public.sessions;
drop policy "teacher reads events" on public.events;

create policy "group reads own sessions" on public.sessions
  for select using (group_id = auth.uid());
create policy "group inserts own sessions" on public.sessions
  for insert with check (
    group_id = auth.uid() and (class_id is null or class_id = public.jwt_class_id())
  );
-- No DELETE for groups: deleting a session would cascade away its event log.
create policy "group updates own sessions" on public.sessions
  for update using (group_id = auth.uid())
  with check (group_id = auth.uid() and (class_id is null or class_id = public.jwt_class_id()));

create policy "teacher reads class sessions" on public.sessions
  for select using (
    public.jwt_role() = 'teacher'
    and class_id in (select c.id from public.classes c where c.teacher_id = auth.uid())
  );
-- Teachers may adjust scores (ASSESSMENT §2.6).
create policy "teacher updates class sessions" on public.sessions
  for update using (
    public.jwt_role() = 'teacher'
    and class_id in (select c.id from public.classes c where c.teacher_id = auth.uid())
  );

create policy "teacher reads class events" on public.events
  for select using (
    public.jwt_role() = 'teacher'
    and session_id in (
      select s.id from public.sessions s
      join public.classes c on c.id = s.class_id
      where c.teacher_id = auth.uid()
    )
  );

create policy "teacher removes class groups" on public.groups
  for delete using (class_id in (select c.id from public.classes c where c.teacher_id = auth.uid()));

-- A completed session's score is frozen for the group: it can't be rewritten later
-- (e.g. to forge stars for a class goal). Teachers can still adjust it.
create or replace function public.guard_session_score() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.jwt_role() <> 'teacher' then
    if old.status = 'completed' then
      new.score := old.score;
      new.status := old.status;
      new.completed_at := old.completed_at;
    elsif new.status <> 'completed' then
      new.score := null; -- scores only arrive with completion
    end if;
  end if;
  return new;
end;
$$;
create trigger sessions_guard_score before update on public.sessions
  for each row execute function public.guard_session_score();

-- ---------------------------------------------------------------- 6. constraints and indexes
alter table public.events add constraint events_type_check check (type in (
  'session_started', 'material_detected', 'gap_filled', 'prediction_made', 'prediction_result',
  'safety_ack', 'safety_violation', 'check_attempt', 'self_correction', 'hint_used', 'step_completed',
  'observation_recorded', 'reflection_answered', 'session_completed', 'ai_reported',
  'badge_earned', 'challenge_started', 'challenge_fixed', 'role_passed'
)) not valid;
create index events_session_ts_idx on public.events (session_id, client_ts);

alter table public.assignments add constraint assignments_modes_check
  check (cardinality(allowed_modes) > 0 and allowed_modes <@ array['full_kit', 'improvised', 'virtual']::text[]);

create index classes_teacher_idx on public.classes (teacher_id);
create index groups_class_idx on public.groups (class_id);
create index assignments_class_idx on public.assignments (class_id);
create index class_goals_class_idx on public.class_goals (class_id);

-- ---------------------------------------------------------------- 7. class goals (P7-11)
alter table public.class_goals
  add column starts_on date not null default current_date,
  add column ends_on date,
  add column created_at timestamptz not null default now();
alter table public.class_goals drop constraint class_goals_metric_check;
alter table public.class_goals add constraint class_goals_metric_check
  check (metric in ('safety_stars', 'process_stars', 'lessons_completed'));

create policy "group reads own class goals" on public.class_goals
  for select using (class_id = public.jwt_class_id());

-- Shared progress for one goal. Groups can't read each other's sessions, so the sum is
-- computed here; it returns a single number and never any group's details.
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
    when 'safety_stars' then count(*) filter (where s.score -> 'stars' ? 'safety')
    else coalesce(sum(jsonb_array_length(coalesce(s.score -> 'stars', '[]'::jsonb))), 0)
  end::int into v
  from public.sessions s
  where s.class_id = g.class_id
    and s.status = 'completed'
    and s.completed_at::date >= g.starts_on
    and (g.ends_on is null or s.completed_at::date <= g.ends_on);
  return coalesce(v, 0);
end;
$$;
grant execute on function public.class_goal_progress(uuid) to authenticated;

-- ---------------------------------------------------------------- 8. AI usage retention (30 days, DATA-MODEL §9)
create or replace function public.purge_old_ai_usage() returns void
language sql security definer set search_path = '' as $$
  delete from public.ai_usage where ts < now() - interval '30 days';
  delete from public.join_attempts where ts < now() - interval '1 day';
$$;
revoke execute on function public.purge_old_ai_usage() from public, anon, authenticated;
-- Schedule daily with pg_cron where available:
--   select cron.schedule('purge-ai-usage', '17 3 * * *', 'select public.purge_old_ai_usage()');
