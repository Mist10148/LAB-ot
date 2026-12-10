# Plan: one sign-in page, and a Teacher area

**Status:** built behind both flags, off (10 December 2026) · **Branch:** `main` · **Tasks:** P8-312 to P8-325

> **Update, 10 December 2026 (P8-331):** `VITE_FEATURE_WELCOME` and `VITE_FEATURE_TEACHER_AREA` are on by default, so the demo build has the welcome page and the Teacher area; saving Class settings still needs migration 20261216. What follows records the plan as it was written.
> Related: [student-accounts](student-accounts.md) (learner accounts, P8-100 to P8-112) · [teacher-page-cleanup](teacher-page-cleanup.md) (P8-223 to P8-227) · [DATA-MODEL](../DATA-MODEL.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md) · [ARCHITECTURE](../ARCHITECTURE.md)

**Flags:** `VITE_FEATURE_WELCOME` (Task 10) and `VITE_FEATURE_TEACHER_AREA` (Task 11), both **off by default until after the 12 December demo**. With them off, first run shows today's card (`PrivacyNotice`, by Zneb Delariman), and `/teacher` is today's page (P8-223 to P8-227). Nothing is deleted: the new pages reuse those components.

## Task 10: one welcome / sign-in page (P8-312 to P8-317)

### Today

- Teachers: `AuthCard` on the Teacher page (`TeacherClassroom.tsx`), `teacherSignIn` / `teacherSignUp`.
- Learners: Settings → Account (`AccountPanel`) and the summary's "Save your progress?" (`SaveProgressCard`), `learnerSignUp` (upgrades the anonymous user in place) / `learnerSignIn`.
- Class groups: `/join` (`JoinPage`), `joinClass` (anonymous user + class code; AD-6: no individual student accounts in a class).
- First run: `PrivacyNotice` (Baso, English/Filipino, three privacy points, Accept, side doors to Join and Teacher), remembered by `privacyAccepted`.
- No password reset.

### The page

```
/welcome (first run)                      /welcome?role=student → sign up / log in
┌──────────────────────────────────┐      ┌──────────────────────────────────┐
│ (Baso) Welcome to LAB-ot         │      │ ← Back       Student (on my own) │
│ Language: [English] [Filipino]   │      │ [Create account] [Log in]        │
│ Privacy: 3 short points          │      │ email · password                 │
│ Who are you?                     │      │ "Don't use your full name" note  │
│ ┌──────────┐┌──────────┐┌───────┐│      │ [Create account]                 │
│ │ Student  ││ Class    ││Teacher││      │ Forgot password?                 │
│ │ on my own││ group    ││       ││      │──────────────────────────────────│
│ └──────────┘└──────────┘└───────┘│      │ Continue without an account →    │
│ ─────────────────────────────────│      └──────────────────────────────────┘
│ [Continue without an account →]  │   Class group → JoinForm (code + group name)
└──────────────────────────────────┘   Teacher → AuthCard + "not for learners" note
```

- `/welcome`, `/signin` and `/signup`, with `?role=student|group|teacher` and `?next=`. First run goes here before the app; a choice (an account or **Continue without an account**) is remembered (`welcome: 'done' | 'skipped'`, settings v7) and the page never nags again. A signed-in user never sees it.
- **Continue without an account** is always visible. Everything that works today without an account still does (offline, no backend, the demo). With no backend, only Continue and the local class-code path show.
- The forms are today's, moved into shared components so nothing is duplicated: `LearnerAuthForm` (out of `AccountPanel`), `AuthCard` (teacher, with the P8-104 "not for learners" note), `JoinForm` (out of `JoinPage`; `/join` keeps working).
- The first-run card folds in: Baso, the language choice and the three privacy points open the page.
- Old links: `/join` stays; the Teacher page's sign-in and `?account=signin` links lead to `/welcome?role=…&next=…` and come back.
- Errors from the existing maps: wrong password, offline, bad class code, too many tries. **Forgot password** with Supabase's email reset (`resetPasswordForEmail`, then a new password on `/welcome?reset=1`); this needs the reset URL added in Supabase (Authentication → URL Configuration).
- Settings → Account keeps managing and deleting an account; its own sign-up form becomes a link to the page.

| ID | Work |
|---|---|
| P8-312 | Routes, first-run redirect, remembered choice (settings v7) |
| P8-313 | Shared `LearnerAuthForm`, `JoinForm`; the role steps |
| P8-314 | First-run card folded in; old links; no-backend path |
| P8-315 | Error messages and password reset |
| P8-316 | Settings → Account without its own sign-up form |
| P8-317 | e2e (skip → app works; student, class group and teacher sign in; signed-in users never see it); ARCHITECTURE, PRIVACY, README |

## Task 11: a Teacher area (P8-318 to P8-325)

```
Signed out: /teacher                         Signed in: /teacher/overview
┌──────────────────────────────────────┐     ┌──────────┬──────────────────────────────┐
│ LAB-ot for teachers                  │     │ Overview │ Today · Grade 7 – Rizal      │
│ [Sign in as teacher] [Try the demo]  │     │ Classes  │ ● 4 groups live  2 need help │
│ ┌──────────┐┌──────────┐┌──────────┐ │     │ Assign.  │ ⚠ Group 3: safety flag       │
│ │Run a     ││Assign    ││Watch     │ │     │ Results  │ Most-failed check · Questions│
│ │class live││lessons   ││progress &│ │     │ Builder  │                              │
│ └──────────┘└──────────┘│safety    │ │     │ Print    │ [Open live dashboard]        │
│ ┌──────────┐┌──────────┐└──────────┘ │     │ Settings │                              │
│ │Print kits││Build a   │┌──────────┐ │     │──────────│                              │
│ │and mats  ││lesson    ││AI and    │ │     │ On this  │                              │
│ └──────────┘└──────────┘│supervise │ │     │ phone    │                              │
│ On this phone (collapsed) └────────┘ │     └──────────┴──────────────────────────────┘
└──────────────────────────────────────┘     side nav on laptop/tablet, top tabs on phone
```

- **Signed out:** a landing page with one card per use: run a class live, assign lessons, watch groups' progress and safety flags, print kits and mats, build a lesson, run a demo, set AI and supervision. **Sign in as teacher** opens the welcome page with Teacher chosen and comes back; **Try the demo dashboard** shows demo data only (never synced).
- **Signed in:** a side nav (laptop, tablet) or scrolling tabs (phone): **Overview** (today's classes, live sessions, what needs attention), **Classes** (the join-code card, groups), **Assignments**, **Results** (per lesson and per group), **Lesson builder** (links `/builder` when its flag is on), **Print**, **Class settings** (AI, supervision, hints) and **On this phone** (this phone's sessions, demo data, export).
- **Everything moves, nothing is deleted:** `TeacherClassroom` (class picker, create class, Zneb's join-code card, `AssignmentForm`, `GoalPanel`), the live dashboard (`useClassDashboard`, `aggregate.ts`, `GroupDetail`, `InsightCards`), demo sessions, CSV export and their tests.
- **One data-model change**, because class-wide settings do not exist yet (hints, AI language and voice are per assignment; supervision is a device setting): `classes.ai_enabled` (default true) and `classes.default_hint_level`, migration `20261216000000_class_settings.sql`, under the existing "a teacher edits only their own classes" policy, with an RLS test. The `ai-teacher` function refuses a group whose class has AI off (`ai_off`, the student sees "Your teacher turned the AI off for this class"); new assignments start from the class's hint level.
- Learners and class groups who open `/teacher` see the "not for learners" note and a way back.

| ID | Work |
|---|---|
| P8-318 | Area shell, nested routes, nav; learner note |
| P8-319 | Landing page and the demo dashboard |
| P8-320 | Overview |
| P8-321 | Classes and Assignments (moved components) |
| P8-322 | Results |
| P8-323 | Class settings: migration, RLS test, the function's `ai_off`; Print and Builder pages |
| P8-324 | On this phone |
| P8-325 | Tests, snapshots `teacher-area-*`, TESTING, ARCHITECTURE, DEMO-SCRIPT |

## What shipped (10 December 2026)

**Welcome page (P8-312 to P8-317).** `pages/WelcomePage.tsx` and `features/welcome/WelcomeGate.tsx`. The choice is remembered in **settings v8** (the plan said v7; v7 was already taken): `welcome: 'done' | 'skipped'`, and a phone that had already accepted the first-run card is migrated to `'done'`, so nobody who has used the app sees the page. `safeNext` only ever goes to a path of this app. The gate waits for the auth check before it decides, so a signed-in user never sees the page flash. The forms are shared: `features/account/LearnerAuthForm.tsx` (AccountPanel uses it too), `JoinForm` (out of JoinPage) and `AuthCard` (exported from TeacherClassroom); `WelcomeIntro` comes from Zneb Delariman's `PrivacyNotice`. **Forgot password** and the plainer error lines exist only with the flag on, so with it off Settings → Account is unchanged. `learner.ts` adds `requestPasswordReset` and `setNewPassword`.

**Teacher area (P8-318 to P8-325).** `pages/teacher/TeacherArea.tsx` (shell, `areaView`, nav) and `pages/teacher/teacherPages.tsx` (landing, demo, overview, classes, assignments, results, builder and print link pages, class settings, on this phone). The landing has six use cards. `TeacherClassroom` gained a `part` prop so Classes and Assignments each show their own card; `part="all"` (the default) is today's page. `TeacherPage.tsx` exports its dashboard pieces; it is otherwise unchanged.

**Class settings.** `classes.ai_enabled` and `classes.default_hint_level` (migration `20261216000000_class_settings.sql`, pgTAP `class_settings.test.sql`); `setClassSettings` in `features/classroom/api.ts`; `ai-teacher` answers `403 ai_off` for a group in a class with the AI off. **Supervision stays a setting on each phone**: the class settings page has the AI switch and the default hint level only.

**Tests.** `WelcomePage.test.tsx` (9), `TeacherArea.test.tsx` (9); `e2e/welcome.e2e.ts` and `e2e/teacher-area.e2e.ts` on a new **4176** build (fake Supabase, both flags on, `dist-accounts`), sharing `e2e/fakeAccounts.ts`; visual `teacher-area-{landing,overview,classes,assignments,results,settings}-{phone,desktop}` on a new **5186** dev server (`-win32` only). The 4174 build and the `teacher-A/B-*` snapshots are unchanged.

## Needs you

- Supabase: `supabase db push` (the class settings migration, after `20261215000000_ai_usage_labbook.sql`), `supabase functions deploy ai-teacher`, and `https://<your site>/welcome?reset=1` under Authentication → URL Configuration → Redirect URLs.
- Deploy order: the migration first, then the function (the function reads `ai_enabled`; on an older database its query fails and it carries on as if the AI were on).
- After the demo: whether to turn the two flags on (then the old `teacher-A/B-*` snapshots are replaced).
