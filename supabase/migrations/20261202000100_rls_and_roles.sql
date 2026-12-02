-- Roles in the JWT + Row Level Security. Spec: docs/DATA-MODEL.md §4–5

-- ---------------------------------------------------------------- custom access token hook
-- Adds `user_role` ('teacher' | 'group') and, for groups, `class_id` to the JWT.
-- Enable it in Dashboard -> Authentication -> Hooks -> Custom Access Token.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  claims jsonb := event -> 'claims';
  uid uuid := (event ->> 'user_id')::uuid;
  v_class uuid;
begin
  if exists (select 1 from public.teachers t where t.id = uid) then
    claims := jsonb_set(claims, '{user_role}', '"teacher"');
  else
    claims := jsonb_set(claims, '{user_role}', '"group"');
    select g.class_id into v_class from public.groups g where g.id = uid;
    if v_class is not null then
      claims := jsonb_set(claims, '{class_id}', to_jsonb(v_class));
    end if;
  end if;
  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;
grant select on public.teachers, public.groups to supabase_auth_admin;

create or replace function public.jwt_role() returns text
language sql stable as $$ select coalesce(auth.jwt() ->> 'user_role', '') $$;

-- ---------------------------------------------------------------- join_class RPC
-- Called by an (anonymous) group session: join_class('K7P2QX', 'Grupo 3').
create or replace function public.join_class(p_code text, p_group_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_class uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select id into v_class from classes where join_code = upper(p_code) and join_open;
  if v_class is null then
    raise exception 'invalid or closed class code';
  end if;
  insert into groups (id, class_id, name)
  values (auth.uid(), v_class, left(trim(p_group_name), 30))
  on conflict (id) do update set class_id = excluded.class_id, name = excluded.name;
  return v_class;
end;
$$;
grant execute on function public.join_class(text, text) to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.teachers enable row level security;
alter table public.classes enable row level security;
alter table public.groups enable row level security;
alter table public.lessons enable row level security;
alter table public.assignments enable row level security;
alter table public.sessions enable row level security;
alter table public.events enable row level security;
alter table public.class_goals enable row level security;
alter table public.ai_usage enable row level security;

-- Teachers
create policy "teacher manages own profile" on public.teachers
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "teacher owns class" on public.classes
  for all using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

create policy "teacher manages assignments" on public.assignments
  for all using (class_id in (select id from public.classes where teacher_id = auth.uid()))
  with check (class_id in (select id from public.classes where teacher_id = auth.uid()));

create policy "teacher manages goals" on public.class_goals
  for all using (class_id in (select id from public.classes where teacher_id = auth.uid()))
  with check (class_id in (select id from public.classes where teacher_id = auth.uid()));

create policy "teacher reads groups" on public.groups
  for select using (
    public.jwt_role() = 'teacher'
    and class_id in (select id from public.classes where teacher_id = auth.uid())
  );

create policy "teacher reads sessions" on public.sessions
  for select using (
    public.jwt_role() = 'teacher'
    and class_code in (select join_code from public.classes where teacher_id = auth.uid())
  );

create policy "teacher reads events" on public.events
  for select using (
    public.jwt_role() = 'teacher'
    and session_id in (
      select s.id from public.sessions s
      join public.classes c on c.join_code = s.class_code
      where c.teacher_id = auth.uid()
    )
  );

-- Groups
create policy "group reads self" on public.groups
  for select using (id = auth.uid());

create policy "group reads own class assignments" on public.assignments
  for select using (class_id = (auth.jwt() ->> 'class_id')::uuid);

create policy "group writes own sessions" on public.sessions
  for all using (group_id = auth.uid()) with check (group_id = auth.uid());

-- Events are insert-only for groups (keeps the process log honest).
create policy "group inserts own events" on public.events
  for insert with check (session_id in (select id from public.sessions where group_id = auth.uid()));

create policy "group reads own events" on public.events
  for select using (session_id in (select id from public.sessions where group_id = auth.uid()));

-- Lessons: published ones are readable by everyone signed in; authors manage their own.
create policy "read published lessons" on public.lessons
  for select using (published or author_id = auth.uid());
create policy "author manages lessons" on public.lessons
  for all using (author_id = auth.uid()) with check (author_id = auth.uid());

-- ai_usage: no client access (service role only, from the Edge Function).
