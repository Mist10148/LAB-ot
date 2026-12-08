# Teacher page cleanup (P8-223 to P8-227)

**Goal:** one clear state at a time on the Teacher page. A teacher always knows whether the numbers are this phone's or the whole class's, what the buttons will do, and what to do next.

**Non-goals:** no change to the auth, class, assignment or live-dashboard logic beyond what the layout needs; no restyling (the page keeps the existing components and tokens); no change to what data is stored or sent. `autoComplete` on the sign-in fields stays as it is (a saved browser login can prefill them; the code starts them empty).

✂ The whole task can be cut if time runs out; states A and B come first because they are what a visitor sees.

## What was wrong

1. The subtitle `teacher.localNote` ("…Connect Supabase to see all groups live.") showed whenever the dashboard was not live, even with the sign-in card right under it and for a signed-in teacher with no class. "Supabase" is developer language.
2. Signed out with a backend, the page stacked the sign-in card and this phone's stats, Groups, "Load demo data", Export CSV and the trash button, with nothing saying which numbers were whose.
3. "Load demo data" and the trash button sat in the page header. The trash button had no visible label and no confirm step, and its accessible name ("Clear data") was wrong: it clears only the demo sessions.
4. A signed-in teacher with no class saw this phone's empty "No lesson sessions yet." and no next step.

## States

From `isSupabaseConfigured`, `useAuth().role`, the chosen class and `dash.live` (`teacherView()` in `features/dashboard/teacherView.ts`):

| State | When | Shows |
|---|---|---|
| A | no backend | This phone's dashboard. Subtitle: sessions saved on this phone; groups on other phones won't show. Demo data, Export (this phone), Clear demo sessions. |
| B | backend, signed out | The sign-in card first. Below it, an **On this phone** section with a one-line note that signing in shows the whole class live; demo data, Export (this phone) and Clear demo sessions live there. Collapsed when it has no sessions. |
| C | backend, learner signed in | The existing "this page is for teachers" card only. |
| D | teacher, no live class yet | Class tools with a first step ("Create your first class to get a join code"); no local dashboard, no old note. |
| E | teacher, class live | As before: Live badge, class data, Export (the class). No local-only actions. |

```
A  no backend                          B  backend, signed out
┌ Teacher dashboard ──────────────┐    ┌ Teacher dashboard ──────────────┐
│ Sessions saved on this phone.   │    │ ┌ Teacher sign-in ───────────┐  │
│ Groups on other phones won't    │    │ │ email / password / Sign in │  │
│ show here.                      │    │ └────────────────────────────┘  │
│ [Export this phone]             │    │ ▾ On this phone ─────────────── │
│ stats · Groups · charts         │    │ Sign in to see your whole class │
│ [Load demo data]                │    │ live. Until then, this is only  │
│ [Clear demo sessions] → confirm │    │ this phone.                     │
└─────────────────────────────────┘    │ [Load demo] [Clear demo] [Export]│
                                       │ stats · Groups · charts         │
                                       └─────────────────────────────────┘
C  learner signed in                   D  teacher, no class yet
┌ Teacher dashboard ──────────────┐    ┌ Teacher dashboard ──────────────┐
│ ┌ A learner account is signed┐  │    │ ┌ Class tools ───────────────┐  │
│ │ in on this phone… Settings │  │    │ │ Create your first class to │  │
│ └────────────────────────────┘  │    │ │ get a join code. [name][+] │  │
└─────────────────────────────────┘    │ └────────────────────────────┘  │
                                       └─────────────────────────────────┘
E  teacher, class live
┌ Teacher dashboard  ● Live ──────┐
│ [Export the class]              │
│ Class tools · stats · Groups …  │
└─────────────────────────────────┘
```

## Decisions

- **Clear says what it clears.** The button reads "Clear demo sessions" (it never deleted real sessions) and asks first, with the inline `role="alertdialog"` pattern already used for deleting an account.
- **Export says whose data.** "Export CSV (this phone)" or "Export CSV (the class)".
- **`teacher.localNote` is removed**, not left unused.
- **Loading a class** (a class picked, `dash.live` not yet true) is shown as D with the class tools, never as the old local fallback.

## Task IDs

| ID | Work |
|---|---|
| P8-223 | `teacherView()` helper and its tests |
| P8-224 | States A and B: the On this phone section, actions moved out of the header |
| P8-225 | States C, D and E: no contradicting wording, the first-class step |
| P8-226 | Clear with a label and confirm, Export wording, strings (en, fil, FIL-REVIEW), `localNote` removed |
| P8-227 | Tests (states, no "Supabase" anywhere), e2e for state B, visual snapshots A and B, docs |

## Still open

- A real teacher's first sign-in on a live backend (P0-06).
