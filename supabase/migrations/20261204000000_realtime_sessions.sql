-- Live teacher dashboard (P6-10): stream session changes over Supabase Realtime.
-- Realtime applies the same RLS as selects, so a teacher only receives rows for
-- their own classes ("teacher reads class sessions").
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sessions'
     ) then
    alter publication supabase_realtime add table public.sessions;
  end if;
end
$$;
