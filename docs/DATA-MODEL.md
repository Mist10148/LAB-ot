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
| `class_id` | uuid FK null | The group's class when the session was created; teacher policies key on it, and a group can only write its own class (`class_id = jwt class_id`) |
| `class_code` | text null | Kept for display; not used for access |
| `lesson_id` | text | Lesson slug |
| `group_name` | text | Copied from the device (no personal names) |
| `mode` | text | Mode chosen |
| `status` | text | `in_progress` / `completed` / `abandoned` |
| `score` | jsonb null | Rubric result computed on the device. Only a teacher may change it after the first write (trigger `guard_session_score`); a server recompute is planned |
| `current_step_id` | text | For the live dashboard |
| `flag` | text null | `stuck` / `safety` |
| `started_at`, `updated_at`, `completed_at` | timestamptz | |

### `events`
An append-only process log (see [ASSESSMENT §3](ASSESSMENT.md#3-events-we-record)).

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | **Client-generated**, so retries are idempotent |
| `session_id` | uuid FK | |
| `type` | text | e.g. `check_attempt`, `hint_used`, `prediction_made` (checked against the list in [ASSESSMENT §3](ASSESSMENT.md#3-events-we-record)) |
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

### `class_goals` (Challenge Mode)
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `class_id` | uuid FK | Groups of the class can read it |
| `title` | text | "Light the class lantern" |
| `metric` | text | `safety_stars` / `process_stars` / `lessons_completed` |
| `target` | int | |
| `starts_on`, `ends_on` | date | The goal's period (`ends_on` null = open-ended) |
| `created_at` | timestamptz | |

Progress comes from `class_goal_progress(goal_id)`, a security-definer function that returns **one number** for the whole class. Groups never see each other's sessions or a per-group breakdown.

### `join_attempts` (no client access)
One row per `join_class` call, used to slow down join-code guessing (10 tries per 10 minutes per device).

### `ai_usage` (for rate limiting; no content stored)
| Column | Type | Notes |
|--------|------|-------|
| `group_id` | uuid | |
| `ts` | timestamptz | |
| `provider`, `model` | text | |
| `tokens_in`, `tokens_out` | int | |

### Functions (RPC)

| Function | Called by | What it does |
|----------|-----------|--------------|
| `create_class(name, grade)` | Teacher | Creates a class with a unique 6-character join code (retries on a clash) |
| `join_class(code, group_name)` | Anonymous group | Checks the code is open, the name is not blank, and the attempt limit; creates or moves the `groups` row. The app then refreshes the session so the new `class_id` claim applies |
| `class_goal_progress(goal_id)` | Group or teacher of that class | One total for a class goal |
| `purge_old_ai_usage()` | Scheduled | Deletes old rate-limit rows ([§9](#9-retention)) |

### Realtime

`sessions` is in the `supabase_realtime` publication. The teacher dashboard subscribes to changes for its class (RLS still applies), so the live grid updates without polling.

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

Database `sinag-lab` (`apps/web/src/lib/db.ts`):

```ts
db.version(1).stores({
  sessions: 'id, lessonId, status, updatedAt', // local copy of each session (with paused player state)
  events:   'id, sessionId, type, clientTs',   // all events (local history)
  outbox:   'id, table, createdAt',            // pending writes to Supabase
})
db.version(2).stores({
  deadletter: 'id, table, createdAt',          // outbox rows that failed too often (kept for retry)
})
db.version(3).stores({
  lessons: 'id, updatedAt',                    // custom lessons from the lesson builder
})
```

- **Settings** (language, theme, group name, hint level, privacy notice) are small and read at start-up, so they live in `localStorage` (`sinag-settings`).
- **Classroom data** (the class's assignments and goal snapshot) is cached in `localStorage` (`sinag-classroom`) so assigned lessons and the lantern work offline.
- **Built-in lessons** are bundled into the app and precached by the service worker; they are not copied into Dexie.
- **Challenge Mode** keeps no store of its own: points, medals and science days are computed from `sessions` and `events`. Bug-hunt events use the session id `challenge:<lesson>:<challenge>` and are never queued in `outbox`.

## 7. Sync protocol

1. Every write goes to the local table **and** to `outbox` in one Dexie transaction.
2. The sync worker flushes `outbox` when:
   - the `online` event fires,
   - the app regains focus, or
   - every 30 s while online.
   (Background Sync is not used: it is Chromium-only, and the triggers above cover the classroom case.)
3. Each batch sends **session rows before their events**, and each item is **upserted** using its client UUID, so sending it twice does no harm.
4. A session re-saved while an upload is in flight bumps its `rev`; the outbox row is deleted only if `rev` is unchanged, so an unsent update is never lost.
5. On failure an item is retried with exponential backoff (`nextAttemptAt`). After too many failures it moves to `deadletter`, which Settings shows with a **Retry** button.
6. Scores are computed on the device for instant feedback. A server-side recompute from events is planned (P6-08); until then the teacher can adjust a score.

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
