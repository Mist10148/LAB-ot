-- Row Level Security tests (P8-10). Run against a local stack: `supabase test db`.
-- Two classes, each with a teacher and a group; checks that nobody can read or write
-- across classes. Spec: docs/DATA-MODEL.md, docs/PRIVACY-AND-SAFETY.md.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ---------------------------------------------------------------- fixtures (as superuser)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'teacher-a@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'teacher-b@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', null),
  ('00000000-0000-0000-0000-0000000000b2', null);

insert into public.teachers (id, display_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'A'),
  ('00000000-0000-0000-0000-0000000000b1', 'B');

insert into public.classes (id, teacher_id, name, join_code) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '7-A', 'AAAAAA'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', '7-B', 'BBBBBB');

insert into public.groups (id, class_id, name) values
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Grupo 1'),
  ('00000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-00000000000b', 'Grupo 2');

insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a',
   'red-cabbage-ph', 'virtual', 'Grupo 1', 'in_progress', now(), now()),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-00000000000b',
   'red-cabbage-ph', 'virtual', 'Grupo 2', 'in_progress', now(), now());

-- Act as a signed-in user with the claims the access-token hook would add.
create or replace function pg_temp.act_as(uid uuid, role text, class uuid, anon boolean)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'role', 'authenticated', 'user_role', role,
    'class_id', class, 'is_anonymous', anon)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- ---------------------------------------------------------------- group A
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', 'group', '10000000-0000-0000-0000-00000000000a', true);

select is((select count(*) from public.sessions)::int, 1, 'a group sees only its own sessions');
select is((select count(*) from public.groups)::int, 1, 'a group sees only itself');
select is((select count(*) from public.teachers)::int, 0, 'a group cannot read teacher profiles');

select throws_ok(
  $$ insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at)
     values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000b',
             'red-cabbage-ph', 'virtual', 'x', 'in_progress', now(), now()) $$,
  '42501', null, 'a group cannot write a session into another class');

select lives_ok(
  $$ insert into public.events (id, session_id, type, payload, client_ts)
     values (gen_random_uuid(), '20000000-0000-0000-0000-00000000000a', 'step_completed', '{}', now()) $$,
  'a group can log events on its own session');

select throws_ok(
  $$ insert into public.events (id, session_id, type, payload, client_ts)
     values (gen_random_uuid(), '20000000-0000-0000-0000-00000000000b', 'step_completed', '{}', now()) $$,
  '42501', null, 'a group cannot log events on another group''s session');

select throws_ok(
  $$ insert into public.teachers (id, display_name) values ('00000000-0000-0000-0000-0000000000a2', 'me') $$,
  '42501', null, 'an anonymous group cannot make itself a teacher');

-- Score guard (audit B-30): scores only arrive with completion and are marked as client scores.
insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at, score)
values ('20000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a2',
        '10000000-0000-0000-0000-00000000000a', 'red-cabbage-ph', 'virtual', 'Grupo 1', 'in_progress',
        now(), now(), '{"total": 100, "stars": ["safety"]}');
select is((select score from public.sessions where id = '20000000-0000-0000-0000-0000000000a3'), null,
  'a group cannot insert a score on an unfinished session');

insert into public.sessions (id, group_id, class_id, lesson_id, mode, group_name, status, started_at, updated_at, completed_at, score)
values ('20000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a2',
        '10000000-0000-0000-0000-00000000000a', 'red-cabbage-ph', 'virtual', 'Grupo 1', 'completed',
        now(), now(), now(), '{"total": 100, "stars": ["safety", "scientist"]}');
select is((select score_source from public.sessions where id = '20000000-0000-0000-0000-0000000000a4'), 'client',
  'a group''s own score is stored as an advisory client score');

-- Stale replays (B-114): an older upload does not roll the session back.
update public.sessions set current_step_id = 'step-3', updated_at = now() + interval '1 minute'
  where id = '20000000-0000-0000-0000-0000000000a3';
select is((select current_step_id from public.sessions where id = '20000000-0000-0000-0000-0000000000a3'),
  'step-3', 'a newer upload updates the session');
update public.sessions set current_step_id = 'step-1', updated_at = now() - interval '1 hour'
  where id = '20000000-0000-0000-0000-0000000000a3';
select is((select current_step_id from public.sessions where id = '20000000-0000-0000-0000-0000000000a3'),
  'step-3', 'an older replayed upload is ignored');

-- join_class (audit B-29): a wrong code returns null and the failed try is kept.
select is(public.join_class('ZZZZZZ', 'Grupo 1'), null, 'a wrong join code returns null');
reset role;
select is((select count(*) from public.join_attempts
           where user_id = '00000000-0000-0000-0000-0000000000a2')::int, 1,
  'a failed join attempt is recorded (not rolled back)');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', 'group', '10000000-0000-0000-0000-00000000000a', true);

-- Scoring integrity: once the server has re-scored a session, its event log is closed.
reset role;
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
update public.sessions set score_source = 'server'
  where id = '20000000-0000-0000-0000-0000000000a4';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', 'group', '10000000-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$ insert into public.events (id, session_id, type, payload, client_ts)
     values (gen_random_uuid(), '20000000-0000-0000-0000-0000000000a4', 'self_correction', '{}', now()) $$,
  '42501', null, 'a group cannot add events to a session the server already scored');

-- ---------------------------------------------------------------- teacher A
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'teacher', null, false);

select results_eq(
  'select id from public.sessions order by id',
  $$ values ('20000000-0000-0000-0000-00000000000a'::uuid),
            ('20000000-0000-0000-0000-0000000000a3'::uuid),
            ('20000000-0000-0000-0000-0000000000a4'::uuid) $$,
  'a teacher sees only sessions in their own classes');
select is((select count(*) from public.classes)::int, 1, 'a teacher sees only their own classes');
select is(
  (select count(*) from public.groups where class_id = '10000000-0000-0000-0000-00000000000b')::int, 0,
  'a teacher cannot see groups in another teacher''s class');

select * from finish();
rollback;
