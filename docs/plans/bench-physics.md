# Plan: real physics and model detail for the bench

**Status:** built 6 December 2026 (P8-48 to P8-62); `VITE_FEATURE_PHYSICS` is on by default since P8-62 (`false` turns it all off) · **Branch:** main · **Tasks:** P8-48 to P8-62

> Related: [ARCHITECTURE §7](../ARCHITECTURE.md#7-ar-and-3d-strategy-fallback-chain) · [BENCH-ART](../BENCH-ART.md) · [bench modes plan](bench-modes-graphics-ar.md) · [PHASE-TASKS](../PHASE-TASKS.md)

## Why

The bench moves things with hand-written rules in `features/bench/motion.ts`:
- a drag over a vessel at 500 mm/s or more wobbles it;
- at 1500 mm/s or more it tips it;
- falls follow an eased curve.

It is light and works on the cheapest phones, but it looks playful rather than real. The speed of the hand decides everything, so a full cup tips as easily as an empty one, and a slow push never moves anything.

Capable devices can afford a real rigid-body engine. This plan adds one engine per bench and a model detail setting (Low-poly, Mid-poly, High-poly). The device check picks both for each device.

Students see the two motion styles as:
- **Realistic:** the real engine.
- **Quirky:** today's `motion.ts`, unchanged.

The rules engine (`features/rules/reactions.ts`) stays the only source of truth for volumes, colours and spills. Physics only reports *that* a vessel tipped, which way, and when it was stood back up.

## 1. Physics backend interface

`features/bench/physics/types.ts` is pure and imports no three.js. Both benches drive it through `useBenchPour`.

```ts
type BackendKind = 'simple' | 'rapier3d' | 'planck2d'
interface BodySpec { id; item: ItemId; kind: 'vessel' | 'source'; x; z; volumeMl; tipped: Dir | null }   // liquids are water-dense
interface BodyPose { x; y; z; q: [x, y, z, w]; tilt; dir }   // tray mm, degrees
type PhysicsEvent =
  | { type: 'wobble'; id; dir }   // cosmetic only
  | { type: 'tipped'; id; dir }   // → bench.knock(id, 'tip', dir) → rules engine tip()
  | { type: 'stoodUp'; id }
  | { type: 'landed'; id }
interface PhysicsBackend {
  kind: BackendKind
  sync(items: BodySpec[]): void           // add/remove bodies, update fill (mass, centre of mass)
  hold(id: string | null, pose?: HeldPose): void   // kinematic target from PourDrag (pointer + tilt)
  step(dtMs: number): PhysicsEvent[]
  pose(id: string): BodyPose | null
  awake(): boolean                        // the bench redraws only while true
  standUp(id: string): void
  snapshot(): PhysicsSnapshot             // rest offsets + tipped, for live switching
  restore(s: PhysicsSnapshot): void
  dispose(): void
}
```

There are three implementations:

| Backend | Where | Style shown to students |
|---|---|---|
| `simple` | both benches | **Quirky**. It wraps `motion.ts`: knocks still come from `PourDrag` → `knocksAt`, poses from `poseAt`. The only addition is a rest offset per vessel (zero unless a Realistic world handed over a moved vessel). |
| `rapier3d` | 3D bench | **Realistic** |
| `planck2d` | 2D bench | **Realistic** |

**Event flow.** A physics `tipped` event calls the existing `bench.knock(id, 'tip', dir)`, which leads to:
1. `onKnock`
2. `PlayerPage` → `tipVessel`
3. `reactions.tip()` with `retainedMl`
4. the "tipped" state, refused pours, the a11y summary and "Stand it up", all exactly as today.

"Stand it up" also calls `backend.standUp(id)`.

**Who detects knocks.** With a physics backend, `PourDrag.knocks` is unset (contacts decide), and `drag.onChange` feeds `backend.hold()`. With `simple`, nothing changes.

## 2. Library choices

| | Gzipped | Licence | Notes |
|---|---|---|---|
| `@dimforge/rapier3d-compat` (chosen for 3D) | about 1.6 MB (wasm embedded as base64) | Apache-2.0 | Cylinder and convex-hull colliders, CCD, sleeping, kinematic position bodies, contact force events, `setAdditionalMassProperties`. Deterministic on the same machine with a fixed step. |
| `@react-three/rapier` | same engine, plus wrapper | MIT | Pins an older Rapier (0.19.2) and ties the world to a `<Physics>` React tree. |
| `planck` (chosen for 2D) | about 46 KB | MIT | Box2D in plain JS (no wasm). Resting stacks, sleep, `bullet` bodies for CCD, category/mask filters, `pre-solve`/`post-solve`. Convex polygons of up to 12 vertices. |
| `@dimforge/rapier2d-compat` | about 1.2 MB | Apache-2.0 | Too heavy for the weakest phones, which are the ones that run 2D. |
| `matter-js` | about 25 KB | MIT | No continuous collision detection (long-open issue), so fast flicks pass through thin walls; weaker resting stacks. |

Sizes are from bundlephobia (December 2026). The measured sizes of our own chunks are in §10.

**Why Rapier directly rather than through `@react-three/rapier`:**
- The 3D backend has to sit behind the same small imperative interface as the 2D and simple backends.
- It has to run headless in Vitest, so tests can step a world by hand.
- It has to run in the device benchmark before any scene is mounted.
- The compat build embeds the wasm, so it needs no Vite wasm plugins and runs in Node.

**Loading.** Each engine is loaded with a dynamic `import()` into its own chunk (`physics-rapier3d`, `physics-planck`).
- Both chunks are left out of the service-worker precache (B-137), so a device that never runs the engine never downloads it.
- A runtime CacheFirst rule keeps them offline after first use.
- Until an engine finishes loading, the bench runs on `simple`, then switches once (§7).

## 3. Units, space and real values

**Units.** The world uses SI units (m, kg, s), with gravity 9.81 m/s². Millimetres from the catalog and the tray are converted at the boundary (`MM = 0.001`).

**Space.** The world lives in tray-local space at real size. `matScale`, "Fit bench to mat", the camera-overlay scale and WebXR placement only scale or move the tray *group* that draws it. Physics never sees them, so "Move tray / Reset tray" cannot fight it.

**Masses.** Shell volume is integrated from the catalog `outer` profile and the inner wall offset (`profile.ts`), then multiplied by the material density.

| Material | Items | Density kg/m³ | Source |
|---|---|---|---|
| Soda-lime glass | jar | 2500 | Wikipedia "Soda–lime glass"; NIST RP507 |
| Borosilicate (Borofloat 33) | beaker, flask, test tube | 2230 | SCHOTT Borofloat 33 technical data |
| PET | cup, bottle | 1380 | Engineering Toolbox, "Densities of solids" |
| Polypropylene | funnel, dropper | 905 | same |
| Stainless steel | spoon | 7900 | same |
| Latex rubber | balloon | 920 | same |
| Water (lesson liquids, aqueous) | contents | 998 (20 °C) | Engineering Toolbox, "Water density" |

**Liquid and centre of mass.** Liquid mass is volume × density. The liquid is integrated in 0.5 mm slices from the inside floor up to the fill height from `levelForVolume`, so a flared cup's liquid sits higher than half its fill. Since §11 the liquid's centre of mass also moves to the low side as the vessel leans.

The combined centre of mass is:

h = (m_glass·h_glass + m_liquid·h_liquid) / (m_glass + m_liquid)

It is recomputed whenever the volume changes. A full cup therefore has a lower centre of mass and more mass, and is harder to tip than an empty one.

The mass properties are set explicitly, not from collider density:
- Rapier: `setAdditionalMassProperties` with density-0 colliders.
- planck: `setMassData`.

This is needed because a solid convex hull would put an empty cup's centre of mass far too high.

Inertia uses a thick-walled cylinder for the shell plus a solid cylinder for the liquid, both about the combined centre of mass.

**Colliders.**
- **3D:** `ColliderDesc.convexHull` of the lathe outline sampled at 16 sides, from the same `outer` points the model is drawn from. The spoon is a flattened hull with a box for the handle.
- **2D:** the front silhouette split into convex polygons of no more than 12 vertices: the body, and for bottles and flasks a shoulder and a neck.
- **Tray:** a static box the size of the tray (top face at y = 0).

**Friction and restitution.** Both engines use a single friction coefficient per pair, so we use a value between the static and kinetic friction of the pair.

| Pair | Friction | Restitution | Basis |
|---|---|---|---|
| Glass on tray (wood laminate) | 0.40 | 0.10 | Engineering Toolbox lists glass–glass μk 0.4 and wood on clean surfaces 0.2–0.6; wood-on-glass static friction is higher than wood-on-steel (Kyushu University tribology study). No standard glass-on-wood table exists, so 0.40 is a documented estimate. |
| Plastic (PET/PP) on tray | 0.35 | 0.20 | Engineering Toolbox: polystyrene on steel μs 0.3–0.35, polyethylene 0.2; plastics on wood are similar. |
| Glass on glass | 0.40 | 0.10 | Engineering Toolbox: glass–glass μk 0.4. |
| Steel (spoon) on tray | 0.40 | 0.10 | Engineering Toolbox: wood on clean metal 0.2–0.6. |
| Latex (balloon) on anything | 0.60 | 0.30 | rubber on dry surfaces 0.5–0.8 (Engineering Toolbox). |

Restitution: drop tests of a glass marble (e ≈ 0.66) and a hard plastic ball (≈ 0.69) are an *upper bound* (The Physics Factbook, "Coefficient of restitution"). A flat-bottomed vessel landing on a bench loses most of its energy, so 0.10 for glass and 0.20 for plastic are used, and stated as estimates.

How the pair values are applied:
- **Rapier:** the tray collider uses the `Min` combine rule at 1.0, so the item's own value is used against it. Item-on-item contacts use `Average`.
- **planck:** a `pre-solve` handler sets each contact's friction and restitution from the pair table.

No number is tuned to "look fun".

## 4. Stepping, sleeping and fast flicks

- **Fixed timestep and catch-up.** The step is 1/60 s with an accumulator. Catch-up is clamped to 5 steps per frame, so a slow frame never spirals.
- **Sleeping.** Sleep is on. `awake()` is false once every body sleeps, so:
  - the 3D bench's `frameloop: 'demand'` goes idle;
  - the 2D rAF loop stops.
- **Continuous collision detection.** CCD is on for vessels and the held item (Rapier `setCcdEnabled`, planck `bullet`).
- **Sub-stepping the held item.** The held item's kinematic target is also sub-stepped so it never moves more than 5 mm in one step. A 6000 mm/s flick cannot pass through a cup.
- **Determinism.** Bodies are created in sorted-id order and nothing is random, so the same input gives the same poses. Tests step the world by hand.
- **Reduced motion.** With reduced motion on, the Auto style is Quirky. A student who picks Realistic by hand gets a world that is fast-forwarded to rest (at most 180 steps) in the frame where something hit. Poses snap to their end with no sway, as `poseAt(…, still)` does.

## 5. When a vessel counts as tipped

A vessel resting on its base edge tips over once its centre of mass passes over that edge. The critical angle from vertical is:

θc = atan(r_base / h_cm)

where:
- `r_base` is the base radius, the first `outer` point;
- `h_cm` is the live, fill-dependent height of the centre of mass.

Measured with `model.ts` for the bench cup (a flared PET cup, base radius 28.4 mm):

| | Mass | Centre of mass | θc |
|---|---|---|---|
| Empty | 12.8 g | 28.9 mm | 44.6° |
| 250 mL of water | 262 g | 35.3 mm | 38.9° |

A flared cup's centre of mass rises as it fills (the liquid sits in its wide top), so its static tipping angle is a little *smaller* when full. It is still much harder to knock over: it weighs 20 times as much, and a hit has to raise all of that mass over the edge. A straight beaker's centre of mass first drops as it fills (`model.test.ts`). The physics reports what the physics says.

A vessel is reported as **tipped** once:
- its tilt from vertical is above θc, and has stayed there for 200 ms; or
- its tilt is above 75° (it is lying down whatever happens next).

Its **direction** is the horizontal part of its fallen up-axis. In 2D this is the sign of the body angle, giving ±x.

A **wobble** is reported only when a contact moved a vessel more than 1° and it settled back upright. It is cosmetic, and the rules engine ignores it, as it does today.

**`landed`** fires on the first resting contact after a fall. **`stoodUp`** fires after `standUp(id)`. A stood-up vessel is placed upright back in its own spot, or where it lies if something now stands in its spot (B-146).

A tipped vessel lies where physics left it. Pour targets and the spill pool read the body pose, not the layout spot.

**No liquid simulation.** Pours stay on the pour-zone and tilt logic in `interaction.ts`. The volume a tipped vessel keeps comes from `retainedMl` and the rules engine.

## 6. The 2D world

The 2D bench is a front view, so its world is the x–y plane. Depth rows become collision categories:

| Category | Members | Collides with |
|---|---|---|
| TRAY | tray box | everything |
| BACK | vessels (back row) | TRAY, BACK, HELD |
| FRONT | resting sources (front row) | TRAY |
| HELD | the dragged source | TRAY, BACK |

The held source collides with vessels because `Bench2D` already drags it in the vessel row (`z = row`). Resting sources stand in front and never touch vessels.

In the 2D world a knock can only go left or right. A tipped state saved from the 3D bench, with a direction toward or away from the viewer, is drawn as today: a lean by the sign of `dir.x`, or to the right when x is 0. The spill pool is drawn on the side of the lean.

## 7. Device detection, the choice, and stepping down

### Hints
These come from `lib/device-check.ts`, on top of `autoTier`:
- WebGL 2, `deviceMemory`, `hardwareConcurrency` and screen pixels (as today);
- WebAssembly: `typeof WebAssembly === 'object'` and `WebAssembly.validate` of an empty module;
- `prefers-reduced-motion`;
- data saver: `navigator.connection.saveData`, which is Chromium-only;
- the GPU name from `WEBGL_debug_renderer_info`. It is only a hint and only feeds the `hintsKey`. Firefox returns a sanitised string.

### Benchmark
It runs on the first bench open, from `requestIdleCallback` (or a `setTimeout` fallback on Safari). It stays under a second, and shows "Checking your device…" without blocking input.
- **Physics:** a typical world (4 vessels and a held bottle sweeping across them) is stepped 120 times on the real backend, and the p90 step time is recorded. This only runs when Realistic is a candidate. For 3D, it also needs data saver off, because the engine download is large.
- **Render:** 30 frames of the live bench are drawn at the candidate detail level, and the average fps is recorded.

The result is stored in `settings.deviceCheck` as `{v, hintsKey, physics3dMs, physics2dMs, fps, at}`. The check runs again when:
- `CHECK_VERSION` changes (a new app release that should re-test);
- the hints change;
- the student presses "Test my device again".

### Thresholds
- **Physics fits:** p90 step ≤ 4 ms, which is 24% of a 16.7 ms frame and leaves room for rendering.
- **Physics fails badly:** p90 step > 8 ms, or no WebAssembly for the 3D engine.
- **High-poly:** needs Auto tier High and ≥ 50 fps in the render check.
- **Mid-poly:** needs ≥ 30 fps.
- **Low-poly:** anything else.

### `chooseBenchQuality(input)` in `lib/graphics.ts`
This is the single place that decides. It is pure and unit-tested, and returns `{ detail, backend, style, reason? }`.
1. If the flag is off, the result is `simple` (Quirky), and the detail follows the tier as today.
2. **Detail:** a manual Low/Mid/High choice wins. Auto uses the tier and the render check, then the step-down cap.
3. **Style:**
   - a manual Realistic or Quirky choice wins;
   - Auto gives Realistic for Mid-poly and High-poly, and Quirky for Low-poly;
   - Auto also gives Quirky with reduced motion, with data saver on the 3D bench, or when physics did not fit.
4. **Engine:** Realistic uses `rapier3d` on the 3D bench and `planck2d` on the 2D bench. A manual Realistic falls back to Quirky only when the engine can't run at all (no WebAssembly for 3D, or the benchmark failed badly). In that case `reason` is set and Settings says so next to the setting: "Realistic physics is too heavy for this device, so Quirky is used."

### Watching while running
The fps monitor keeps running:
- in 3D, drei's `PerformanceMonitor`;
- in 2D, a small frame-time monitor that runs while bodies are awake.

When the bench can't hold its target, `usePerfCap` steps down **one level at a time**:
1. High-poly → Mid-poly → Low-poly (only when model detail is Auto);
2. then Realistic → Quirky (only when physics style is Auto).

It never steps up by itself mid-lesson.

**Switching keeps everything.** `useBenchPhysics` takes a snapshot of the old backend (each vessel's rest offset and tipped state), disposes it, and restores the snapshot into the new one. Items stay where they are, and tipped vessels stay tipped.

### Settings
- **Physics style:** Auto / Realistic / Quirky. Always shown and always selectable, whatever the model detail.
- **Model detail:** Auto / Low-poly / Mid-poly / High-poly (realistic).
- **Presets:** choosing a preset sets model detail (Low → Low-poly, Medium → Mid-poly, High → High-poly). Changing model detail by hand switches the preset to Custom, as the other graphics toggles already do. Physics style never changes the preset.
- Settings shows "Auto chose: Mid-poly, Realistic physics" and a "Test my device again" button.
- `SETTINGS_VERSION` goes from 2 to 3. The migration maps the old preset to model detail (custom → High-poly if realistic glass was on, else Mid-poly) and sets physics to Auto.
- Strings are in English and Filipino.
- `VITE_FEATURE_PHYSICS` (`lib/flags.ts`) turns the whole feature off: Quirky everywhere and no engine downloads.

## 8. Model detail

All levels are procedural, built from the same `bench/catalog.ts` dimensions, so the drawn shapes match the colliders exactly and nothing has to be downloaded. No glTF models are used.

| | Low-poly | Mid-poly | High-poly (realistic) |
|---|---|---|---|
| Sides | 16 (today's Low look) | 32 | 48 (`DETAIL_SEGMENTS`, B-135) |
| Shape | today's lathe profiles | plus visible rim lip and wall thickness | plus a rolled rim, a filleted base and rounded heel, a bottle shoulder and neck from the profile with extra points |
| Liquid | today's | simple flat surface with the existing meniscus | deeper meniscus ring |
| Glass | standard fresnel | standard fresnel with a light highlight | `MeshPhysicalMaterial` with transmission, roughness 0.05 and IOR 1.47 (borosilicate) / 1.57 (PET) |
| Shadows | baked | contact shadows | softer contact shadows (larger blur) |
| In AR | today's | today's | the same detailed shapes, with glass that needs no backdrop: standard material, fresnel rim, clearcoat-like highlight, and environment reflections from the studio Lightformers |

Changing the outline never changes outer radii or heights, so physics stays exact.

The **2D bench** gets matching levels:
- **Low-poly:** today's drawing, unchanged.
- **Mid-poly:** adds an inner wall line (wall thickness), a stronger rim ellipse and glass edge strokes.
- **High-poly:** adds a specular streak gradient, a refraction band, a deeper meniscus curve and a soft radial contact shadow.

No SVG filters are used, so frame rates stay safe.

## 9. Keeping today's behaviour

- **Quirky:** `motion.ts` keeps its behaviour, and its tests stay unchanged.
- **Reduced motion:** nothing sways, and changes snap to their end pose.
- **Other ways to interact:** Buttons only, View only, keyboard and screen readers (`BenchControls`) and "Stand it up" all work in every mode.
- **AR:** WebXR placement, the mat-anchored overlay and the camera overlay only move the tray group.
- **Rendering:** render on demand still goes idle once every body sleeps.
- **Chunks:** the 2D bench never loads three.js or the Rapier chunk. Quirky never loads an engine.

## 9b. What building it taught us

These came up while stepping the worlds by hand and in the browser, and are fixed in the code:

- **Engine tolerances are sized for metre-scale objects.** planck's collision skin defaulted to 1 cm, which floated a cup 20 mm above the tray, so the contact slop is set to 0.5 mm (skin 1 mm). A Rapier hull's triangulated base let a cup settle 1.2° crooked, so every 3D item stands on a thin cylinder "foot" under its hull (rest tilt 0.02°). These are tolerances, not changes to the physics.
- **A kinematic (infinitely heavy) held item makes mass meaningless**: an empty cup and a full one fly off the same way. The held item is instead a real body with its own mass (the source and the liquid in it), driven by a hand. The hand always manages the acceleration the pointer itself asks for, plus at most **20 N** against whatever it hits, and never moves faster than **8 m/s** (a quick flick). So a light, nearly empty bottle bounces off a full cup that it would knock over if the cup were empty.
- **The 2D front view puts the front row in the vessel row**, so a source could be picked up inside a cup, and the overlap threw cups over the edge walls (B-145). The held item now passes through whatever it was picked up overlapping until it is clear. The play area also has walls and a lid, so nothing leaves the bench.
- **Order of the device check.** Timing physics first downloaded Rapier on devices that then ended up on Low-poly. Rendering is timed first; physics is timed only if Realistic is still a candidate.

## 10. Tests and checks

- **Choice and settings logic:**
  - `graphics.test.ts`: `chooseBenchQuality` for every device profile and benchmark result:
    - a manual choice beats Auto;
    - all 12 combinations of model detail and physics style;
    - Realistic falling back to Quirky (no WebAssembly, benchmark failing badly);
    - reduced motion and data saver;
    - the step-down order.
  - `settings.test.ts`: v3 and the migration.
- **Physics, stepped by hand,** in `physics/*.test.ts` for both engines:
  - a light flick makes a full cup wobble;
  - a hard flick tips an empty cup;
  - a full cup survives a hit that tips an empty one;
  - the tip direction matches the hit;
  - nothing passes through anything at 6000 mm/s;
  - the world settles and sleeps;
  - two runs give the same poses.
- **Parity:** `bench-parity.test.tsx` checks that both benches send the same rules-engine outcome (which vessels tipped, what spilled) for the same scripted drag on the simple backend.
- **Visual:** snapshots of Low-poly, Mid-poly and High-poly in both benches.
- **Slowed CPU:** as P8-40 does, Auto picks Low-poly and Quirky, and the bench holds 30 fps.
- **Full run:** `typecheck`, `lint`, `test`, `test:e2e`, `test:visual` and `build`.

**Results (6 December 2026).**

- **Unit tests:** 108 files, 862 tests pass, among them 27 hand-stepped physics tests (both engines), 13 `chooseBenchQuality` cases, the settings v3 migration and the physics host (swap keeps a slid cup's place and the tipped state).
- **Slowed CPU, 4× (SwiftShader):** Auto times High-poly (about 5 fps) and Mid-poly (about 8–14 fps), settles on **Low-poly and Quirky**, downloads **no** engine, and holds **47–48 fps** during the balloon reaction.
- **Chunks (gzipped):** `physics-rapier3d` 1.67 MB, `physics-planck` 45 kB, both out of the precache. Entry chunk 29.4 → 30.0 kB, lesson player 34.0 → 34.8 kB, 3D bench 327.8 → 328.6 kB.
- **In the browser** (flag on, both benches): a fast flick across five empty cups scatters them and reports each tip to the rules engine ("Cup A: tipped over"); "Stand it up" sets a cup upright where it lies; a drag-pour into cup A still pours; the 2D bench loads planck and never Rapier or three.js; contact shadows follow the cups to where they rest.

## Tasks

| ID | Task |
|---|---|
| P8-48 | This plan and the task list |
| P8-49 | Physics flag, settings v3, migration, strings |
| P8-50 | Backend interface, simple backend, `useBenchPour` wiring (Quirky = today) |
| P8-51 | Physical model: mass, centre of mass, materials, tipping (pure, tested) |
| P8-52 | planck 2D backend and hand-stepped tests |
| P8-53 | 2D bench on the backend: driver, poses, categories |
| P8-54 | Rapier 3D backend and hand-stepped tests |
| P8-55 | 3D bench on the backend: driver, demand frameloop, AR |
| P8-56 | Model detail in 3D |
| P8-57 | Model detail in 2D |
| P8-58 | Hints, benchmark, `chooseBenchQuality`, step-down, Settings UI |
| P8-59 | Live backend switching that keeps positions and the tipped state |
| P8-60 | Visual snapshots per detail level; slowed-CPU Auto check |
| P8-61 | Docs: ARCHITECTURE §7, BENCH-ART, motion.ts header, CREDITS |
| P8-62 | Turn `VITE_FEATURE_PHYSICS` on by default (only if everything is green by 9 December) |

## Sources

- Rapier JS user guide (rigid bodies, colliders, determinism, getting started): https://rapier.rs/docs/user_guides/javascript/getting_started_js
- Rapier JS source, `collider.ts` and `event_queue.ts`: https://github.com/dimforge/rapier.js
- planck.js docs (body, fixture, contacts) and `Settings.ts`: https://github.com/piqnt/planck.js
- Bundle sizes: https://bundlephobia.com (rapier3d-compat, rapier2d-compat, planck, matter-js)
- matter-js tunnelling issue: https://github.com/liabru/matter-js/issues/5
- Densities: https://www.engineeringtoolbox.com/density-solids-d_1265.html, https://www.schott.com/en-us/products/borofloat/technical-details, https://en.wikipedia.org/wiki/Soda%E2%80%93lime_glass
- Water density: https://www.engineeringtoolbox.com/water-density-specific-weight-d_595.html
- Friction: https://www.engineeringtoolbox.com/friction-coefficients-d_778.html
- Restitution (drop tests): https://hypertextbook.com/facts/2006/restitution.shtml
- Centre of mass of a partly filled can: https://lecdem.physics.umd.edu/b/b1/b1-18.html
- Device hints: MDN `navigator.deviceMemory`, `NetworkInformation.saveData`, `WEBGL_debug_renderer_info`, `requestIdleCallback`
- Adaptive quality: https://drei.docs.pmnd.rs/performances/performance-monitor
- Transmission cost in three.js: https://discourse.threejs.org/t/transmission-effect-pbr-material-performance/59274
