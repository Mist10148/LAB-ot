-- Optional learner accounts (docs/plans/student-accounts.md, P8-101).
-- A learner is a student or other learner who upgraded their anonymous user to an email
-- and password, only to keep and restore their own progress. They get user_role 'learner'.
-- Their sessions and events use the existing "own rows" policies (group_id = auth.uid()),
-- and teachers read by class only, so a learner's solo rows stay private.

-- ---------------------------------------------------------------- learners
create table public.learners (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Optional, never a full name (the app warns, as for group names). Teachers never read it.
  display_name text check (display_name is null or char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now()
);
alter table public.learners enable row level security;

-- Only a confirmed (non-anonymous) user makes, reads or deletes its own learner row.
create policy "learner creates own row" on public.learners
  for insert with check (id = auth.uid() and not public.jwt_is_anonymous());
create policy "learner reads own row" on public.learners
  for select using (id = auth.uid());
create policy "learner updates own row" on public.learners
  for update using (id = auth.uid()) with check (id = auth.uid());
create policy "learner deletes own row" on public.learners
  for delete using (id = auth.uid());
-- The access-token hook reads it as supabase_auth_admin.
create policy "auth admin reads learners" on public.learners
  for select to supabase_auth_admin using (true);
grant select on public.learners to supabase_auth_admin;

-- ---------------------------------------------------------------- the hook knows learners
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims jsonb := event -> 'claims';
  uid uuid := (event ->> 'user_id')::uuid;
  v_class uuid;
begin
  if exists (select 1 from public.teachers t where t.id = uid) then
    claims := jsonb_set(claims, '{user_role}', '"teacher"');
  else
    if exists (select 1 from public.learners l where l.id = uid) then
      claims := jsonb_set(claims, '{user_role}', '"learner"');
    else
      claims := jsonb_set(claims, '{user_role}', '"group"');
    end if;
    -- A learner who joined a class with a code is that class's group too.
    select g.class_id into v_class from public.groups g where g.id = uid;
    if v_class is not null then
      claims := jsonb_set(claims, '{class_id}', to_jsonb(v_class));
    end if;
  end if;
  return jsonb_set(event, '{claims}', claims);
end;
$$;

-- ---------------------------------------------------------------- a learner is no teacher
drop policy "signed-in user creates teacher profile" on public.teachers;
create policy "signed-in user creates teacher profile" on public.teachers
  for insert with check (
    id = auth.uid()
    and not public.jwt_is_anonymous()
    and not exists (select 1 from public.learners l where l.id = auth.uid())
  );

-- ---------------------------------------------------------------- learners may join a class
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
  -- Groups join anonymously; a learner account may join with its own user.
  if not public.jwt_is_anonymous()
     and not exists (select 1 from public.learners l where l.id = auth.uid()) then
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

-- ---------------------------------------------------------------- quest choices sync too
alter table public.events drop constraint if exists events_type_check;
alter table public.events add constraint events_type_check check (type in (
  'session_started', 'material_detected', 'gap_filled', 'prediction_made',
  'safety_ack', 'safety_violation', 'check_attempt', 'self_correction', 'hint_used', 'step_completed',
  'observation_recorded', 'reflection_answered', 'session_completed', 'ai_reported',
  'challenge_started', 'challenge_fixed', 'minigame_played', 'kit_challenge_solved',
  'sandbox_explored', 'sandbox_found', 'quest_chosen'
)) not valid;
