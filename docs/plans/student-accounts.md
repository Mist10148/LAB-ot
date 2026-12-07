# Plan: optional learner accounts

**Status:** built 7 December 2026 (P8-100 to P8-112) · **Branch:** main · **Tasks:** P8-100 to P8-112

> Related: [DATA-MODEL §4, §6, §7](../DATA-MODEL.md) · [PRIVACY-AND-SAFETY §1, §2.1, §2.5](../PRIVACY-AND-SAFETY.md) · [ASSESSMENT §7](../ASSESSMENT.md) · [Supabase README](../../supabase/README.md)

## Why

A student's points, medals, science days, colour journal and quests live only on one phone. Clearing the browser, a new phone, or a phone shared with a younger sibling loses them. An **optional** account keeps a learner's own progress on the server and brings it back on another phone.

Using LAB-ot with no account works exactly as before:
- no lesson, the Finder, games or the sandbox ever wait for one;
- with no Supabase configured, nothing about accounts is shown.

## 1. Who is a learner

Today there are two roles (DATA-MODEL §4):
- **teacher:** email and password;
- **group:** an anonymous user that joined a class, or that used the AI Lab Guide alone.

This plan adds a third, **learner**: a student or other learner (a curious adult) with an email and password, used only to recover the account.

- **Upgrade in place.** A device that already has an anonymous user turns it into the learner: `auth.updateUser({ email })`, then `updateUser({ password })` once the email is confirmed (Supabase's documented way to convert an anonymous user). The user id stays the same, so the device's history, its AI usage counts and, if it joined a class, its group stay attached.
- **Email confirmation.**
  - With confirmation on (the hosted project), the user stays anonymous and nothing uploads until the email link is opened. The card says "Check your email, then come back to set your password".
  - The password is never stored on the device; it is asked again after the email is confirmed.
  - With confirmation off (local stack), both steps happen at once.
- **The role.**
  - Once confirmed, the app inserts the learner's row in `public.learners` (an optional display name, nothing else) and refreshes the session.
  - The custom access token hook then gives `user_role: 'learner'`, plus `class_id` if the learner's user also joined a class.
- **Sign in on another phone.**
  - `signInWithPassword`, then restore (§3).
  - A teacher account is refused there: "This is a teacher account. Sign in on the Teacher page."
  - A learner account is refused on the Teacher page.
- **Sign out** keeps everything on the phone. Queued rows wait for their owner to sign in again (§3).
- **Delete my account.**
  - A new Edge Function, `delete-account`, checks that the caller is a learner (not a teacher), then deletes the user with the service role.
  - The foreign keys cascade: sessions, their events, the learner row, a group row if any.
  - The dialog says so, including that class records made under this account go too, and offers "Also clear this phone" (off by default).

## 2. Database (`supabase/migrations/20261214000000_learner_accounts.sql`)

- **`learners` table:**
  - `id uuid primary key references auth.users on delete cascade`;
  - `display_name text null check (char_length between 1 and 30)`;
  - `created_at`.
- **`learners` RLS:**
  - a non-anonymous user may insert and read only its own row, and delete it;
  - no policy for teachers, so a teacher sees no learner.
  - The hook reads it through an `auth admin reads learners` policy.
- **Hook:**
  - a teachers row → `teacher`;
  - else a learners row → `learner` (with `class_id` from `groups` when there is one);
  - else → `group`.
- **A learner can't become a teacher:** the teacher-profile insert policy adds `not exists (select 1 from learners where id = auth.uid())`.
- **`join_class`:** accepts a non-anonymous caller that has a learners row, so a learner can join a class with a code.
- **Events:** the type check adds `quest_chosen`.
- **Sessions and events need no new policy:**
  - "group reads/inserts/updates own sessions" and "own events" already key on `group_id = auth.uid()`, whatever the role, with `class_id` null or the JWT's class;
  - teachers read by `class_id` only, so a learner's solo rows (`class_id` null) are never visible to a teacher.
  - The pgTAP tests prove this (§6).
- **Email.** It lives only in `auth.users`, which teachers cannot read. A learner's name in a class is the group name.

## 3. Sync and restore (client)

- **Owners.**
  - While a learner is signed in, each queued outbox row records its owner (`OutboxItem.owner`), and each session its `ownerId`. Neither is indexed, so Dexie needs no new version.
  - Rows queued by someone else on a shared phone never upload under this learner.
- **The sync gate (`lib/sync.ts`):**

  | Who | What uploads |
  |---|---|
  | Group in a class | that class's rows, as before |
  | Learner | every row it owns, solo and class (class rows carry the class from its JWT) |
  | Anyone else | nothing |

  A solo row never gets a `class_id`, so it never reaches the class lantern twice.
- **Work outside a session** (mini-games, the weekly kit, bug hunts, quest choices) has local session ids such as `game:dye`.
  - It is now queued like any event.
  - It uploads under a holder session per local id: a UUIDv5 of the user id and the local id, `lesson_id 'loose:<local id>'`, mode `virtual`, never completed, so never scored.
  - On restore, the holder maps back to the local id.
- **Adoption.** On sign-up, "Also save the progress already on this phone (N lessons)" (ticked by default) gives the learner the sessions with no owner, and queues them and their events again. Rows pruned from the queue (B-165) come back this way.
- **Restore (`lib/restore.ts`) on sign-in:**
  - It pages through `sessions` (`group_id = uid`) and their `events`.
  - It writes them with `bulkPut` straight into Dexie, never through `saveSession`, so nothing is queued again.
  - **Union by client UUID.** A session on both sides keeps the newer `updatedAt`; an event is the same on both sides.
  - The server keeps no paused player state, so a restored unfinished session is marked `abandoned` on this phone (shown as done-so-far, not resumable).
  - Quest choices are replayed into the quest store.
  - All Challenge progress is then recomputed from sessions and events, as always. There are no new progress tables.
- **The class lantern** counts only sessions with that class's `class_id` on the server. Nothing changes there, and a test checks that a restored solo session never changes it.

## 4. The prompt and Settings → Account

- **The "Save your progress?" card** (`features/account/SaveProgressCard.tsx`):
  - It appears on the lesson summary after a learner's first completed lesson, and in Settings → Account.
  - **What it says**, in English and Filipino: what is saved (lesson results, points, medals, quests) and why (to get them back on another phone); that the email is only for getting the account back and teachers never see it; and that anyone **under 18** should ask a parent, guardian or teacher to help create the account.
  - **Why under 18.** NPC Advisory 2024-03 (Guidelines on Child-Oriented Transparency) treats everyone under 18 as a child and sets no lower age of digital consent; RA 10173 needs a parent's consent where consent is the basis. The docs therefore settle on 18, not 13.
  - **Buttons:** Create account, Sign in, Not now.
  - **"Not now"** hides it for 7 days (`accountPromptSnoozedUntil` in settings, settings v4).
  - It never shows for a teacher, a learner already signed in, demo sessions, or without Supabase.
- **Settings → Account** (lazy-loaded; hidden without Supabase), by state:
  - **Signed out:** create (email, password, an optional display name with the same "don't use your full name" warning as group names, `looksLikeFullName`) or sign in.
  - **Waiting for the email:** "Check your email", then set the password.
  - **Signed in:** the email (shown to the learner only), Sync now, Sign out, Delete my account.

## 5. Privacy (must hold)

- **No real names, birthdays, LRN, school or photos.** The display name is optional and warned.
- **The email** is for recovery only and never shown to teachers.
- **What uploads:** lesson sessions (no paused state), their events (including the `hint_used` question text, as a class group's already do), game, kit, bug-hunt and quest events.
- **What stays on the phone:** camera frames, the Finder inventory and Almanac.
- **Shared phones:** rows belong to the learner who made them.
- **Deleting the account deletes the server rows.**
- PRIVACY-AND-SAFETY §1, §2.1 and §2.5, DATA-MODEL §1, §4, §6 and §7 and the README say so.

## 6. Tests

- **pgTAP (`supabase/tests/learner.test.sql`, run by the CI `database` job):**
  - the hook gives `learner`;
  - a learner reads and writes only its own sessions and events, and cannot read another learner's;
  - a teacher cannot read a learner's solo session or the learners table;
  - a learner cannot read classes or create a teacher profile;
  - a learner can join a class.
- **Unit:**
  - restore merge: union, newer wins, no outbox writes, abandoned in-progress;
  - "Not now" timing: hidden before 7 days, shown at exactly 7;
  - the sync gate and owner filter;
  - the holder-session round trip;
  - adoption;
  - the settings v4 migration.
- **E2E (`learner-account.e2e.ts`):**
  - the no-backend build shows no card and no Account section;
  - the mock-Supabase build signs up a learner, then restores its sessions into a fresh browser profile, with `page.route` mocks for `/auth/v1/*` and `/rest/v1/*`.

## What building it taught us

- **The token lags behind the user.** Right after `updateUser`, the access token still says `is_anonymous: true` until it is refreshed, while the user object is already confirmed. The password step reads the user object (the mock-project e2e test caught this).
- **"Not a UUID" is too loose for "outside a lesson".** Adoption first swept in any odd session id. Work outside a lesson is now recognised by its prefixes (`game:`, `kit:`, `challenge:`, `quest:`).
- **A learner who was a class group keeps the class.** Upgrading in place keeps the user id, so the learner is also that class's group. Its sync therefore also sends the class's rows queued before the account existed, even when the learner does not adopt the rest.
- **The AI Lab Guide needed no change.** `classifyCaller` looks at the `groups` and `teachers` rows, so a learner with no class counts as a solo caller (the same limits, the same user id and quota as before the upgrade), and a learner in a class as its group.

**Results (7 December 2026).**
- **Unit:** restore merge, the sync gate, holder sessions (and the RFC 9562 UUIDv5 vector), adoption, settings v4 and the 7-day offer pass.
- **E2E (both builds):** no Account section or offer without a backend; sign-up in place, then restore of a lesson and a game on a fresh profile against the mock project.
- **pgTAP:** `learner.test.sql` (14 checks) runs in the CI `database` job.
- **Left for a person:** email confirmation and the hook on the hosted Supabase project.

## Out of scope

- Social sign-in.
- Parent accounts.
- Leaderboards between learners.
- Any change to how teachers or class groups sign in.

## Tasks

| ID | Task |
|---|---|
| P8-100 | This plan |
| P8-101 | Migration: `learners`, hook, RLS, `join_class` for learners, `quest_chosen` |
| P8-102 | pgTAP tests for learners |
| P8-103 | `delete-account` Edge Function |
| P8-104 | `auth.ts`: learner role, sign-up (upgrade in place), confirm, sign-in, sign-out, delete; teacher and learner keep apart |
| P8-105 | Outbox owners and the learner sync gate |
| P8-106 | Holder sessions for work outside a session; quest choices as events |
| P8-107 | Restore and merge |
| P8-108 | Adoption of earlier progress on sign-up |
| P8-109 | Settings v4: the 7-day "Not now" |
| P8-110 | Save-progress card and Settings → Account, English and Filipino |
| P8-111 | E2E: no backend, sign-up and restore |
| P8-112 | Docs: PRIVACY, DATA-MODEL, README, Supabase README, FIL-REVIEW |

## Sources

- Supabase, *Anonymous Sign-Ins* and *Convert an anonymous user* (identity linking, `updateUser`, `is_anonymous` in the JWT): https://supabase.com/docs/guides/auth/auth-anonymous
- Supabase, *Custom Access Token Hook*: https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
- Supabase, *Row Level Security*: https://supabase.com/docs/guides/database/postgres/row-level-security
- National Privacy Commission, Advisory 2024-03, *Guidelines on Child-Oriented Transparency*, and its FAQ: https://privacy.gov.ph/wp-content/uploads/2024/12/Advisory-2024.12.17-Guidelines-on-Child-Oriented-Transparency-w-SGD.pdf
- Republic Act 10173, Data Privacy Act of 2012.
- RFC 9562, UUID version 5 (name-based, SHA-1).
