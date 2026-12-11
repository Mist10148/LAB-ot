# Plan: the Lab Book as a lab journal, with a lab assistant

**Status:** Tasks 8 and 9 built behind `VITE_FEATURE_LAB_JOURNAL` (off), 9 and 10 December 2026; the assistant needs the owner's deploy · **Branch:** `main` · **Tasks:** P8-301 to P8-311

> **Update, 10 December 2026 (P8-331):** `VITE_FEATURE_LAB_JOURNAL` is on by default, so the demo build has the journal; the assistant still needs migration 20261215 and the `ai-teacher` deploy. What follows records the plan as it was written.
> Related: [ASSESSMENT §7.9](../ASSESSMENT.md) (the Lab Book, P8-187 to P8-192) · [AI-LAB-GUIDE](../AI-LAB-GUIDE.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md)

**Flag:** `VITE_FEATURE_LAB_JOURNAL`, **off by default until after the 12 December demo** (the demo script shows today's Lab Book page). With it off, `/labbook` is today's `LabBookPage` (P8-189, with CzarinaManingo's Back button and Zneb Delariman's drawings) unchanged. The nav entry and the summary link (P8-305) are not flagged: they open whichever Lab Book is on.

## What is there today

- `pages/LabBookPage.tsx`: Materials / Lessons / Tools tabs (arrow keys), search (English and Filipino together), a Found / Not yet filter, progress per tab, locked cards with hints, Play again; `/almanac` redirects to `/labbook`.
- Data: `features/labbook/unlock.ts` (`labBookFrom`: lessons done or started with their modes, tools found by a virtual bench, a real material or a scan), `features/challenge/almanac.ts` (`collectedMaterials`, first time each material was found), `useChallenge.ts` `buildView().labBook`. Nothing of its own is stored; it is all worked out from local sessions and events.
- Content: `lessons/almanac.json` (a fact per material), `lessons/labbook.json` (11 tools: what it is for, steps, a safety tip), `learned` in each lesson, `lessons/hazards.json`.
- Found by: a card on Missions and Badges only, and the "New in your Lab Book" toast.
- Unused: the first-found time is worked out for every entry and never shown.

## Task 8: a journal over the same data (P8-301 to P8-306)

```
Laptop: two-page spread                                       Phone: one page
┌──────────────────────────────┬──────────────────────────────┐ ┌──────────────────────┐
│ ✎ Red cabbage extract        │  ✎ What we saw                │ │◀ Contents   12 / 40 ▶│
│ ┌─────────┐  First found     │  Vinegar → pink-red (acid)    │ │ ✎ Vinegar            │
│ │ taped-in│  3 Dec, Virtual  │  Soda water → green (base)    │ │ [taped sketch]       │
│ │ sketch  │  Used in:        │  Note: "turned pink fast"     │ │ First found 3 Dec    │
│ └─────────┘  • Natural pH    │  ⚠ Safety: don't drink it     │ │ Used in: pH lesson   │
│ What it is: a purple dye…    │  ★ Fact: changes with pH…     │ │ What we saw: …       │
│                         p.12 │                         p.13  │ │ ⚠ … ★ …        p.12  │
└──────────────────────────────┴──────────────────────────────┘ └──────────────────────┘
  ribbons on the edge: │Materials│Lessons│Tools│                  ribbons along the top

Cover: "Lab Book of <name on this device>"  ·  Contents: per tab, progress bars, search box
Locked page: faint pencil lines, "?" sketch outline, hint in pencil ("Use it in the pH lesson")
```

- **Cover:** "Lab Book" and the group or learner name already on this device (Settings), never sent anywhere. Then a contents page: the three sections with their progress, and search.
- **Index ribbons** on the page edge (top on a phone): `role="tablist"`, arrow keys, the same three tabs as today.
- **An entry is a page** (`journalEntry()`, pure, from the sessions and events already kept): what it is; when the group first found it and how (Virtual, real, scan); which lessons used it; what they saw (colour readings from `observation_recorded`, their predictions and reflections in those lessons); the safety notes (`hazards.json`, the lesson's safety notes, the tool's tip); the almanac fact. A "taped-in sketch" drawn from the bench art for bench items. No photos: the app keeps none.
- **Locked pages** are blank paper with pencil lines, a dashed outline and the existing hint, not greyed cards.
- **Turning pages:** swipe, ←/→, PageUp/PageDown and buttons. A 3D page flip; with `prefers-reduced-motion`, a cross-fade. A two-page spread at 1024 px and wider, one page below.
- **Headings** use a handwriting-style font (Kalam, SIL Open Font License, the woff2 file served by LAB-ot and cached for offline use, credited in CREDITS); body text stays in the app font for readability. Light and dark paper.
- **Kept:** search (it lists matching pages and jumps to one), the filter, progress per tab, Play again, `/labbook`, `/almanac`. The data model does not change.
- **Easier to find:** Lab Book in the nav (laptop: next to Badges; phone: under More), and the lesson summary says "Added to your Lab Book" with a link when a session unlocked something.

| ID | Work |
|---|---|
| P8-301 | Journal shell: cover, contents, ribbons, page turns, spread or single page, reduced motion, themes, the heading font |
| P8-302 | `journalEntry()` and the entry pages (first found, used in, what we saw, safety, fact, sketch) |
| P8-303 | Locked pencilled pages with the hint |
| P8-304 | Search, filter, progress, Play again inside the journal |
| P8-305 | Nav entry and the summary link |
| P8-306 | Unit tests, e2e in the flag build, snapshots `labbook-{cover,spread,locked,search}-{phone,desktop}` |

## Task 9: a lab assistant in the journal (P8-307 to P8-311)

Needs the AI Lab Guide working ([B-222](../BUGFIX-LOG.md)).

- **What is sent** (`buildLabBookContext()`): the names of the materials the group has found and their facts, the lessons done, their colour readings and short reflections (each cut to 200 characters), and the hazards for those materials, including the never-mix pairs among them. **Never** a group or learner name, a class code, a picture or an email. Free text that looks like a full name is dropped. Before the first question the page shows exactly this text under "The assistant will see:".
- **What it answers:** from their Lab Book and LAB-ot's lessons only; it says when it does not know; it never suggests mixing a dangerous pair, heating, tasting or smelling; it points to a lesson or a journal page when one fits. The same safety filter and refusal style as the AI Lab Guide, through the same `ai-teacher` function (`kind: "labbook"`), with no new provider or dependency.
- **On the page:** a "Lab assistant" page in the journal. Suggested questions come from their own entries ("Why did the cabbage juice turn pink with vinegar?"). An answer can be saved as a **Note to self** on this device; it then shows on that entry's page.
- **When it cannot answer:** offline, no backend, AI turned off, the teacher turned AI off for the class, or rate-limited: a clear note from the AI Lab Guide's reasons, no retry loop, and the journal keeps working.

| ID | Work |
|---|---|
| P8-307 | `buildLabBookContext()` and its tests (nothing private gets in) |
| P8-308 | `kind: "labbook"` in the function: prompt section, safety, usage kind; eval cases including unsafe ones |
| P8-309 | The Lab assistant page: what is sent, suggested questions, Note to self |
| P8-310 | Failure notes and the class AI setting |
| P8-311 | AI-LAB-GUIDE section, privacy table, tests |

## Find it, read it, never lose your place (10 December 2026, board F9)

- **Opens on the contents.** Each section is a row with a progress ring (a soft track, an arc in the section colour, the share inside), "3 of 11 found · 8 to go", and a jump to its first page. The three newest finds sit under it as chips. A device with nothing found says what to do first (Scan your table).
- **Tools above the book.** The title, then Search and Assistant as 48 px pills (icon only on a phone). Previous · 12 / 76 · Next is one line under the book; the page scrolls inside itself, so they never fall under the nav (L2, L3).
- **Bookmark tabs.** One size, one paper family: the open tab is cut from the page and flows into it, the others a shade darker behind. Each keeps its section colour as a stripe and in its icon, with the word. A phone has a Contents tab; a spread does not need one. In Filipino on a phone the icon sits above the word, so nothing is cut.
- **Pages.** Ruled paper with a pink margin rule, two page edges stacked behind, a cloth bookmark in the section colour on the page in front, the sketch tinted by its section, a stamp line for when it was found. The page number is the last line, never over the text.
- **Spread.** Only on a wide screen held sideways (1024 px and landscape). The contents stay on the left and the right page turns, so the cover and its Open button are not shown there (L4); a phone still has the cover before the contents.
- **Search** is a sheet over the book with its own results (section, page, found or not). The page behind does not turn while it or the assistant sheet is open (L1).
- **The assistant** is a sheet on phones and tablets and a panel beside the book on a laptop.
- **Colours are tokens** (`--journal-*`, `--sec-*` in `index.css`), with dark values (L6). No page turn plays on first load.
- **Page turn.** The new page swings down onto the stack from the spine (Previous: from its outer edge) in 420 ms, with real depth (`perspective()` in the transform) and a slight shade that lifts as it lands. The book clips the swinging edge. Reduced motion and Lite phones get a 200 ms fade.

## Where it stands (9 December 2026)

| ID | State |
|---|---|
| P8-301 | Done in `features/labbook/journal/`, except the Kalam font file: it needs a download, which waits for the owner's OK. Until then, headings use a handwriting font the device already has (`--font-hand` in `index.css`: Segoe Print, Bradley Hand, Chalkboard SE, then any cursive) |
| P8-302 to P8-305 | Done; the old `LabBookPage` renders when the flag is off |
| P8-306 | Done: unit tests, `journal.e2e.ts` (flag build, 4175; it found B-231), `labbook.visual.ts` on the flag dev server (:5185) with the 8 Windows snapshots. Linux snapshots wait on Actions billing. |
| P8-307 to P8-311 | Built: context, `kind: "labbook"` with its migration and 10 eval cases, the assistant sheet, notes, failure notes, docs and tests ([AI-LAB-GUIDE §12](../AI-LAB-GUIDE.md#12-lab-book-assistant)). Not run against a real model: needs `supabase db push` and `functions deploy ai-teacher` |

## Still open

- How the journal reads for a real group on a real phone; the Filipino text (machine-drafted).
