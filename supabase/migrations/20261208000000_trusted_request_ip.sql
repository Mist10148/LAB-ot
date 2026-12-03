-- The per-network join-code limit read the FIRST X-Forwarded-For hop, which the client
-- writes itself: sending a made-up header skipped the limit. Prefer the address the edge
-- proxy sets (cf-connecting-ip / x-real-ip), otherwise the LAST hop, which our own proxy
-- appended.
create or replace function public.request_ip() returns text
language sql stable set search_path = '' as $$
  with h as (select coalesce(current_setting('request.headers', true), '{}')::json as j)
  select coalesce(
    nullif(trim(h.j ->> 'cf-connecting-ip'), ''),
    nullif(trim(h.j ->> 'x-real-ip'), ''),
    nullif(trim((regexp_split_to_array(coalesce(h.j ->> 'x-forwarded-for', ''), '\s*,\s*'))[
      array_length(regexp_split_to_array(coalesce(h.j ->> 'x-forwarded-for', ''), '\s*,\s*'), 1)
    ]), '')
  )
  from h
$$;
