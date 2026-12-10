# Plan: full-screen camera with controls on top, and labels on the AR objects

**Status:** built behind `VITE_FEATURE_FULLSCREEN_CAMERA` (off) on 9 December 2026; e2e and snapshots open · **Branch:** `main` · **Tasks:** P8-283 to P8-294

> **Update, 10 December 2026 (P8-331):** `VITE_FEATURE_FULLSCREEN_CAMERA` is on by default, so the demo build has the full-screen camera, including on the Red Cabbage mat card. What follows records the plan as it was written.
> Related: [bench-ux-research](bench-ux-research.md) (the current camera and AR layout, P8-163 to P8-168) · [bench-modes-graphics-ar](bench-modes-graphics-ar.md) · [hand-mode](hand-mode.md) (Task 6 builds on this layout) · [SHARED-AR](../SHARED-AR.md) · [BENCH-ART](../BENCH-ART.md)

**Flag:** `VITE_FEATURE_FULLSCREEN_CAMERA`, **off by default until after the 12 December demo**, because the demo's Red Cabbage card uses the camera overlay on the printed mat ([DEMO.md](../DEMO.md)). With the flag off every camera view looks and works as it does today. The label setting (Task 5) is always there, but its default keeps today's look.

## Why

On a laptop or tablet the camera is a box inside the page (`h-[min(55vh,420px)]`), with the step card, the overlay buttons and the mat status around it, so the picture is small and the group looks between the screen's parts. A phone stacks the controls below the picture. In a full-screen camera, the picture is the bench and every control floats on it.

## 1. Research (ideas only: no art, icons or text are copied)

Read on 9 December 2026.

| Source | What it says | What LAB-ot takes |
|---|---|---|
| Google ARCore design, UI elements and UX — <https://developers.google.com/ar/design/interaction/ui>, <https://developers.google.com/ar/design/interaction/ux> | Keep 2D UI to a minimum and avoid full-screen takeovers the person did not choose; icons that need no reading (an arrow or hand, not the word "swipe"); support portrait and landscape and rotate the UI without cropping the camera; plain error states ("too dark", "moving too fast") | Full screen only when the group taps **Full screen**; icon buttons with short labels; both orientations; the mat messages stay plain |
| Google, "Best practices for mobile AR design" — <https://blog.google/products/google-ar-vr/best-practices-mobile-ar-design/> | Design for the space around the phone; let people move; keep the important UI in reach of thumbs | The action bar along the top on a laptop, along the bottom edge's thumb zone on a phone (the sheet's peek), corners for rarely used toggles |
| Apple HIG, Augmented reality — <https://developer.apple.com/design/human-interface-guidelines/augmented-reality> | Hide unrelated UI while a coaching view shows; let people reset; keep controls in screen space, translucent, reachable | The mat coaching card replaces the top bar while it shows; "Place by hand" stays one tap away |
| Nielsen Norman Group, AR in e-commerce — <https://www.nngroup.com/articles/augmented-reality-ecommerce-guidelines/> | Icons are found more easily with a text label; say what will happen before the camera prompt | Every round button has a visible label on a laptop and an accessible name everywhere; the entry button says the camera will open |
| model-viewer annotations — <https://modelviewer.dev/examples/annotations/> | Hotspots are anchored in 3D but drawn as HTML; leader lines drawn on an overlay cannot be hidden behind the model | Labels are HTML cards placed from 3D anchors (sharp text, screen readers, zoom), with a short leader line; we accept they draw on top |
| ZapWorks, hotspots on a tracked 3D model — <https://docs.zap.works/studio/project-templates/image-tracking/hotspots-tracked-3d-model> | Tappable hotspots on parts of a tracked model, each opening its own content | Tap a bottle or cup for its label; the top buttons can jump to a part |
| Kivicube web plugin — <https://www.kivicube.com/docs/en/web-plugin/guide/what-is-kivicube> | The host page owns the scan, loading and photo UI around the AR view; options hide the default scan UI | Our own scan and loading states stay ours (the mat pill and coaching) |
| 8th Wall status (2026) — <https://www.utsubo.com/blog/webar-brand-campaigns-guide> | Hosted 8th Wall services are shutting down; vendors suggest moving to other stacks | Another reason to stay on our own three.js + marker stack, which needs no vendor and works offline |
| Hand-size depth and image-space occlusion for grabbing — Frontiers in VR 2023 (<https://www.frontiersin.org/articles/10.3389/frvir.2023.1169313/pdf>), GrabAR (<https://ar5iv.arxiv.org/html/1912.10637>) | Hand distance from an RGB camera from the hand's size; occlusion done in image space | Used in Task 6 ([hand-mode](hand-mode.md)) |

## 2. Task 4: full-screen camera layout (P8-283 to P8-288)

### Which views

| View | Today | Full screen? |
|---|---|---|
| 3D bench **camera overlay** and the **printed-mat AR** (`VirtualBench.tsx`, `useMatTracking`) | A box in the page, controls below | **Yes** |
| WebXR **AR panel** (`ArPanel.tsx`) | Already full screen (immersive), plain panels top and bottom | **Yes**: the same regions and buttons as the overlay |
| Real / Improvised lesson camera (`CameraView.tsx`, detection boxes) | Full-width box, boxes in % of the uncropped picture | **Yes**, with `object-fit: cover` and boxes mapped through the crop |
| Finder scan (`ScanPanel` → `CameraView`) | Same component | **Follows** (same component, one switch) |
| Paper Mode photo | Paper Mode is out of scope; its corner maths needs the whole page in view | **No** |

### Layout

```
Phone (portrait)                      Laptop / tablet (landscape)
┌──────────────────────────┐          ┌───────────────────────────────────────────────┐
│[✕]  (◉)(⊕)(▶ Next)  [🔇] │ top bar  │[✕ Back]   (Vinegar)(Soda)(Spoon)(▶ Next)  [🔇][⇄]│
│                          │          │                                               │
│     camera, cover        │          │              camera fills screen              │
│     3D bench on the mat  │          │           3D cups on the printed mat          │
│                          │          │                                               │
│[✋/👆]               [⇄] │ corners  │[Place by hand]                    [Interaction]│
│┌────────────────────────┐│          │        ┌───────────────────────────┐          │
││ ▔▔ Step 2 of 4         ││ sheet    │        │ ▔▔ Step 2 · Pour vinegar  │ sheet,   │
││ Pour vinegar into B    ││ (peek)   │        │ [Check my step] [Ask AI]  │ centred  │
││ [Check my step][Ask AI]││          │        └───────────────────────────┘ max 560px│
│└────────────────────────┘│          └───────────────────────────────────────────────┘
└──────────────────────────┘   safe-area insets on all four sides; sheet: peek / half / closed
```

- **`CameraStage`** (`components/camera/CameraStage.tsx`): `position: fixed; inset: 0`, black behind the picture, `env(safe-area-inset-*)` padding, slots for the top bar, the four corners and the sheet. `role="dialog"`, `aria-modal`, a label ("Camera view: step 2 of 4"), focus kept inside and returned to the button that opened it.
- **Getting in and out:** a **Full screen** button where the camera box is today. **Exit** (top left) or **Esc** returns to the page on the same step. The browser Fullscreen API is asked for where it is allowed (it is not on iPhone Safari); the fixed layout works without it.
- **Readable over any picture:** round 48 px buttons with a solid fill and a 2 px outline; labels on a `bg-black/70` backdrop; the sheet is a solid surface. 4.5:1 contrast is measured on the button fill, never on the camera.
- **The sheet** holds the step card, hints, Check my step, Next and Ask the AI. It has three heights (peek, half, closed) by a handle, a button and the keyboard; it never covers the middle third of the screen in peek.
- **Nothing new underneath:** the same `BenchControls`, `CheckFeedback`, `AiTeacherPanel` and Shared AR rules render in the slots. Scoring, logging and room rules don't change.
- **Reduced motion:** the sheet and the buttons appear without sliding.

### Task IDs

| ID | Work |
|---|---|
| P8-283 | `CameraStage` shell: slots, safe areas, focus, Esc, Fullscreen API, entry button |
| P8-284 | Bench camera overlay and mat AR inside the stage: sources and Next in the top bar, toggles in the corners, the mat pill and coaching on top |
| P8-285 | WebXR `ArPanel` in the same regions and buttons |
| P8-286 | `CameraView` with `object-fit: cover` and `coverTransform()` for the detection boxes (wide, tall and square frames tested); the Finder follows |
| P8-287 | The step sheet: step card, Check my step, Next, Ask the AI in the sheet; nothing duplicated |
| P8-288 | e2e (enter, pour, check, next, Esc and Exit back to the same step) at phone, tablet and laptop sizes; visual snapshots `camera-stage-{phone,tablet,desktop}` from a still picture |

## 3. Task 5: labels, short descriptions and what to do (P8-289 to P8-294)

```
         ┌───────────────────────────────┐
         │ Vinegar · bottle              │  ← card anchored to the bottle, faces the camera
         │ A weak acid from the kitchen. │
         │ ▶ Pour 10 mL into Cup B       │  ← "what to do" only for this step's source
         └──────────────┬────────────────┘
                        │ leader line
            ◯◯◯  (pulsing ring on the source)  ─ ─ ─ ➜  Cup B (arrow to the target)
  On pass:  ┌──────────────────────────────┐
            │ ✓ Done! Next: pour soda water│  (polite live region, 3 s)
            └──────────────────────────────┘
```

- **Content** (`labelContent(item, lesson, step, locale)`, pure): the name from the lesson's vessel or source label, then `materials.json`; one line from `almanac.json`, then the Lab Book tool's `about` (`labbook.json`); "what to do" from the step's bench check and the source's `into` and `pourMl`. English and Filipino.
- **Placement** (`placeLabels(anchors, viewport)`, pure): project each anchor to the screen, then a greedy pass from the top pushes overlapping cards down, keeps them inside the screen and the safe area, and draws a short leader line back to the anchor. Tested for anchored, no overlap and in bounds.
- **When they show:** tap or hover an object (bottle, cup, jar, tool). Setting **Show labels: On / Only on tap / Off** (Settings → Graphics, and the Bench tools sheet). The migration maps today's `labels3d` on to **On** and off to **Off**, so nothing changes for the demo.
- **Guidance:** a ring on the step's source (pulsing; still with reduced motion) and an arrow to its target cup; "Done! Next: …" when Check my step passes. The top-bar buttons jump to a part (focus and label it) or the step.
- **Narration:** an optional short spoken line per label and step, through the voice the app already has (`lib/speech.ts`), with the mute toggle in the corner. **Muted by default**, and silent when the teacher turned voice off for the assignment.
- **Where:** camera overlay, mat AR, WebXR (DOM overlay) and the plain 3D bench; the 2D bench shows the same line as text under the bench.

| ID | Work |
|---|---|
| P8-289 | `labelContent` and its strings |
| P8-290 | `placeLabels` (anchored, no overlap, in the screen) |
| P8-291 | Tap/hover labels on the 3D bench and in the camera views; the Show labels setting (settings v7 migration) |
| P8-292 | Ring, arrow, "Done! Next", jump buttons |
| P8-293 | Narration with the mute toggle, muted by default |
| P8-294 | 2D text fallback; tests; snapshots `labels-3d-desktop`, `labels-camera-phone` |

## Edge to edge, with Lab-ot's own controls (10 December 2026, board F8)

The stage now fills the whole screen and every control floats on the picture:

- **Top:** Exit, Sound and Labels (`components/camera/StageChrome.tsx`). Sound mutes bench sounds and read-aloud for this camera session only (`lib/stageMute.ts`); the saved Sounds and Voice settings are untouched, and it turns off when the stage closes. Labels cycles Show labels (On, Only on tap, Off).
- **The lesson** (PlayerPage only, through `StageLessonProvider`): the five stages as one stepper (done stages go back to their first step, the current one is the large yellow disc, later ones are locked) and the current step with read-aloud and the full instruction. Going back uses `goToStage` in `usePlayer`, backwards only (`stageJump`), so no Check or safety step is skipped.
- **Bottom:** the lesson's own bar (Back, Ask, Check, Next) floats over the picture: `body[data-camera-stage] [data-player-bar]` in `index.css`. Back and Ask are round; Check and Next stay wide.
- **The bench's controls** sit in a sheet just above the bar. The bench's sheet starts closed (one "Show controls" pill) and opens itself when it holds an error, scrolled so the error is in view (on a phone it can sit below the sheet's fold); the lesson camera's sheet starts open, since it carries the step's status lines. The bench's tool button moves into that sheet; Exit replaces the camera switch.
- **Overlays in the picture** (mat status, restart, hand) start under the top controls: `--stage-top`, measured by the stage.
- **Phone on its side:** tools down the left, the stepper and step on the right with Check under them, the sheet by the tools.
- **Laptop** (`desk`): the picture fills the whole window too (round 3 replaced the 25rem side panel). The stages and step sit level with the top buttons, the sheet floats at the bottom right and the bar at the bottom middle.
- **The step's tasks** (round 3): the safety reminders, the checklist, Read colours and what Check said move into the top of the open sheet (`StageTasks` in `CameraStage.tsx`), so the group never has to leave the stage to act on them. The sheet opens itself while a reminder waits or Check's answer is not correct.
- **The colour check** keeps the top of the picture clear for the white paper box: the stage shows the step line only, without the stepper (`compact`). A long step scrolls inside its card instead of running under the bar.
- **No picture** (the camera blocked, missing or on an http:// link): the bench keeps its own backdrop and shows one card with the reason, Try again and Turn off; the mat hint shows only once the camera is on.
- **Fit:** the 3D tray fits and centres in the part of the picture the controls leave free (`freeArea`, `camera.setViewOffset`). Its labels keep about 11 px text and show the cup's name only when there is no room for what is in it.
- **2D and 3D:** the sheet has the view switch; choosing 2D leaves the stage for the 2D bench (a drawing cannot sit on the camera picture).
- **A plain http:// link:** the camera card says the camera needs the https:// link instead of "unsupported" (`player.cameraInsecure`).
- **Not on the stage yet:** Shared AR keeps its own room controls (`Bench.tsx` leaves `shared` out).

## Where it stands (9 December 2026)

| ID | State |
|---|---|
| P8-283 | Done: `components/camera/CameraStage.tsx`, the flag, all four flags off by default. With the flag off the stage adds no element |
| P8-284 | Done: the bench camera overlay and mat AR render inside the stage |
| P8-285 | Done: the WebXR `ArPanel` uses the same regions |
| P8-286 | Done: `features/camera/cover.ts` (`coverBox`), `CameraView` can fill and crop; tested for wide, tall and square frames |
| P8-287 | Done: the same `BenchControls`, `CheckFeedback` and AI panel sit in the slots |
| P8-288 | Open: `e2e/camera-stage.e2e.ts` in the 4175 flag build; snapshots `camera-stage-*` |
| P8-289, P8-290 | Done: `features/ar-labels/` `labelContent` and `placeLabels`, unit tested |
| P8-291 | Done: label cards on the 3D bench; Show labels (On, Only on tap, Off), settings v7 |
| P8-292, P8-293 | Done: ring, arrow, "Done! Next", Parts buttons; read-aloud muted by default |
| P8-294 | Partly: the 2D text line and the plain 3D bench. Not yet in WebXR; snapshots `labels-*` open |

## Still open

- Every view on a real phone and tablet, and in a dim room.
