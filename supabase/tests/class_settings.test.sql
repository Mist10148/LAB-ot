-- Class settings (P8-323): AI on or off and the default hint level, per class. Run against a
-- local stack: `supabase test db`. Only the class's own teacher may change them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select has_column('public', 'classes', 'ai_enabled', 'classes say whether the AI may be used');
select col_default_is('public', 'classes', 'ai_enabled', 'true', 'AI is on unless the teacher turns it off');
select col_default_is('public', 'classes', 'default_hint_level', 'balanced'::text, 'new assignments start balanced');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'teacher-d@test.local'),
  ('00000000-0000-0000-0000-0000000000e1', 'teacher-e@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', null);
insert into public.teachers (id, display_name) values
  ('00000000-0000-0000-0000-0000000000d1', 'D'),
  ('00000000-0000-0000-0000-0000000000e1', 'E');
insert into public.classes (id, teacher_id, name, join_code) values
  ('10000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000d1', '8-D', 'DDDDDD'),
  ('10000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000e1', '8-E', 'EEEEEE');
insert into public.groups (id, class_id, name) values
  ('00000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d0', 'Grupo D');

select throws_ok(
  $$ update public.classes set default_hint_level = 'anything' where id = '10000000-0000-0000-0000-0000000000d0' $$,
  '23514', null, 'only the three hint levels');

create or replace function pg_temp.act_as(uid uuid, role text, class uuid, anon boolean)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'role', 'authenticated', 'user_role', role,
    'class_id', class, 'is_anonymous', anon)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- ---------------------------------------------------------------- teacher D
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1', 'teacher', null, false);

select is(
  (with u as (update public.classes set ai_enabled = false, default_hint_level = 'strict'
              where id = '10000000-0000-0000-0000-0000000000d0' returning 1)
   select count(*) from u)::int, 1, 'a teacher changes their own class''s settings');
select is(
  (with u as (update public.classes set ai_enabled = false
              where id = '10000000-0000-0000-0000-0000000000e0' returning 1)
   select count(*) from u)::int, 0, 'a teacher cannot change another teacher''s class');

-- ---------------------------------------------------------------- group D
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2', 'group', '10000000-0000-0000-0000-0000000000d0', true);

select is(
  (with u as (update public.classes set ai_enabled = true
              where id = '10000000-0000-0000-0000-0000000000d0' returning 1)
   select count(*) from u)::int, 0, 'a group cannot turn its class''s AI back on');

reset role;
select is((select ai_enabled from public.classes where id = '10000000-0000-0000-0000-0000000000d0'),
  false, 'the teacher''s choice stands');
select is((select ai_enabled from public.classes where id = '10000000-0000-0000-0000-0000000000e0'),
  true, 'the other class is untouched');

select * from finish();
rollback;
