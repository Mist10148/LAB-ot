-- Learner accounts (docs/plans/student-accounts.md §6, P8-102). Run with `supabase test db`.
-- A learner sees only its own progress; a teacher never sees a learner's solo work or the
-- learners table; a learner cannot read classes or become a teacher, and may join a class.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- ---------------------------------------------------------------- fixtures (as superuser)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'teacher-c@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'learner-one@test.local'),
  ('00000000-0000-0000-0000-0000000000c4', 'learner-two@test.local');

insert into public.teachers (id, display_name) values ('00000000-0000-0000-0000-0000000000c1', 'C');
insert into public.classes (id, teacher_id, name, join_code) values
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000c1', '8-C', 'CCCCCC');
insert into public.learners (id, display_name) values
  ('00000000-0000-0000-0000-0000000000c3', 'Bituin'),
  ('00000000-0000-0000-0000-0000000000c4', null);

-- Each learner has one solo session (no class) with one event.
insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at) values
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c3', null,
   'red-cabbage-ph', 'improvised', 'Bituin', 'completed', now(), now()),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c4', null,
   'red-cabbage-ph', 'virtual', '', 'completed', now(), now());
insert into public.events (id, session_id, type, payload, client_ts) values
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003', 'session_completed', '{}', now()),
  ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004', 'session_completed', '{}', now());

create or replace function pg_temp.act_as(uid uuid, role text, class uuid, anon boolean)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'role', 'authenticated', 'user_role', role,
    'class_id', class, 'is_anonymous', anon)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- ---------------------------------------------------------------- the hook
select is(
  public.custom_access_token_hook(jsonb_build_object(
    'user_id', '00000000-0000-0000-0000-0000000000c3', 'claims', '{}'::jsonb)) -> 'claims' ->> 'user_role',
  'learner', 'the access-token hook gives a learner the learner role');
select is(
  public.custom_access_token_hook(jsonb_build_object(
    'user_id', '00000000-0000-0000-0000-0000000000c1', 'claims', '{}'::jsonb)) -> 'claims' ->> 'user_role',
  'teacher', 'a teacher is still a teacher');

-- ---------------------------------------------------------------- learner one
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3', 'learner', null, false);

select is((select count(*) from public.sessions)::int, 1, 'a learner sees only its own sessions');
select is((select count(*) from public.events)::int, 1, 'a learner sees only its own events');
select is((select count(*) from public.learners)::int, 1, 'a learner sees only its own learner row');
select is((select count(*) from public.classes)::int, 0, 'a learner cannot read classes');

select lives_ok(
  $$ insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at)
     values ('30000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000c3', null,
             'loose:game:dye', 'virtual', '', 'in_progress', now(), now()) $$,
  'a learner uploads its own solo session');

select throws_ok(
  $$ insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-00000000000c',
             'red-cabbage-ph', 'virtual', 'x', 'in_progress', now(), now()) $$,
  '42501', null, 'a learner cannot write into a class it has not joined');

select throws_ok(
  $$ insert into public.teachers (id, display_name) values ('00000000-0000-0000-0000-0000000000c3', 'me') $$,
  '42501', null, 'a learner cannot make itself a teacher');

select lives_ok(
  $$ insert into public.events (id, session_id, type, payload, client_ts)
     values (gen_random_uuid(), '30000000-0000-0000-0000-0000000000f3', 'quest_chosen',
             '{"week": "2026-W49", "id": "colour-detective"}', now()) $$,
  'a learner logs a quest choice on its own holder session');

select isnt(public.join_class('CCCCCC', 'Bituin'), null, 'a learner can join a class with its code');

-- ---------------------------------------------------------------- the teacher
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1', 'teacher', null, false);

select is((select count(*) from public.sessions where class_id is null)::int, 0,
  'a teacher cannot see any learner''s solo sessions');
select is((select count(*) from public.learners)::int, 0, 'a teacher cannot read the learners table');
select is(
  (select count(*) from public.events e
   join public.sessions s on s.id = e.session_id where s.class_id is null)::int, 0,
  'a teacher cannot read a learner''s solo events');

select * from finish();
rollback;
