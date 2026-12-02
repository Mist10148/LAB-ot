-- Sinag Lab initial schema. Spec: docs/DATA-MODEL.md
-- Groups are anonymous auth users (no student names). Teachers sign in with email.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- teachers
create table public.teachers (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  school_name text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- classes
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  name text not null,
  grade_level int check (grade_level between 1 and 12),
  -- 6 chars, no ambiguous letters (0/O, 1/I/L)
  join_code text not null unique default upper(substr(translate(encode(gen_random_bytes(8), 'base64'), '+/=0O1IL', ''), 1, 6)),
  join_open boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- groups
create table public.groups (
  id uuid primary key references auth.users (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  member_count int check (member_count between 1 and 10),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- lessons & assignments
create table public.lessons (
  id text primary key,
  version int not null,
  content jsonb not null,
  author_id uuid references public.teachers (id) on delete set null,
  published boolean not null default false
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  lesson_id text not null,
  allowed_modes text[] not null default '{full_kit,improvised,virtual}',
  ai_language text not null default 'auto' check (ai_language in ('en', 'fil', 'hil', 'auto')),
  hint_level text not null default 'balanced' check (hint_level in ('strict', 'balanced', 'supportive')),
  allow_voice boolean not null default true,
  opens_at timestamptz,
  closes_at timestamptz
);

-- ---------------------------------------------------------------- sessions & events
create table public.sessions (
  id uuid primary key, -- generated on the device
  group_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assignment_id uuid references public.assignments (id) on delete set null,
  class_code text,
  lesson_id text not null,
  mode text not null check (mode in ('full_kit', 'improvised', 'virtual')),
  group_name text not null,
  status text not null check (status in ('in_progress', 'completed', 'abandoned')),
  current_step_id text,
  flag text check (flag in ('stuck', 'safety')),
  started_at timestamptz not null,
  updated_at timestamptz not null,
  completed_at timestamptz,
  score jsonb
);
create index sessions_class_code_idx on public.sessions (class_code);

create table public.events (
  id uuid primary key, -- client-generated -> idempotent upserts
  session_id uuid not null references public.sessions (id) on delete cascade,
  type text not null,
  step_id text,
  payload jsonb not null default '{}',
  client_ts timestamptz not null,
  server_ts timestamptz not null default now()
);
create index events_session_idx on public.events (session_id);

-- ---------------------------------------------------------------- class goals & AI usage
create table public.class_goals (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null,
  metric text not null check (metric in ('safety_stars', 'lessons_completed')),
  target int not null check (target > 0)
);

-- Rate limiting only. No prompt or reply content is stored.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  group_id uuid not null,
  ts timestamptz not null default now(),
  provider text not null,
  model text not null,
  tokens_in int,
  tokens_out int
);
create index ai_usage_group_ts_idx on public.ai_usage (group_id, ts desc);

-- Realtime for the live dashboard
alter publication supabase_realtime add table public.sessions;
