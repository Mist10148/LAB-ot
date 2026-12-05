-- Solo mode usage rows (docs/AI-LAB-GUIDE.md §9, DATA-MODEL ai_usage). Run against a local
-- stack: `supabase test db`. The Edge Function writes these rows with the service role;
-- no signed-in device may read or write them, solo or not.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select has_column('public', 'ai_usage', 'caller', 'ai_usage records who called');
select col_default_is('public', 'ai_usage', 'caller', 'group'::text, 'old rows and class calls count as group');
select has_column('public', 'ai_usage', 'ip_hash', 'ai_usage has a network hash for solo calls');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', null);

select lives_ok(
  $$ insert into public.ai_usage (group_id, provider, model, caller, ip_hash)
     values ('00000000-0000-0000-0000-0000000000c1', 'gemini', 'm', 'solo',
             '0123456789abcdef0123456789abcdef') $$,
  'the service writes a solo row with a hashed network address');

select throws_ok(
  $$ insert into public.ai_usage (group_id, provider, model, caller) values
     ('00000000-0000-0000-0000-0000000000c1', 'gemini', 'm', 'stranger') $$,
  '23514', null, 'only group, teacher or solo callers');

select throws_ok(
  $$ insert into public.ai_usage (group_id, provider, model, caller, ip_hash) values
     ('00000000-0000-0000-0000-0000000000c1', 'gemini', 'm', 'solo', '203.0.113.7') $$,
  '23514', null, 'a raw address is refused: only the hash is stored');

-- A signed-in solo device (anonymous, no class).
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000c1', 'role', 'authenticated',
  'is_anonymous', true)::text, true);
set local role authenticated;

select is((select count(*) from public.ai_usage)::int, 0, 'a solo device cannot read usage rows');

select throws_ok(
  $$ insert into public.ai_usage (group_id, provider, model, caller) values
     ('00000000-0000-0000-0000-0000000000c1', 'gemini', 'm', 'solo') $$,
  '42501', null, 'a solo device cannot add usage rows (it could inflate its own limit)');

reset role;
set local role anon;
select is((select count(*) from public.ai_usage)::int, 0, 'nobody signed out can read usage rows');

select * from finish();
rollback;
