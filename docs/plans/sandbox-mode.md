# Plan: Sandbox mode (free-play lab)

**Status:** built 7 December 2026 (P8-63 to P8-79); **on by default since P8-114** (7 December 2026), after every automated check in §10 passed again. `VITE_FEATURE_SANDBOX=false` turns it off and drops its pages from the build. The real-device checks below are still for people · **Branch:** main · **Tasks:** P8-63 to P8-79, P8-114, P8-115

> Related: [PRD](../PRD.md) · [ARCHITECTURE](../ARCHITECTURE.md) · [LESSON-SPEC §16](../LESSON-SPEC.md) · [AI-LAB-GUIDE](../AI-LAB-GUIDE.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md) · [EXPERIMENT-FINDER](../EXPERIMENT-FINDER.md) · [PHASE-TASKS](../PHASE-TASKS.md)

## Why

Every experiment in LAB-ot today is a guided lesson: pick a lesson, pick a mode (Full Kit, Improvised or Virtual), follow its steps. Students who want to try things out have nowhere to do it. Sandbox mode is a free-play lab:
- no fixed lesson and no steps;
- students explore materials, mix them, see what happens, and learn what each thing is and how it is used;
- the AI Lab Guide offers help only once it can tell what they are trying to do.

The rules stay the same as everywhere else in LAB-ot:
- **The rules engine decides; the AI only advises.** Every mix goes through `features/rules/reactions.ts`. A mix the lesson data doesn't know shows **"Nothing visible happens"**, never an invented reaction.
- **Safety first.** A dangerous pair from `lessons/hazards.json` is blocked in Virtual and gets a stop warning in Real lab. S2 materials follow the adult rule. S3 does not exist.
- **Offline first.** Only the AI Lab Guide needs the network, and it falls back to prepared hints.

## 1. Entry and choosing the sandbox

- **Where to start:** a **Sandbox** card on Home and a **Sandbox** action on the Lessons page, shown while `flags.sandbox` is on (the default).
- **`/sandbox` (`SandboxStartPage`)** picks the kind of sandbox, with the same radiogroup as the lesson mode picker:
  - **Virtual:** every virtual material, freely placed on the bench (2D or 3D, Realistic or Quirky physics). When `VITE_FEATURE_PAPER_MODE` is on, it also offers Paper Mode ("Draw it on paper") as an option.
  - **Real lab:** the group scans its table with the camera. LAB-ot lists what it recognised, the group corrects the list, and the app follows along while they experiment with the real things.
  - **Mixed:** some real items are scanned, and the rest are added virtually. This is free play only. In lessons, virtual items still never join a physical setup (P5-13).
- **The adult check:** in solo mode (no class), the page asks "Is an adult with you?" once, the same question a lesson asks (`features/lesson/adult.ts`). In a class, the teacher-supervision setting decides (`maxSafetyFor`).
  - If no adult is present, S2 materials (cabbage extract, iodine) are greyed out on the shelf with the reason.
- **`/sandbox/:kind`** runs `SandboxPage`. It is lazy-loaded, and the route is dropped from the build when the flag is off, so the main chunk does not grow.

## 2. Material shelf and "What is this?"

- **Virtual shelf (`features/sandbox/shelf.ts`):**
  - every material with `virtual: true` in `materials.json`. Materials with a bench liquid can be poured; the rest (magnets, sand and so on) can only be looked at, through their card;
  - the bench's containers (cup, beaker, jar, bottle, test tube, flask) from `features/bench/catalog.ts`;
  - a **"Household chemicals: never mix"** group from `hazards.json`.
- **Search** covers the English and Filipino names, aliases and categories. Every entry is a 44 px button with a "Put on bench" action and a "What is this?" action.
- **Real lab:** the scan reuses the Finder's flow. It is extracted into `features/finder/useInventoryScan.ts`, and FinderPage uses it too: the camera, the detector, the materials seen, and `buildInventory` with added and removed items. The group corrects the list with the same "add / remove / that's not right" controls, using `MaterialPicker`.
- **Material card (`features/sandbox/card.ts`)** is built only from data that already exists:
  - **What it is:** the name, the category and `roleLabel` (`materials.json`);
  - **How it is used in a lab:** the Almanac fact (`almanac.json`) and the lessons' material roles;
  - **Handling it safely:** the safety notes of the lessons that use it, plus the hazard `why` from `hazards.json` when there is one;
  - **Used in:** the lessons and catalog experiments that list it.
  - **No new claims are written.** A material with no Almanac fact shows only "Used in …". Any new sentence would get an R-number in [REFERENCES](../REFERENCES.md), a row in [FIL-REVIEW](../FIL-REVIEW.md), and a teacher-review mark.

## 3. The sandbox reaction table

`features/sandbox/table.ts` builds one `LessonVirtual` for free play from the lessons that already define a `virtual` block. The rules engine needs no lesson, only this setup.

- **Reactions:** the union of every lesson's `virtual.reactions`, each tagged with its lesson (today red-cabbage pH has 6, the balloon 1 and the starch test 3).
  - A unit test fails if two lessons give the same `needs` + `adds` different results, so the data must agree.
  - The reaction ids are prefixed with the lesson id, so two lessons can never clash.
- **Sources:** one per pourable material.
  - The liquid comes from `MATERIAL_LIQUIDS` or from a lesson source.
  - `pourMl` is the lesson's own value when a lesson pours that liquid; otherwise it is 5 mL.
  - The starch test's starting samples (rice water, sugar water and others) become shelf liquids too.
- **Colours:** `liquidTable()`, merged with every lesson's `colorTable`, so red-cabbage bands such as `red_pink` resolve on any bench.
- **Vessels:** the student adds them (up to 6), each with its own capacity.
- **Unknown mixes:** when a pour leaves the reaction unchanged and two or more liquids are in the cup, the bench says **"Nothing visible happens"**. The engine never invents a result.
- **Heating:** no lesson defines heating in its `virtual` block, so the sandbox offers no heat. This follows "where the data allows".

## 4. Hazard checks

`features/sandbox/hazardGate.ts` maps the liquids that would meet (the cup's contents plus the incoming liquid) to material and hazard ids. It then calls `checkCombos` (`features/rules/hazards.ts`), the same check the Finder's safety card uses.

- **Virtual:** a dangerous pair is **blocked before** `pour()` is called. A stop card names what it would produce and why, with the source (R85–R87). Hazard liquids can be poured only into an empty cup, so they can be looked at and labelled, never mixed.
- **Real lab:** the same check runs when the group reports or plans a pour, and when the scanned table holds both sides of a pair. It gives a **stop warning** with the reason; the app cannot physically block anything.
- **No unsafe suggestions:** the sandbox never suggests mixing household chemicals. The guide's next steps come only from lesson data, and AI replies pass the existing safety filter (`features/ai/safety.ts`).
- Every pair in `hazards.json` (with `category:acid` expanded to each acid) has a unit test for both the virtual block and the real-lab warning.

## 5. Recognising what the student is trying to do

- **Action log (`SandboxAction`):** what the student does: add, remove, pour, the engine's result, a colour reading, a reported action, a blocked pour. It keeps at most 60 entries and is saved with the session.
- **Matcher (`features/sandbox/guess.ts`):** pure and unit-tested. `guessExperiment(actions, candidates) → { experimentId, confidence, nextStep } | null`.
  - **Candidates:** the 8 lessons and the 27 catalog experiments. Each has its required and optional materials, and lessons also have their reaction ids.
  - **Score:** `0.55 · reactionHit + 0.35 · coverage + 0.10 · depth`.
    - `reactionHit`: the candidate's different reactions that fired, where three (or all of them, if it has fewer) count as full evidence.
    - `coverage`: the required materials the student touched, divided by the required materials.
    - `depth`: `min(1, pours / 3)`.
    - A catalog experiment with no guided lesson has no reactions to see: it scores `0.75 · coverage + 0.25 · depth` once at least three of its required materials were touched (otherwise `0.5 · coverage`).
    - "Touched" means poured, put on the bench (a container counts as its materials), or seen on the table; a removed or blocked item doesn't count.
  - **It suggests only when** confidence ≥ **0.6**, the lead over the next candidate is ≥ **0.15**, and the student has made at least **2 pours**. Otherwise it returns no guess.
  - **`nextStep`** is the next reaction of that lesson not yet seen that the shelf can give, or a missing required material the shelf offers, worded from the lesson data only; when every reaction was seen, it points to the guided lesson.
- **The prompt (`SandboxGuide`):** "It looks like you're testing acids and bases with red cabbage. Want help?" It offers:
  - **Hint** (a prepared hint, or the AI when online);
  - **Next step**;
  - **Start the guided lesson**;
  - **Not now**: hidden until the guess changes;
  - **Don't ask again**: for this session.

  It never takes over the bench.

## 6. What the AI receives

- It uses the existing tutor path (`askTutor`). The payload carries the matched lesson (or the catalog entry's summary), a synthetic "Free exploration" step, and `mode: 'sandbox'`.
- **`sandboxLog`:** at most 20 short lines of at most 80 characters each, such as "poured vinegar into cup A → pink-red". It holds only material names and engine results.
  - The server validates its types and lengths and puts it in `<setup_data>` as untrusted data.
  - `mode` is allow-listed.
- **Never sent:** faces or photos (unless the student taps Ask with a photo, as today), names or class codes.
- **The same limits apply:** solo and class rate limits, the system prompt rules, the reply safety filter, and the offline hint fallback.

## 7. Offline behaviour

- The virtual sandbox, the reaction table, the matcher, the hazard checks and the material cards all run on the device.
- Real-lab recognition uses the on-device detector, as the Finder does.
- Only the AI explanation needs the network. Offline, the guide shows prepared hints from the matched lesson's steps.

## 8. Progress and sync

- **Session:** each sandbox is a local `SessionRecord` with `lessonId: 'sandbox'`. Its mode maps to an existing one (Virtual → `virtual`, Real lab → `full_kit`, Mixed → `improvised`), so the server's mode check is unchanged. Its state is `{ kind, explored, found, log }`. It is saved with `saveSession` and synced like any session.
- **Events:** `sandbox_explored` and `sandbox_found` go through `recordEvent`. Migration `20261213000000_sandbox_events.sql` adds them to the server's `events.type` check.
- **Scanned containers onto the bench (P8-182–186):** after a table scan (Real lab and Mixed), "Put these on the bench?" lists the containers the camera confirmed (the tracker's tally, so each item once; the group's list edits win), ticked. One tap puts the ticked ones on, empty. The Real lab's unused empty starter cups make way first; anything that holds something stays. What does not fit waits, what the bench cannot hold (spoons, bowls…) is listed, and a forbidden item on the table blocks it all. One table in `features/bench/scanToBench.ts` maps detector classes to bench containers. Each add is a `material_detected` event with `{ source: 'scan', bench: true, itemId, count }`, so no new event type or server migration. Lessons do not take scanned containers yet: a lesson's vessels and rules come from its file, and the rules engine would refuse pours into a vessel the lesson does not list.
- **LAB-ot points** (`pointsKey`, awarded once):
  - `sandbox|explored|<material>`: 2 points, once ever per material;
  - `sandbox|found|<id>`: 15 points, once ever per experiment found.
- **Curious scientist medal:** bronze, silver and gold at 1, 3 and 5 different experiments found. Nothing is scored right or wrong.
- **Teacher dashboard:** the group row shows, for example, "explored: vinegar, baking soda, red cabbage; found: acid–base test".

## 9. Accessibility and performance

- Every action has a button: put on bench, remove, pour (`BenchControls`), stand up, card, guide.
- Targets are 44 px. The bench's aria-live summary also announces "Nothing visible happens" and stop warnings.
- The sandbox runs on the Low preset and the 2D bench, like lessons. The page, the shelf data and the matcher are lazy-loaded with the route.

## 10. Tests and checks

- **Unit tests:**
  - the reaction table: the union, no conflicts, each lesson's own result, and "Nothing visible happens" for an unknown mix;
  - every hazard pair blocked (Virtual) and warned (Real lab), with safe pairs allowed;
  - `guessExperiment`: no guess, a wrong guess that changes with more evidence, and a confident guess;
  - safety levels and the adult rule;
  - the material cards;
  - points awarded once, and the medal tiers;
  - the bench model.
- **E2E (`e2e/sandbox.e2e.ts`):**
  - Virtual: add materials, mix, see the result, see the guide's suggestion;
  - a dangerous pair is blocked;
  - Real lab with the fake camera (as in `camera.e2e.ts`);
  - Paper Mode entry with its flag on.
- **Commands:** `npm run typecheck`, `lint`, `test`, `test:e2e`, `test:visual` and `build` in `apps/web`. The chunk sizes are reported below.

**Results (7 December 2026, Windows).**
- Typecheck, lint, Prettier and the Deno checks pass; 982 Vitest tests in 124 files pass (the sandbox adds about 90).
- 126 Playwright executions pass on phone, tablet and desktop, the 12 sandbox ones against a build with the flag on.
- The visual suite (10 checks) passes; its Realistic 3D physics test was flaky before this work and is fixed (B-159).
- **Chunks with the flag off:** no sandbox code in the build. The start-up chunks grow by about 1.8 KB gzipped: the main chunk 105.4 → 106.4 KB (31.5 → 31.7 KB gzipped) from the shared bench and scan code, and the bundled English strings (the settings chunk) by 4.4 KB (1.6 KB gzipped) from the sandbox's text.
- **With the flag on:** the sandbox page is a lazy 33.7 KB chunk (11.1 KB gzipped) and the picker 3.2 KB.

**On by default (P8-114, 7 December 2026).** The build plugin used to define only the flags that were set, so an unset `VITE_FEATURE_SANDBOX` reached the router as `undefined` and counted as off whatever `lib/flags.ts` said (B-168). Every flag's default now lives in `lib/flagDefaults.ts`, read by both. With the sandbox on, the entry chunk is 107.2 KB (31.9 KB gzipped); the sandbox page is a lazy 34.2 KB chunk (11.3 KB gzipped) and the picker 3.2 KB (1.4 KB gzipped). Both are in the service worker's precache, so the sandbox opens offline. `npm run check:flags` (CI) checks that a build with `VITE_FEATURE_SANDBOX=false` has neither chunk. The sandbox e2e tests now run against the default production build; only the Paper Mode entry uses the build with Paper Mode on.

## Real-device checks (for the team)

The team chose (7 December 2026) to turn the sandbox on once every automated check in §10 passed again, and to keep these as checks still to do by people. If one of them fails on the demo phone, build with `VITE_FEATURE_SANDBOX=false`.

- [ ] Virtual sandbox on the demo phone: 2D and 3D, Low preset, Realistic and Quirky physics.
- [ ] Real-lab sandbox with the phone camera and real vinegar, extract and baking soda: scan, correct, report.
- [ ] A teacher checks the material cards and the guide's wording, and a native speaker the Filipino ([FIL-REVIEW](../FIL-REVIEW.md)).
- [x] `VITE_FEATURE_SANDBOX` on by default (P8-114), after the automated checks; the three checks above are still open.

## 10b. What building it taught us

- **The engine needed no change.** `pour()` only reads a `LessonVirtual`, so one synthetic setup (every lesson's reactions, prefixed with the lesson id) gives free play the lessons' own results. The data agree: no two lessons define the same mix differently (a test keeps it so).
- **Two forms of baking soda.** The balloon lesson tips in a powder and the cabbage lesson pours a solution. The shelf offers both, so each lesson's real reaction is reachable; a mix the lessons don't cover (vinegar with the solution) says "Nothing visible happens", and the message adds that the lessons don't cover it, so the bench never claims more than the data.
- **The matcher's first formula was too strict.** With `reactionHit` as the share of all of a lesson's reactions, the canonical path (extract with vinegar and with baking soda) stayed below 0.6. Three different reactions now count as full evidence; the near-tie and wrong-guess tests keep it from guessing early.
- **Household chemicals as liquids.** To block bleach + vinegar the bleach has to be on the bench, so household chemicals are display-only liquids: they may go only into an empty cup and are never part of a reaction.
- **The Real lab can't block.** It reuses the same gate as a stop warning before a report is recorded, and includes the hazards the group marked as nearby on the Finder's safety card.
- **Shared code instead of copies.** The player's bench mapping became `features/virtual/benchModel.ts`, and the Finder's scan became `useInventoryScan` with `ScanControls` and `InventoryCard`; both pages use them, and the full e2e suite passed after each refactor.
- **Not built:** colour readings with the camera in the Real lab (the group reports what it saw instead) and voice commands for reporting pours (the AI panel's push-to-talk works). Heating is not offered because no lesson's virtual data defines it.

## Tasks

| ID | Task |
|----|------|
| P8-63 | This plan, the tasks, and the `VITE_FEATURE_SANDBOX` flag (off) |
| P8-64 | Sandbox reaction table from the lessons' `virtual` blocks |
| P8-65 | Hazard gate: block in Virtual, warn in Real lab |
| P8-66 | Material shelf (search, English and Filipino) and material cards from existing data |
| P8-67 | Shared bench model (`benchModel.ts`, PlayerPage uses it too) and the Virtual sandbox page |
| P8-68 | Entry on Home and Lessons, the sandbox picker, the adult check |
| P8-69 | Shared inventory scan (`useInventoryScan`, the Finder uses it too) and the Real-lab sandbox |
| P8-70 | Mixed sandbox |
| P8-71 | Action log and `guessExperiment` |
| P8-72 | The guide's prompt (hint, next step, guided lesson, dismiss, don't ask again) |
| P8-73 | AI Lab Guide context: `sandboxLog` on the client and server |
| P8-74 | Sandbox sessions, events, migration and sync |
| P8-75 | LAB-ot points and the Curious scientist medal |
| P8-76 | Teacher dashboard summary |
| P8-77 | English and Filipino strings, FIL-REVIEW |
| P8-78 | E2E and visual checks |
| P8-79 | Docs: ARCHITECTURE, AI-LAB-GUIDE, PRIVACY-AND-SAFETY, PRD, README |
| P8-114 | On by default: one list of flag defaults for the app and the build plugin (B-168), docs |
| P8-115 | Flag tests, `npm run check:flags` in CI, sandbox e2e against the default build |

## Sources

- R85–R87 (household chemicals that must never be mixed), as used by `hazards.json`.
- Lesson science sources as cited in each lesson module (for example R23–R27 for red cabbage, R100 for the starch test).
