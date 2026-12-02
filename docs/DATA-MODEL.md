# Data Model and Access Policies

This document describes what Sinag Lab stores, where it is stored, who can access it, and how offline data syncs.

> Related: [ARCHITECTURE §7–8](ARCHITECTURE.md#7-offline-strategy) · [ASSESSMENT](ASSESSMENT.md) · [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md)

---

## 1. Principles

1. **Minimum data.** We store groups (a group name plus a class code), not individual student profiles. No student names are required.
2. **Local first.** Everything a group does is written to the device (IndexedDB) first and synced later.
3. **Least privilege.** Row Level Security (RLS) on every table. A group sees only its own data. A teacher sees only their own classes.
4. **No images in the database.** Camera frames are not stored. The only exception is optional evidence photos for `self_report` steps, which are kept in private storage and auto-deleted after 30 days.

## 2. Entity relationship

```mermaid
erDiagram
    TEACHERS ||--o{ CLASSES : owns
    CLASSES ||--o{ GROUPS : has
    CLASSES ||--o{ ASSIGNMENTS : has
    LESSONS ||--o{ ASSIGNMENTS : "assigned as"
    GROUPS ||--o{ SESSIONS : runs
    ASSIGNMENTS ||--o{ SESSIONS : "attempted in"
    SESSIONS ||--o{ EVENTS : logs
    SESSIONS ||--o| SCORES : "summarized by"
    CLASSES ||--o{ CLASS_GOALS : has
```

## 3. Tables (Postgres, Supabase)

> Implemented in [`supabase/migrations/`](../supabase/migrations/). Teacher visibility of sessions is resolved through `class_code` → `classes.join_code`.

### `teachers`
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | = `auth.users.id` |
| `display_name` | text | Shown on dashboard |
| `school_name` | text | Optional |
| `created_at` | timestamptz | default `now()` |

### `classes`
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `teacher_id` | uuid FK → teachers | |
| `name` | text | e.g. "Grade 7 – Sampaguita" |
| `grade_level` | int | |
| `join_code` | text unique | 6 characters, no ambiguous letters (e.g. `K7P2QX`) |
| `join_open` | boolean | Teacher can close joining |
| `created_at` | timestamptz | |

### `groups`
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | = anonymous `auth.users.id` of the group's device session |
| `class_id` | uuid FK → classes | |
| `name` | text | Group name chosen at join (e.g. "Grupo 3"); no personal names |
| `member_count` | int | Optional, no names |
| `created_at` | timestamptz | |

### `lessons`
| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | Lesson slug (`red-cabbage-ph`) |
| `version` | int | |
| `content` | jsonb | Full lesson JSON (see [LESSON-SPEC](LESSON-SPEC.md)) |
| `author_id` | uuid null | null = built-in |
| `published` | boolean | |

### `assignments`
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `class_id` | uuid FK | |
| `lesson_id` | text FK | |
| `allowed_modes` | text[] | e.g. `{full_kit,improvised,virtual}` |
| `ai_language` | text | `en` / `fil` / `hil` / `auto` |
| `hint_level` | text | `strict` / `balanced` / `supportive` |
| `allow_voice` | boolean | |
| `opens_at`, `closes_at` | timestamptz null | |

### `sessions`
One group's attempt at one assignment.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | Generated on the device |
| `group_id` | uuid FK | Defaults to `auth.uid()` (anonymous group session) |
| `assignment_id` | uuid FK null | Set when the lesson was assigned by a teacher |
| `class_code` | text null | Links the session to a class for teacher visibility |
| `lesson_id` | text | Lesson slug |
| `group_name` | text | Copied from the device (no personal names) |
| `mode` | text | Mode chosen |
| `status` | text | `in_progress` / `completed` / `abandoned` |
| `score` | jsonb null | Rubric result computed on the device (recomputed server-side later) |
| `current_step_id` | text | For the live dashboard |
| `flag` | text null | `stuck` / `safety` |
| `started_at`, `updated_at`, `completed_at` | timestamptz | |

### `events`
An append-only process log (see [ASSESSMENT §3](ASSESSMENT.md#3-events-we-record)).

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | **Client-generated**, so retries are idempotent |
| `session_id` | uuid FK | |
| `type` | text | e.g. `check_attempt`, `hint_used`, `prediction_made` |
| `step_id` | text | |
| `payload` | jsonb | Type-specific data (no images, no names) |
| `client_ts` | timestamptz | Device time |
| `server_ts` | timestamptz | default `now()` |

### `scores`
| Column | Type | Notes |
|--------|------|-------|
| `session_id` | uuid PK FK | |
| `criteria` | jsonb | Per-criterion points (rubric) |
| `total` | numeric | |
| `stars` | int | |
| `competencies` | jsonb | Competency → level |
| `computed_at` | timestamptz | |

### `class_goals` (stretch)
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `class_id` | uuid FK | |
| `title` | text | "Earn 100 safety stars" |
| `metric` | text | `safety_stars` / `lessons_completed` |
| `target` | int | |

### `ai_usage` (for rate limiting; no content stored)
| Column | Type | Notes |
|--------|------|-------|
| `group_id` | uuid | |
| `ts` | timestamptz | |
| `provider`, `model` | text | |
| `tokens_in`, `tokens_out` | int | |

## 4. Roles and authentication

| Role | How they sign in | JWT claim `user_role` |
|------|------------------|-----------------------|
| Teacher | Email + password or magic link | `teacher` |
| Group | Anonymous sign-in, then an RPC `join_class(code, group_name)` creates the `groups` row | `group` |

A **custom access token hook** (a Postgres function) adds `user_role` and, for groups, `class_id` to the JWT. Policies read these claims with `auth.jwt()` and do not query role tables. This avoids slow or recursive policies [R47][R48].

## 5. Row Level Security (examples)

```sql
-- Enable RLS everywhere
alter table classes  enable row level security;
alter table groups   enable row level security;
alter table sessions enable row level security;
alter table events   enable row level security;
alter table scores   enable row level security;

-- Teachers manage their own classes
create policy "teacher owns class" on classes
  for all using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

-- Groups read only their own group row
create policy "group reads self" on groups
  for select using (id = auth.uid());

-- Teachers read groups in their classes
create policy "teacher reads groups" on groups
  for select using (
    (auth.jwt() ->> 'user_role') = 'teacher'
    and class_id in (select id from classes where teacher_id = auth.uid())
  );

-- Groups write their own sessions and events
create policy "group writes own sessions" on sessions
  for all using (group_id = auth.uid()) with check (group_id = auth.uid());

create policy "group inserts own events" on events
  for insert with check (
    session_id in (select id from sessions where group_id = auth.uid())
  );

-- Teachers read sessions/events/scores for their classes
create policy "teacher reads sessions" on sessions
  for select using (
    (auth.jwt() ->> 'user_role') = 'teacher'
    and group_id in (
      select g.id from groups g join classes c on c.id = g.class_id
      where c.teacher_id = auth.uid()
    )
  );
```

Events are **insert-only** for groups (no update or delete), which keeps the process log honest.

## 6. Local storage (device, Dexie)

```ts
db.version(1).stores({
  lessons:  'id, version',               // cached lesson JSON
  sessions: 'id, assignmentId, status',  // local copy of the session
  events:   'id, sessionId, type',       // all events (local history)
  outbox:   'id, table, createdAt',      // pending writes to Supabase
  settings: 'key'                        // language, class code, group id
});
```

## 7. Sync protocol

1. Every write goes to the local table **and** to `outbox` in one Dexie transaction.
2. The sync worker flushes `outbox` when:
   - the `online` event fires,
   - the app regains focus,
   - Background Sync fires (Chromium), or
   - every 30 s while online.
3. Each item is **upserted** using its client UUID, so sending it twice does no harm.
4. On success the item is removed from `outbox`. On failure it is retried with exponential backoff.
5. Scores are recomputed on the device for instant feedback, and **recomputed by the server** (SQL function or Edge Function) from events. The teacher's dashboard uses the server values.

## 8. Exports

- **CSV export** per class and assignment: group name, mode, completion, rubric criteria, total, stars, and competency levels.
- Teachers can delete a class, which **cascades** to its groups, sessions, events, and scores.

## 9. Retention

| Data | Retention |
|------|-----------|
| Events, scores | End of school year, or until the teacher deletes the class |
| Evidence photos (if used) | 30 days |
| AI usage counters | 30 days |
| AI conversation | The student's **question text** is stored in the `hint_used` event so teachers can spot misconceptions. Full AI replies stay on the device for the session only, and images are never stored |
