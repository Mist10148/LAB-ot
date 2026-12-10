# Plan: bench, controls and camera layout (research and design)

**Status:** built 8 December 2026 (real-phone checks below are left to the team) · **Branch:** `main` · **Tasks:** P8-163 to P8-168
> Related: [bench-modes-graphics-ar](bench-modes-graphics-ar.md) · [bench-art-step1](bench-art-step1.md) · [sandbox-mode](sandbox-mode.md) · [SHARED-AR](../SHARED-AR.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md) · [PHASE-TASKS](../PHASE-TASKS.md)

## Why

The lesson player grew one control at a time: the 2D/3D switch and the interaction picker sit above the bench, and the camera overlay, AR, "Place by hand" and the overlay nudge buttons below it. The status of the printed mat is plain text under the picture, so it is easy to miss while the group looks at the camera. On a phone the group scrolls past the step card, the safety notes and the materials list before it reaches the bench. Tasks 2 to 5 add a tray choice, a third interaction mode, scanned items on the bench and a Lab Book, so the controls need a home first.

This plan records what the published guidance says, what applies to LAB-ot (students in groups, shared low-end Android phones, classroom lighting), and the layout we built from it.

## 1. Research

Every source was read on 8 December 2026. "Applies" and "Does not apply" are about LAB-ot only.

### 1.1 Mobile AR and camera interfaces

**Apple Human Interface Guidelines, Augmented reality** — <https://developer.apple.com/design/human-interface-guidelines/augmented-reality>
- Says: show a "move your device" coaching view while AR starts and while it recovers from an interruption, and hide unrelated UI while it shows; place content straight away and refine later; nudge objects that land off a surface back onto it; plain words ("Try moving your phone more slowly", "Try turning on more lights"); always let people reset; keep controls in fixed screen space, reachable without changing grip, and translucent; treat a tap near a small object as a tap on it.
- Applies: the coaching card, the wording, an always-there reset ("Place by hand"), generous tap areas around small glassware.
- Does not apply: ARKit's own coaching view and plane classes; we build our own card for WebXR and the printed mat.

**Google ARCore design guidelines** — <https://developers.google.com/ar/design> (environment: <https://developers.google.com/ar/design/environment/definition>; placement: <https://developers.google.com/ar/design/content/content-placement>; UI: <https://developers.google.com/ar/design/interaction/ui>; UX: <https://developers.google.com/ar/design/interaction/ux>)
- Says: flat surfaces with no texture (a white desk), glass, and dim or very bright light defeat surface finding; say what went wrong and how to fix it; highlight only the surface being pointed at; avoid pop-ups and full-screen takeovers; teach each gesture when it is needed; never tell users to step backwards; let the user start AR; support portrait and landscape without cropping the camera.
- Applies: white classroom desks and fluorescent light are exactly the failure cases, which is why the printed mat exists; short, fixable messages; no pop-ups over the bench; both orientations.
- Does not apply: multi-user anchors in the cloud (Shared AR uses a local helper, [SHARED-AR](../SHARED-AR.md)).

**Android XR design** — <https://developer.android.com/design/ui/xr>
- Says: spatial panels and orbiters for headsets; Material target sizes.
- Applies: only the target sizes.
- Does not apply: almost all of it (headsets, not phones).

**WebXR samples and the hit-test article** — <https://immersive-web.github.io/webxr-samples/> and <https://web.dev/articles/ar-hit-test>
- Says: hide the reticle until the first hit-test result; place at the reticle on tap wherever the tap was; use a DOM overlay with `beforexrselect` so taps on buttons do not also place.
- Applies: this is how `Placement` in `VirtualBench.tsx` already works (P8-23); kept.
- Does not apply: the samples have no coaching or tracking-lost UI, so those come from Apple and ARCore.

### 1.2 Virtual science labs and simulations

**PhET research and implicit scaffolding** — <https://phet.colorado.edu/en/research>, Podolefsky, Moore and Perkins, "Implicit scaffolding in interactive simulations" (<https://arxiv.org/abs/1306.6544>), and Moore et al. 2014 (<https://pubs.rsc.org/en/content/articlehtml/2014/rp/c4rp00009a>)
- Says: guide students with what the screen allows and shows (affordances, constraints, cues, instant feedback) more than with written instructions; heavy written guidance reduces exploration; every screen has a play area and a separate control area.
- Applies: keep the step text short next to the bench and let the bench show what to do next (the chosen source glows, the target cup highlights); one play area (the stage) and one control area (the dock).
- Does not apply: PhET is built for one student at a desk; our groups share one phone, so controls must work for whoever holds it.

**Labster, 2024 simulation layout** — <https://help.labster.com/en/articles/9177445-how-to-navigate-in-labster-s-new-2024-simulations>
- Says: removed the side tablet "for more visibility in the lab"; a small task notification in a corner; interactive items marked; quiz feedback for right and wrong answers.
- Applies: give the bench the space; one short step strip; feedback right after an action.
- Does not apply: desktop-class 3D and long sessions.

**ChemCollective Virtual Lab** — <https://chemcollective.org/help/vlabUserGuide>
- Says: stockroom on the left, workbench in the middle, a transfer bar below with a "realistic" pour (hold to pour) and a "precise" pour (type the mL), solution info on the right.
- Applies: the stockroom → bench → transfer split maps to our sources → stage → dock; the two transfer styles match Touch (drag and tilt) and Buttons (one tap per pour).
- Does not apply: the multi-panel desktop layout and right-click menus.

### 1.3 Touch, reach and accessibility

**Steven Hoober, "How do users really hold mobile devices?"** — <https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php> and the follow-up <https://www.uxmatters.com/mt/archives/2014/09/insights-on-switching-centering-and-gestures-for-touchscreens.php>
- Says: of 780 people, 49% used one hand, 36% cradled, 15% two hands, and they switch every few seconds; touches gather at the centre of the screen, so old "thumb zone" maps are misleading; two-handed users held phones in portrait 90% of the time.
- Applies: put the main bench actions in the lower centre; keep risky actions out of corners; portrait first; never assume right-handed use (a classmate often taps while another holds).
- Does not apply: nothing.

**WCAG 2.2** — target size minimum 2.5.8 (<https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html>), enhanced 2.5.5 (<https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html>), contrast 1.4.3 (<https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html>) and non-text contrast 1.4.11 (<https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html>)
- Says: 24 × 24 CSS px at AA; 44 × 44 at AAA; text 4.5:1 (3:1 when large); controls and meaningful graphics 3:1.
- Applies: we use 44 px everywhere and 48–56 px for the main dock buttons; over a live camera the background is unknown, so text sits on a dark scrim (white on `bg-black/70` is at least 8:1 whatever the camera shows).

**Android accessibility and Material** — <https://developer.android.com/guide/topics/ui/accessibility/apps> (Material 3: <https://m3.material.io/foundations/designing/structure>)
- Says: touch targets at least 48 × 48 dp; text contrast 4.5:1.
- Applies: the primary dock buttons are 48 px or more.

**Apple HIG, Accessibility** — <https://developer.apple.com/design/human-interface-guidelines/accessibility>
- Says: controls at least 44 × 44 pt.
- Applies: our floor of 44 CSS px.

### 1.4 Scanner interfaces

**Material Design for machine learning, object detection with a live camera** — <https://m2.material.io/design/machine-learning/object-detection-live-camera.html>
- Says: sense → recognise → communicate; say what the camera is doing at each moment; overlays that cannot be acted on stay translucent so they do not hide the camera; hints for problems ("move closer").
- Applies: the scan quality hints (P8-130) in a pill with a scrim; dashed boxes for guesses.

**ML Kit Material showcase** — <https://github.com/googlesamples/mlkit/tree/master/android/material-showcase>
- Says: an object counts only after it stays in view for a confirmation time; a manual search mode beside the automatic one.
- Applies: already how `confirm.ts` and the tracker work (P8-90); "Scan once" is the manual mode.

**Google Lens results** — <https://9to5google.com/2021/07/02/google-lens-tweaks/>
- Says: results in a bottom sheet so the viewfinder stays clear; actions just above it.
- Applies: on a phone the list of what was found sits directly under the camera with its actions (correct a count, "that's not right", and in Task 4 "Add to bench"); it is our bottom sheet, without hiding the camera.
- Does not apply: the search results themselves.

**Confidence.** None of these sources gives a rule for showing confidence to children. We keep percentages off the screen and use three states: **sure** (solid box, counted), **check this** (dashed box with "?", or an "Is this a beaker or a cup?" chip), and **not found** (the manual checklist).

## 2. The layout

### 2.1 Decisions

| # | Decision | From |
|---|---|---|
| D1 | On phones the order is: step → stage (bench or camera) → what to do with it (notices, materials) → predictions, checks and feedback. The step and the stage are on screen together. | PhET play/control split; Labster |
| D2 | The bench's own settings (interaction mode, tray) are one "Bench tools" button above the stage that opens a sheet; the 2D/3D switch and the camera stay visible beside it. | ARCore "avoid clutter, teach in context"; PhET control area |
| D3 | The pour controls (sources and "Pour into") stay directly under the stage, the lower centre of the screen on a phone. | Hoober; ChemCollective transfer bar |
| D4 | Phone landscape: stage on the left, everything else in a column on the right; the bottom bar stays; the app header scrolls away and the bench is shorter, so the whole bench fits under the toolbar. The stage is not sticky here: taller than the screen, its pour buttons could not be reached. | ARCore "support both orientations"; Hoober |
| D5 | Tablet and desktop (`lg`): two columns, sticky stage on the left, unchanged from P8-26. | — |
| D6 | Text over a camera sits on a dark scrim inside the picture (the mat status, scan hints, labels). | WCAG 1.4.3; Material ML |
| D7 | Mat lost, or not found for 10 s: a coaching card in the picture with a plain fix and the "Place by hand" way out. | Apple HIG coaching; ARCore errors |
| D8 | Every control is at least 44 px; the Check/Next button 56 px. | WCAG 2.5.5; Apple; Material |
| D9 | Guesses are dashed with an opaque label (only the border is faint), so a guess is still readable. | Material ML; WCAG 1.4.11 |
| D10 | On a phone the "Is this a beaker or a cup?" chips sit directly under the camera and the found list follows the safety notes (safety first), all in one column under the picture (our bottom sheet, without covering the camera). | Google Lens |

### 2.2 Phone, portrait (about 360–430 × 640–930)

```
┌──────────────────────────────┐
│ ← Back   Lesson · Step 3/9   │  header, 44 px Back
│ ▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░ │  progress
├──────────────────────────────┤
│ STEP 3 · Add vinegar         │  step card (short)
│ Pour vinegar into cup A.     │
├──────────────────────────────┤
│ View [2D|3D]   [⚙ Bench tools]│  bench toolbar (D2)
│ ┌──────────────────────────┐ │
│ │                          │ │
│ │      stage (bench or     │ │  play area
│ │      camera + overlay)   │ │
│ │ [ mat status on scrim ]  │ │  (D6)
│ └──────────────────────────┘ │
│ Pour from: (Vinegar)(Soap)   │  dock (D3)
│ [Pour into Cup A][Cup B]     │
├──────────────────────────────┤
│ safety notes · materials     │  (D1)
│ predictions · checks         │
│ feedback                     │
├──────────────────────────────┤
│ [<] [🤖]  [    Check     ]   │  fixed bottom bar, 56 px
└──────────────────────────────┘
```

The "Bench tools" sheet (a bottom sheet on phones, a dialog on wider screens):

```
┌──────────────────────────────┐
│ Bench tools               ✕  │
│ How you control the bench    │
│ [Touch & mouse|Buttons|View] │  Task 3 adds Hand
│ Tray                         │
│ [Auto|Virtual tray|No tray]  │  Task 2
└──────────────────────────────┘
```

The camera switch stays on the toolbar as a labelled icon button ("Show 3D over camera"), because it is the way into the camera and mat features; "Place on desk (AR)" stays under the stage.

```
```

### 2.3 Phone, landscape (about 640–930 × 360–430)

```
┌───────────────────────────────┬──────────────────────┐
│ ← Back  Lesson · Step 3/9  ▓▓▓▓░░░░░░░░░░░░░░░░░░░░ │
├───────────────────────────────┼──────────────────────┤
│ View [2D|3D]   [⚙ Bench tools]│ STEP 3 · Add vinegar │
│ ┌───────────────────────────┐ │ Pour vinegar into A. │
│ │  stage (fills the height) │ │ safety · materials   │
│ │                           │ │ predictions · checks │
│ └───────────────────────────┘ │ (scrolls)            │
│ Pour from … [Pour into …]     │                      │
├───────────────────────────────┴──────────────────────┤
│ [<] [🤖]                [        Check        ]       │
└───────────────────────────────────────────────────────┘
```

Built with a `phone-land` variant (`@media (orientation: landscape) and (max-height: 540px)`): the same two-column grid as `lg`, a shorter bottom bar.

### 2.4 Tablet and desktop (`lg`, 1024 px and wider)

```
┌───────────────────────────────┬──────────────────────────┐
│ ← Back  Lesson · Step 3/9  ▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░ │
├───────────────────────────────┼──────────────────────────┤
│ View [2D|3D]   [⚙ Bench tools]│ STEP 3 · Add vinegar     │
│ ┌───────────────────────────┐ │ safety notes             │
│ │ stage (sticky)            │ │ materials                │
│ └───────────────────────────┘ │ predictions · checks     │
│ Pour from … [Pour into …]     │ feedback                 │
├───────────────────────────────┴──────────────────────────┤
│ [<] [🤖 Ask teacher]                     [   Check   ]    │
└──────────────────────────────────────────────────────────┘
```

A Galaxy Tab S4 held upright (712 × 1138 CSS px) is under `lg`, so it gets the portrait phone layout at a larger size.

### 2.5 States

| State | What shows | Where |
|---|---|---|
| Empty (no bench this step) | The step card and the result card, as today | — |
| Loading | "Loading the bench…" in the stage's place; "Starting the camera…" with a spinner (still under reduced motion) | stage |
| Error | "The camera could not start…" with Try again and another mode | `CameraStatusCard` (P8-155) |
| Camera blocked | How to allow it, Try again, another mode | `CameraStatusCard` |
| Unsupported | Another mode | `CameraStatusCard` |
| Mat searching | Status on a scrim in the picture; after 10 s a coaching card with "Place by hand" | stage (D7) |
| Tracking lost | Coaching card "Point the camera at the printed mat again" and "Place by hand" | stage (D7) |
| AR failed | "AR did not start", the previous view comes back (P8-156) | under the stage |

### 2.6 Where each existing control went

| Control | Before | After |
|---|---|---|
| Interaction picker (Direct / Buttons / View) | above the bench | Bench tools sheet (and Settings) |
| 2D / 3D | above the bench | bench toolbar |
| Show 3D over camera / Turn off camera overlay | under the bench | bench toolbar (camera icon, same name) |
| Place on desk (AR) | under the bench | under the bench (unchanged) |
| Place by hand / Use the printed mat | under the bench | under the bench (it changes what the picture does) and in the coaching card |
| Overlay nudge buttons (← → ↑ ↓ + − ↺ ↻) | under the bench | unchanged |
| Mat status | text under the bench | scrim pill in the picture |
| Source and "Pour into" buttons | under the bench | unchanged (the dock) |
| Lower graphics hint, Use 2D | under the bench | unchanged |
| Graphics, physics, model detail | Settings | unchanged |

Paper Mode, the Shared AR room (its own controls, no Bench tools), Settings and the sandbox keep every control; the sandbox uses the same `Bench` host, so it gets the toolbar too.

## 3. Tasks

| ID | Task | Files | Tests |
|---|---|---|---|
| P8-163 | Research and layout (this document) | `docs/plans/bench-ux-research.md` | — |
| P8-164 | Bench toolbar and "Bench tools" sheet; player order on phones; the `phone-land` variant | `features/virtual/BenchTools.tsx`, `Bench.tsx`, `VirtualBench.tsx`, `pages/PlayerPage.tsx`, `index.css` | `BenchTools.test.tsx` |
| P8-165 | Camera scrims and coaching: mat status in the picture, coaching card when lost or not found, opaque guess labels | `VirtualBench.tsx`, `features/camera/CameraView.tsx` | `CameraView.test.tsx` |
| P8-166 | Scan view: the "check this" chips under the camera and the found list in the same column (D10). Done by the order in P8-164; no separate code | `pages/PlayerPage.tsx` | `e2e/layout.e2e.ts` |
| P8-167 | The sandbox uses the same `Bench` host, so it has the toolbar and sheet; Settings keeps its interaction picker. No separate code | — | `e2e/sandbox.e2e.ts` |
| P8-168 | Layout checks: targets ≥ 44 px, no horizontal scroll, contrast, the phone order and the landscape columns; three new snapshots (`layout-phone-portrait`, `layout-phone-landscape`, `layout-tablet`, win32; Linux snapshots need the "Update visual snapshots" workflow once Actions run again). The mat status is checked white on a dark scrim in `mat.e2e.ts` | `e2e/layout.e2e.ts`, `e2e-visual/layout.visual.ts` | — |

No existing snapshot changed: the gallery snapshots show the bench alone, not the player around it.

### Task 2: optional tray

The tray helps on a plain screen (it shows where the bench is), but over a real table it hides the table and shrinks the items to fit. Settings and the Bench tools sheet now offer three choices:

| Choice | No camera | Camera overlay or AR | Size over a camera |
|---|---|---|---|
| Auto (default, keeps today's behaviour) | tray | real surface when the mat or AR anchors it, otherwise tray | fitted to the mat |
| Virtual tray | tray | tray | fitted to the mat |
| No tray | a plain table top | the real surface, with a faint work-area outline only while dragging | real size |

`resolveSurface()` (`features/bench/surface.ts`) makes the choice; the 3D and 2D benches only draw it. The floor collider and the drag bounds are the same in every case, so pouring, tipping and "nothing falls through" behave the same. The Shared AR room always uses Auto, so every phone in a room sees the same bench.

| ID | Task | Files | Tests |
|---|---|---|---|
| P8-169 | Settings v5 `benchTray` and migration | `lib/settings.ts` | `settings.test.ts` |
| P8-170 | `resolveSurface()` and `realSize()` | `features/bench/surface.ts` | `surface.test.ts` |
| P8-171 | 3D: table top, work area, real size | `three/stage3d.tsx`, `scene3d.tsx`, `VirtualBench.tsx` | `bench3d.e2e.ts` |
| P8-172 | 2D: plain table top | `Bench2D.tsx` | `Bench2D.test.tsx` |
| P8-173 | Tray picker; six snapshots `tray-{auto,virtual,none}-{2d,3d}` (win32; Linux waits for the workflow) | `components/TrayPicker.tsx`, `GraphicsSettings.tsx`, `BenchTools.tsx`, `e2e-visual/tray.visual.ts` | `BenchTools.test.tsx` |

### Task 3: Hand / Touch & mouse / Buttons / View only

Four ways to work the bench, picked in Settings or the Bench tools sheet:

| Mode | What it does | Who it is for |
|---|---|---|
| Hand (flag `VITE_FEATURE_HAND_TRACKING`, on by default since P8-331) | Show one hand to the front camera; pinch over a bottle to pick it up, move, turn the wrist to pour, open the hand to put it down, make a fist to put it back. Touch keeps working | Hands that are wet or gloved, a demo on a projector, play |
| Touch & mouse (was Direct) | Drag a bottle to pour, tap to pick; one finger or left/right-drag turns the 3D view, pinch or the wheel zooms | Most people |
| Buttons | The source radio group (arrow keys), "Pour into…" and "Stand up…" buttons; keys 1–9 pour into that cup and U stands a cup up | Screen readers, switch and keyboard users, very small screens |
| View only | Nothing pours; the 3D view still turns and zooms | Demos and teachers explaining |

**One intent layer** (`features/bench/input/intents.ts`): one table says what each mode may do, and `dispatchIntent` calls only `useBenchPour` and `PourDrag`. Hand mode turns its intents into the same pointer events touch makes (`pointerBridge.ts`). So a pour scores, logs and syncs the same way in every mode, and the Shared AR room's rules still apply.

**Hand mode choices.** MediaPipe's hand landmarker (Apache-2.0): it runs in the browser on the phone, works offline after the first use, and gives 21 points per hand, enough for a pinch and the wrist's turn. Other browser hand trackers give only a box (no wrist turn) or are older and slower on phones. The runtime and model (17.5 MB) are served by LAB-ot, kept out of the install (the service worker caches them the first time Hand is chosen), and the default build has none of the code (`check:flags`).

- Pinch: thumb tip to index tip over the palm's length, on below 0.25 and off above 0.35, over 2 frames.
- Wrist turn: counted from the angle at the grab; 45° pours, and turning back 15° re-arms it.
- Smoothing: One-Euro (1.0 / 0.02 / 1) on the cursor.
- Lost hand: about 0.2 s, then the bottle goes back.
- Speed: GPU first, then CPU, then back to Touch & mouse with a note when under 12 fps or over 80 ms per frame for 3 s.
- Privacy: the front camera shows a small mirrored preview while it is on; frames and points stay in memory in the tab ([PRIVACY §2.1](../PRIVACY-AND-SAFETY.md)).
- Not with the camera overlay or AR (they use the back camera) or in a shared room; a line says so and touch works.

| ID | Task | Files | Tests |
|---|---|---|---|
| P8-174 | Settings v6 and labels; the flag | `lib/settings.ts`, `lib/flagDefaults.ts`, `components/InteractionPicker.tsx` | `settings.test.ts` |
| P8-175 | Intent layer | `features/bench/input/intents.ts` | `intents.test.ts` |
| P8-176 | Right-drag turns the 3D view | `VirtualBench.tsx` | `bench3d.e2e.ts` |
| P8-177 | Bench keys | `BenchControls.tsx` | `bench-shared.test.tsx` |
| P8-178 | Hand logic | `input/hand.ts`, `input/hand.fixture.ts` (synthetic poses) | `hand.test.ts` |
| P8-179 | Hand runtime, toast | `input/useHandTracker.ts`, `input/handRuntime.ts`, `components/ui/toast.tsx`, `vite.config.ts`, `scripts/sync-assets.mjs` | `handAssets.test.ts`, `toast.test.tsx` |
| P8-180 | Hand on the bench | `virtual/HandLayer.tsx`, `input/pointerBridge.ts`, `Bench.tsx` | `pointerBridge.test.ts`, `hand.e2e.ts` |
| P8-181 | Switching modes mid-lesson | — | `modes.e2e.ts` |

## 4. Rules

- New strings in `en.json` and `fil.json`; the Filipino is machine-drafted ([FIL-REVIEW](../FIL-REVIEW.md)).
- No new data is stored and nothing new leaves the phone; the camera is unchanged.
- Reduced motion: no new animation; the starting spinner stops.
- The 2D bench, `VITE_FEATURE_PHYSICS=false`, the Shared AR room and Paper Mode are unchanged apart from where the toolbar sits.

## 5. Manual QA on a real phone (for the team)

- [ ] Portrait on a low-end Android (360 px wide): step card and the top of the bench on one screen; pour by thumb while holding the phone in one hand.
- [ ] Landscape on the same phone: nothing cut off; the bottom bar does not hide the pour buttons.
- [ ] Classroom light: the mat status and scan hints readable over a bright window and a dark desk.
- [ ] No tray over the camera: the cups look real size on the table, and the outline shows only while dragging.
- [ ] **Hand mode — COULD NOT RUN here (no phone, no real hand on camera):** on a low-end Android with a flag build: first use downloads and shows coaching; a pinch over a bottle picks it up; a wrist turn over a cup pours; a fist puts it back; it keeps 15 fps or more, or falls back to Touch & mouse with the note; works offline after the first use; the preview is mirrored; nothing about the hand shows in Network.
- [ ] Mat lost on purpose (cover a corner): the coaching card shows, "Place by hand" works, the bench comes back when the mat is seen again.
