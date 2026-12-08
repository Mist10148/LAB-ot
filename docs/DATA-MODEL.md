# Data Model and Access Policies

This document describes what LAB-ot stores, where it is stored, who can access it, and how offline data syncs.

> Related: [ARCHITECTURE §8–9](ARCHITECTURE.md#8-offline-strategy) · [ASSESSMENT](ASSESSMENT.md) · [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md)

---

## 1. Principles

1. **Minimum data.** We store groups (a group name plus a class code), not individual student profiles. No student names are required. The one personal account a learner may choose is the optional **learner account** (§4): an email for recovery, an optional nickname, and their own progress.
2. **Local first.** Everything a group does is written to the device (IndexedDB) first and synced later.
3. **Least privilege.** Row Level Security (RLS) on every table. A group sees only its own data. A teacher sees only their own classes.
4. **No images in the database.** Camera frames and the pictures sent to the AI Lab Guide are never stored. (Optional evidence photos for `self_report` steps are a possible future feature; there is no storage bucket today.)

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
    CLASSES ||--o{ CLASS_GOALS : has
```

## 3. Tables (Postgres, Supabase)

> Implemented in [`supabase/migrations/`](../supabase/migrations/). Teacher visibility of sessions is resolved through `sessions.class_id`: teacher policies check that the class belongs to them.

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

### `learners` (optional learner accounts, P8-101)
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | = the learner's `auth.users.id` (the phone's former anonymous user), cascade on delete |
| `display_name` | text, nullable | Optional nickname, 1–30 characters; never a full name (the app warns) |
| `created_at` | timestamptz | |

The email lives only in `auth.users`. A learner's progress is ordinary `sessions` and `events` rows with `group_id` = its id; there are no progress tables.

### `lessons`
Reserved for sharing teacher-made lessons between devices. Today the built-in lessons are bundled into the app and custom lessons stay on the teacher's device, so the app does not read this table.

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
| `lesson_id` | text | Lesson slug. No foreign key: built-in lessons are bundled in the app, not stored in `lessons` |
| `allowed_modes` | text[] | e.g. `{full_kit,improvised,virtual}` |
| `ai_language` | text | `en` / `fil` / `auto` (Hiligaynon was removed in revision 2) |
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
| `lesson_id` | text | Lesson slug, or `sandbox` for a Sandbox mode session (free play: no steps, never scored) |
| `group_name` | text | Copied from the device (no personal names) |
| `mode` | text | Mode chosen |
| `status` | text | `in_progress` / `completed` / `abandoned` |
| `score` | jsonb null | Rubric result (criteria, total, level, stars, stats; see [ASSESSMENT §4](ASSESSMENT.md)). Trigger `guard_session_score` (before insert and update): a group's score is accepted only with `status = completed` and is frozen after that; teachers and the service role may change it |
| `score_source` | text null | `client` (computed on the device, advisory), `server` (recomputed from the events by the `score-session` Edge Function) or `teacher` (adjusted by the teacher, never overwritten) |
| `current_step_id` | text | For the live dashboard |
| `flag` | text null | `stuck` / `safety` |
| `started_at`, `updated_at`, `completed_at` | timestamptz | |

### `events`
An append-only process log (see [ASSESSMENT §3](ASSESSMENT.md#3-events-we-record)).

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | **Client-generated**, so retries are idempotent |
| `session_id` | uuid FK | |
| `type` | text | e.g. `check_attempt`, `hint_used`, `prediction_made`, `sandbox_found` (checked against the list in [ASSESSMENT §3](ASSESSMENT.md#3-events-we-record); the sandbox types since migration `20261213000000_sandbox_events.sql`) |
| `step_id` | text | |
| `payload` | jsonb | Type-specific data (no images, no names) |
| `client_ts` | timestamptz | Device time |
| `server_ts` | timestamptz | default `now()` |

> There is no separate `scores` table: the score is the `sessions.score` column above.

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

Progress comes from `class_goal_progress(goal_id)`, a security-definer function that returns **one number** for the whole class. Groups never see each other's sessions or a per-group breakdown. Star goals count only `server` or `teacher` scores, so a forged client score can't fill the lantern; dates are compared in Philippine time.

### `join_attempts` (no client access)
One row per **failed** `join_class` call (`user_id`, `ip`, `ts`), used to slow down join-code guessing: 10 failed tries per anonymous user and 40 per network address in 10 minutes. `join_class` returns null for a wrong code instead of raising, so the row is not rolled back. Rows older than a day are purged.

### `ai_usage` (for rate limiting; no content stored)
| Column | Type | Notes |
|--------|------|-------|
| `group_id` | uuid | |
| `ts` | timestamptz | |
| `provider`, `model` | text | |
| `tokens_in`, `tokens_out` | int | |
| `caller` | text | `group` (default), `teacher` or `solo` (a device with no class, solo mode). Migration `20261211000000_ai_solo.sql` |
| `ip_hash` | text | Solo calls only: first 16 bytes (hex) of `SHA-256(AI_IP_SALT:address)`; a check constraint refuses anything else, so a raw address can't be stored. Indexed with `ts` for the daily network cap |
| `kind` | text | `tutor` (default), `pick`, `second_opinion` or `paper_setup` (B-155). Only tutor rows back up a request for the stronger model |

### Functions (RPC)

| Function | Called by | What it does |
|----------|-----------|--------------|
| `create_class(name, grade)` | Teacher | Creates a class with a unique 6-character join code (retries on a clash) |
| `join_class(code, group_name)` | Anonymous group, or a learner account (P8-101) | Checks the code is open, the name is not blank, and the attempt limit; creates or moves the `groups` row. The app then refreshes the session so the new `class_id` claim applies |
| `class_goal_progress(goal_id)` | Group or teacher of that class | One total for a class goal |
| `purge_old_ai_usage()` | Scheduled | Deletes old rate-limit and join-attempt rows ([§9](#9-retention)) |

### Edge Functions

| Function | Called by | What it does |
|----------|-----------|--------------|
| `ai-teacher` | Group or teacher | The AI Lab Guide ([AI-LAB-GUIDE](AI-LAB-GUIDE.md)) |
| `delete-account` | Learner | Deletes the caller's own user with the service role after checking it is a learner and not a teacher; sessions, events, the learner row and a group row cascade away (P8-103) |
| `score-session` | Group (after sync) or teacher (dashboard) | Recomputes the score of completed sessions the caller may read, from the synced events, with the same shared scoring module as the app (`supabase/functions/_shared/scoring.ts`), and stores it with `score_source = 'server'` (P6-08) |

### Realtime

`sessions` is in the `supabase_realtime` publication. The teacher dashboard subscribes to changes for its class (RLS still applies), so the live grid updates without polling.

## 4. Roles and authentication

| Role | How they sign in | JWT claim `user_role` |
|------|------------------|-----------------------|
| Teacher | Email + password | `teacher` |
| Group | Anonymous sign-in, then an RPC `join_class(code, group_name)` creates the `groups` row | `group` |
| Learner (optional, P8-104) | The phone's anonymous user is upgraded in place (`updateUser({ email })`, then the password once the email is confirmed); a `learners` row gives the role. Signs in with email and password on another phone | `learner` (plus `class_id` if it joined a class) |

A **custom access token hook** (a Postgres function) adds `user_role` and, for groups and learners in a class, `class_id` to the JWT. A teachers row wins, then a learners row, else `group`. A learner cannot create a teacher profile (RLS), and the app refuses a learner account on the Teacher page and a teacher account in Settings → Account. Policies read these claims through `jwt_role()` and `jwt_class_id()` instead of querying role tables, which avoids slow or recursive policies [R47][R48]. Teacher policies additionally check class ownership with an indexed subquery on `classes`.

## 5. Row Level Security

RLS is enabled on every table. The policies in the migrations, in short:

| Table | Group (anonymous, joined a class) | Teacher |
|-------|-----------------------------------|---------|
| `teachers` | none | read, update and delete own profile; create it (not when anonymous) |
| `classes` | none (joins through `join_class`) | full access to own classes |
| `groups` | read itself | read and remove groups in own classes |
| `assignments`, `class_goals` | read those of its class | manage those of own classes |
| `sessions` | read, insert and update its own; `class_id` must be null or its JWT class; **no delete** | read and update sessions whose `class_id` is one of their classes |
| `events` | insert and read on its own sessions; **insert-only** (no update or delete) | read events of sessions in their classes |
| `learners` | (a learner) insert, read, update and delete its own row, only when not anonymous | none |
| `join_attempts`, `ai_usage` | none | none |

A **learner** uses the same own-rows policies as a group for `sessions` and `events` (`group_id = auth.uid()`; `class_id` null or its JWT class). Teachers read by `class_id` only, so a learner's solo rows are never visible to a teacher (`supabase/tests/learner.test.sql`).

```sql
-- Example: teachers read sessions of their own classes
create policy "teacher reads class sessions" on public.sessions
  for select using (
    public.jwt_role() = 'teacher'
    and class_id in (select c.id from public.classes c where c.teacher_id = auth.uid())
  );
```

Events are **insert-only** for groups, which keeps the process log honest. A second trigger, `ignore_stale_session` (before update), keeps the stored row when a group's upload carries an older `updated_at`, so a late Background Sync replay can't roll a session back (B-114). pgTAP tests in `supabase/tests/rls.test.sql` cover cross-class reads and writes, the score guard, stale replays and the join limit (`supabase test db`).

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
db.version(4).stores({
  sessions:   'id, lessonId, status, updatedAt, classId', // sync picks one class's sessions by index
  outbox:     'id, table, createdAt, sessionId',          // filled by an upgrade step for older rows
  deadletter: 'id, table, createdAt, sessionId',
})
```

The paused player state (`SessionRecord.state`, `PlayerProgress` in `features/lesson/session.ts`) stays on the device; `sessionRow` does not upload it. Its optional `paper` field (P7-21, P7-25) holds, per lesson step id, the Paper Mode path (`paper` or `bench`), the stage and the last checked setup with labels replaced by the item type. Sessions saved without it load as before: the step starts on the paper path with no result, and a saved pass without a setup is not trusted, so the group checks the drawing again.

- **Settings** (language, theme, group name, hint level, privacy notice, and since v2 `graphics`, `benchView` and `arInteraction`, and since v3 `modelDetail` and `physics`) are small and read at start-up, so they live in `localStorage` (`sinag-settings`, persist version 4; v4 adds `accountPromptSnoozedUntil` for the learner account offer's "Not now"). `migrateSettings` fills the newer defaults for older saves and still turns a saved Hiligaynon choice into Filipino.
- **Classroom data** (the class's assignments and goal snapshot) is cached in `localStorage` (`sinag-classroom`) so assigned lessons and the lantern work offline.
- **Built-in lessons** are bundled into the app and precached by the service worker; they are not copied into Dexie.
- **Challenge Mode** keeps no store of its own: points, medals and science days are computed from `sessions` and `events`. Work outside a lesson keeps a local session id: `game:<game>`, `kit:<week>`, `challenge:<lesson>:<challenge>` (bug hunts) and `quest:<week>` (quest choices, `quest_chosen`). Since P8-106 it is queued like any event; it uploads only for a learner account (§7).
- **Owners (P8-105).** While a learner is signed in, a session records its `ownerId` and each queued row its `owner`. These are plain fields, not indexed, so Dexie stays at version 4.

## 7. Sync protocol

1. Every write goes to the local table **and** to `outbox` in one Dexie transaction.
2. The sync worker flushes `outbox` when:
   - the `online` event fires,
   - the app regains focus, or
   - every 30 s while online.
   The service worker adds **Background Sync** (P6-07): an upsert to `sessions` or `events` that fails for lack of network is queued (Workbox `BackgroundSyncPlugin`, queue `lab-ot-outbox`, kept 60 minutes: `maxRetentionTime` in `vite.config.ts`) and replayed when the connection returns, even if the app was closed (Chromium's SyncManager; other browsers replay on the next start). The page's outbox keeps retrying as well; upserts on client UUIDs make a double upload harmless.
3. Who syncs (sync never creates an account):
   - A group that **joined a class** syncs only the rows of sessions started in that class.
   - A **learner account** (P8-105) syncs the rows it owns (solo and class) and, if it joined a class, that class's rows. A solo row never gets a `class_id`, so it never counts toward the class lantern.
   - Work outside a lesson goes up under a **holder session** per local id: a UUIDv5 of the user and the local id, with `lesson_id 'loose:<local id>'`. It is never completed, so it is never scored or counted.

   Each batch sends **session rows before their events**, and each item is **upserted** using its client UUID, so sending it twice does no harm.
4. A session re-saved while an upload is in flight bumps its `rev`; the outbox row is deleted only if `rev` is unchanged, so an unsent update is never lost.
5. If a batch fails, it is retried **session by session**, so one bad session (for example one whose assignment was deleted, which is retried without its `assignment_id`) can't block the others. A failing item is retried with exponential backoff (`nextAttemptAt`); after too many failures it moves to `deadletter`, which Settings shows with a **Retry** button.
6. Scores are computed on the device for instant feedback. After a completed session syncs, the app asks the `score-session` Edge Function to recompute it from the events (P6-08); the teacher dashboard asks again for any completed session without a server score. A teacher can still adjust a score, and that adjustment is final.
7. **Restore (P8-107).** When a learner signs in, their sessions and events come down and are merged into Dexie by client UUID:
   - the newer `updatedAt` wins;
   - events are written only when missing;
   - nothing is queued again;
   - holder sessions map back to their local ids, and quest choices are replayed;
   - a restored unfinished session has no paused state on the server, so it comes back as `abandoned`.

   Signing up can also adopt the phone's earlier, unowned progress, which queues it again.

## 8. Exports

- **CSV export** of the sessions on the dashboard: group name, lesson, mode, status, the six rubric criteria, total, level, stars and times. Cells that a spreadsheet would run as a formula are escaped. The dashboard's **competency coverage** card shows, per competency, how many groups started, completed and reached 75 points.
- Deleting a class (from the Supabase dashboard; there is no button in the app yet) **cascades** to its groups, sessions and events.

## 9. Retention

| Data | Retention |
|------|-----------|
| Events and session scores | End of school year, or until the class is deleted |
| AI usage counters | 30 days |
| AI conversation | The student's **question text** is stored in the `hint_used` event so teachers can spot misconceptions. Full AI replies stay on the device for the session only, and images are never stored |
