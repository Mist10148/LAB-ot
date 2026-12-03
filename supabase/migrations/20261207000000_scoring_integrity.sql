-- Scoring integrity (revision-2 audit).
--
-- 1. A group could add events to a session after the server had re-scored it and then ask
--    for a fresh score. Once the server (or a teacher) has scored a session, its process
--    log is closed: groups can no longer insert events into it. The app only asks for a
--    server score after every event of the session has been uploaded.
-- 2. The `lessons_completed` class goal counted any session a group marked completed. It
--    now counts only sessions the server re-scored (or a teacher scored), like the star
--    goals already did.

drop policy if exists "group inserts own events" on public.events;
create policy "group inserts own events" on public.events
  for insert with check (
    session_id in (
      select id from public.sessions
      where group_id = auth.uid()
        and coalesce(score_source, '') not in ('server', 'teacher')
    )
  );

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
  -- Every metric only counts sessions whose score the server recomputed from the events
  -- (or a teacher set), so a forged client row can't fill the class lantern.
  select case g.metric
    when 'lessons_completed' then count(*)
    when 'safety_stars' then count(*) filter (where s.score -> 'stars' ? 'safety')
    else coalesce(sum(jsonb_array_length(coalesce(s.score -> 'stars', '[]'::jsonb))), 0)
  end::int into v
  from public.sessions s
  where s.class_id = g.class_id
    and s.status = 'completed'
    and s.score_source in ('server', 'teacher')
    and (s.completed_at at time zone 'Asia/Manila')::date >= g.starts_on
    and (g.ends_on is null or (s.completed_at at time zone 'Asia/Manila')::date <= g.ends_on);
  return coalesce(v, 0);
end;
$$;
grant execute on function public.class_goal_progress(uuid) to authenticated;
