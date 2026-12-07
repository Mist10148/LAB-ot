# Plan: real physics and model detail for the bench

**Status:** built 6 December 2026 (P8-48 to P8-62); `VITE_FEATURE_PHYSICS` is on by default since P8-62 (`false` turns it all off); level liquid surface and spill from real geometry built 7 December 2026 (§11, P8-81 to P8-86) · **Branch:** main · **Tasks:** P8-48 to P8-62, P8-81 to P8-86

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
| 250 mL of water | 262 g | 35.3 mm | 38.9° upright model; **32.6°** with the level surface (§11) |

A flared cup's centre of mass rises as it fills (the liquid sits in its wide top), so its static tipping angle is a little *smaller* when full. It is still much harder to knock over: it weighs 20 times as much, and a hit has to raise all of that mass over the edge. A straight beaker's centre of mass first drops as it fills (`model.test.ts`). The physics reports what the physics says.

A vessel is reported as **tipped** once:
- its tilt from vertical is above θc, and has stayed there for 200 ms; or
- its tilt is above 75° (it is lying down whatever happens next).

Its **direction** is the horizontal part of its fallen up-axis. In 2D this is the sign of the body angle, giving ±x.

A **wobble** is reported only when a contact moved a vessel more than 1° and it settled back upright. It is cosmetic, and the rules engine ignores it, as it does today.

**`landed`** fires on the first resting contact after a fall. **`stoodUp`** fires after `standUp(id)`. A stood-up vessel is placed upright back in its own spot, or where it lies if something now stands in its spot (B-146).

A tipped vessel lies where physics left it. Pour targets and the spill pool read the body pose, not the layout spot.

**No liquid simulation.** Pours stay on the pour-zone and tilt logic in `interaction.ts`. The volume a tipped vessel keeps comes from `retainedMl` and the rules engine. Since §11 the liquid's surface stays level as a vessel leans (its centre of mass moves), and `retainedMl` comes from where the vessel actually comes to rest; both are still quasi-static, with no flow or slosh.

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

## 11. Level liquid surface and spill from real geometry (P8-81 to P8-86)

### Why

Until now the model treated the liquid as a solid block standing upright on the vessel's axis, whatever the lean, and a tipped vessel kept a fixed share (body radius against mouth radius, as if every vessel lay at exactly 90° and were a cylinder). Real liquid keeps a level surface: as a vessel leans, the liquid runs to the low side and takes the centre of mass with it, so a filled vessel tips sooner than the upright model says. And where a knocked vessel comes to rest depends on its outline: a flared cup does not lie like a bottle.

### The maths (`features/bench/tilt.ts`, pure)

In the item's frame (y up its axis, x across it), a lean θ toward +x puts a point at height h = y·cosθ − x·sinθ. The inside is cut into 0.5 mm slices along the axis (the same slices as `massProps`), each a disk of inside radius r. The level surface h = s cuts a slice at the chord x = c with c = (y·cosθ − s)/sinθ, and the liquid in it is the circular segment x > c:

- area A = r²·acos(c/r) − c·√(r² − c²)
- first moment Mx = (2/3)·(r² − c²)^{3/2}

Summing A·dy, Mx·dy and A·y·dy gives the volume and the centroid. The surface height s for a volume is found by 40 bisection steps. Results are memoised per item, whole mL and whole degree (at most 512 entries).

- **Centre of mass at a lean:** `leaningCom` combines the shell (on the axis) with the liquid's centroid. Upright it matches `massProps` to within 0.3 mm (the two slicers find the level differently).
- **Tipping angle:** the smallest lean at which the combined centre of mass passes over the base edge, (x_c − r_base)·cosθ + y_c·sinθ ≥ 0, scanned by whole degrees and interpolated. At zero lean it is the old atan(r_base/h_cm).
- **Where it comes to rest:** the convex hull of the outline (mirrored, with the rim bead). A knocked vessel rolls over its base edge and on from edge to edge until its centre of mass stands over the edge it lies on. It never settles short of its tipping angle, nor on a facet shorter than 3 mm (its rounded heel or rim bead).
- **What it keeps:** the inside volume below the lowest point of the rim's inside edge at that rest angle, capped at what was in it. Less than 1 mL is a film on the wall and counts as 0.

### Wiring

- `tippingAngle` (model.ts) uses the level surface, so both engines' tip watchers use it.
- **3D (`rapier3d.ts`):** each step, an awake vessel with liquid reads gravity in its own frame. Once its lean moved by 1° (or its low side turned by about 10°), its centre of mass is set to `leanCentre` with `setAdditionalMassProperties(…, wakeUp = false)`. A sleeping body is never touched or woken.
- **2D (`planck2d.ts`):** the same with `setMassData`, the centre moved along ±x and the inertia shifted to the body origin.
- **`retainedMl` (motion.ts):** keeps its signature and now gives `keptWhenTipped`, so `knockOver`, the sandbox, Quirky and Realistic all spill the same.
- **Unchanged:** the 2D bench drawing, saved tipped sessions (the rules engine stores the spilled mL, so an old save replays exactly), and backend switching (no centre of mass is snapshotted; it is recomputed). Inertia stays the upright value about the moved centre, an approximation.

### Numbers (water, `tilt.ts` and `model.ts`, 7 December 2026)

| Vessel | Fill | Mass | CoM upright | θc upright model | θc level surface | Rests at | Kept before | Kept now |
|---|---|---|---|---|---|---|---|---|
| Cup (flared PET) | empty | 12.8 g | 28.9 mm | 44.6° | 44.6° | 74.6° (wide mouth raised) | 0 | 0 |
| Cup | 270 mL | 282 g | 37.2 mm | 37.4° | **32.7°** | 74.6° | 0 | 0 |
| Beaker 250 mL | empty | 82.3 g | 38.4 mm | 41.3° | 41.3° | 89.4° (on its rim bead) | 0 | 0 |
| Beaker | 250 mL | 332 g | 37.7 mm | 41.8° | **39.1°** | 89.4° | 0 | 0 |
| Jar | 220 mL | 371 g | 37.6 mm | 40.4° | 39.3° | 90° | 7 mL | 8 mL |
| Bottle 500 mL | 500 mL | 528 g | 79.2 mm | 20.7° | 20.5° | 90° | 121 mL | **128 mL** |
| Erlenmeyer 250 mL | 250 mL | 353 g | 35.9 mm | 48.5° | 47.7° | **100.3° (narrow neck lowered)** | 63 mL | **0** |

Two results differ from what the task expected, and the geometry is the reason:
- **A flared cup lies with its wide mouth raised (74.6°), not mouth-down.** Lying on its side it touches the tray along the line from its 57 mm base to its 94 mm rim, so the mouth end of its axis is the high end. It still keeps nothing: the inside wall along the tray is level with the rim's lowest point.
- **A conical flask keeps nothing, not much more.** Its 85 mm base and 34 mm neck put it on its cone with the neck end low (100.3°), so the liquid runs out of the neck. The old rule gave it 63 mL because it treated the cone as a cylinder.

### Tests

- `tilt.test.ts`: upright matches `massProps`; a half-full beaker at 20° has its liquid on the low side, further at 40°; a full cup's θc is more than 2° below the upright model's; rest angles; what each vessel keeps.
- Both engines: a nudged full cup's centre of mass is moved, and a sleeping one is left alone (`leanUpdates`).
- No existing expected number changed: the cup and beaker still keep 0, the bottle's share (0.255) is inside its old 0.15–0.4 range, and every hand-stepped hit (a full cup survives what tips an empty one) still holds.

## 12. Nothing passes through the tray (P8-116 to P8-124)

### Why

A knocked-over beaker or cup, its liquid and its spill looked as if they went through the table: part of the glass, the liquid left inside or the puddle sank below the tray or poked out of the wall. Each cause below was first shown by a failing test, then fixed.

### Causes

| ID | Cause | Where |
|---|---|---|
| B-170 | **Quirky turned every vessel 90° about its base centre, with no lift.** The benches turned a vessel about `outer[0][0]`, meant as its base edge, but every outline starts on the axis (`[0, 0]`), so the turn was about the base centre: a lying vessel sank by its whole radius (the cup's rim 48 mm, the jar 34 mm). Even about the true edge, a vessel wider above its base would sink (the cup's mouth is r 47 mm, its base r 29 mm). And a flask does not lie at 90° but at about 100° (§11). | `motion.ts` `poseAt`, `TIPPED_DEG`; `scene3d.tsx` `Vessel`; `Bench2D.tsx`; the dev gallery |
| B-171 | **A wobble swaying back turned about the wrong edge.** `wobbleAngle` swings negative, but the lean stayed about the base edge on the hit side, so the other edge of the base dipped below the tray (up to about 10 mm for a beaker). | `motion.ts` `poseAt` |
| B-173 | **The liquid left inside was drawn upright and turned with the vessel.** Its surface tilted with the glass instead of staying level, and could stick out of the mouth. | `Liquid3D` (`three/items3d.tsx`), `Item2D` |
| B-174 | **The spill was placed from the layout spot and the knock's direction, not from the mouth.** In 3D it lay `dir·(h + 10)` from the vessel's spot (Realistic rolls the body elsewhere), it could leave the tray, and a 0.6 mm-high circle could z-fight at a low camera or in AR. In 2D the ellipse was centred on the tray line, so half of it was drawn below the tray. | `scene3d.tsx`, `Bench2D.tsx`, the gallery |
| B-175 | **The drawn glass was up to 1.6 mm bigger than its collider.** Rapier's hull is a 16-sided polygon *inside* the circle (0.9 mm short between corners on the cup) and leaves out the rim bead (0.7 mm on the cup), so a Realistic cup could look 1.6 mm sunk while physics was right. | `physics/model.ts` `hullPoints` |
| B-172 | **A fast drag onto a cup knocked over the cup it was pouring into.** A held source sweeping over a standing vessel faster than 1.5 m/s tips it, and the cup under the spout counted. The 3D drag-pour e2e test failed this way on a Windows machine. | `interaction.ts` `PourDrag.knock` |

### The fix: one pure module, `features/bench/restPose.ts`

Both benches, AR, the camera overlay and the dev gallery use it, so drawing and tests cannot drift apart.

- **`leanLift(item, tilt)`:** turn the vessel about its base edge, then lift it so the lowest point of its *drawn* outline (the wall outline with the rim bead, `wallOutline`) touches the tray. It is used on every frame of the fall and the wobble, and at rest.
- **`restTilt(item, ml)`:** the angle it really lies at (`restAngle`, §11): about 75° for the cup, 90° for the beaker and bottle, 100° for the flask. Quirky eases to it instead of to 90°; reduced motion snaps to it.
- **A wobble never leans a negative angle:** swaying back is a lean the other way, about the other edge.
- **Level liquid:**
  - **3D:** `Liquid3D` reads its own lean from its world matrix, so Quirky, Realistic, AR and the gallery all get it. Leaning more than 1.5°, it draws the inside filled to the brim and cut by a world-space clipping plane at the level surface (`surfaceAt`, the same bisection as §11), with a flat cap from `surfaceRing`. Upright it draws as before, at no cost.
  - **2D:** `liquidSection` is the inside cut through the axis below the level surface, a Sutherland–Hodgman clip of the inner outline.
- **Spill from the mouth:**
  - **Position:** `mouthLow` (Quirky and 2D), or the rim's lowest point in world space (Realistic), gives where the mouth lies; the pool starts there, flows on along the lean, and is kept inside the tray.
  - **3D drawing:** 0.5 mm above the tray, with `polygonOffset` (factor −1, units −4), `depthWrite` off and a fixed render order, so no camera angle or mat scale makes it flicker.
  - **2D drawing:** the ellipse sits on the tray line.
- **Colliders:** the hull's rings have 32 sides instead of 16, so between corners they lie at most 0.5% of the radius inside the drawn circle (0.2 mm on the cup), and the top ring includes the rim bead. The drawn outline is then never more than 1 mm outside the collider.
- **Pouring:** a held source never knocks the vessel its spout is over (the pour target), so a quick drag onto a cup pours instead of tipping it.

### What building it taught us

- **The pivot was the axis.** `outer[0][0]` reads like the base's radius, but every outline starts at the base centre, so the old turn was about the axis. `pivotOf` now takes the widest point on the base line; the lift is a safety net on top of it.
- **A polygon around the circle tilted the jar.** The first fix stretched each 16-sided ring so it lay *around* the drawn circle. The jar's heel ring then stood 0.7 mm proud of its foot, so it lay at 88° and pressed one ring 1.1 mm into the tray. 32 sides inside the circle fixed the gap without changing any shape (the jar lies at 90°, −0.07 mm).
- **Rapier's resting depth was not the cause.** Its default allowed penetration is 1 mm, which looked like the culprit, but changing it moved nothing: the extra depth came from the hull's shape.
- **"Don't knock the cup you pour into" needs a wait.** Leaving the aimed cup out of the knock check also spared a cup a fast drag passes straight over. A hit on the aimed cup now waits: it counts if the drag goes on past the cup, and is dropped if the drag stops there to pour.
- **The 3D drag-pour e2e test had been failing on a Windows machine for this reason.** Playwright's three-step move counted as a fast hit on cup A. It passed in CI only because the 2-core runner moved more slowly.

### Numbers (7 December 2026)

Lowest drawn point of a knocked-over vessel in Quirky, mm above the tray (negative: under it):

| Vessel | Lay before | Lowest point before | Lies now | Lowest point now (shell, liquid) | Realistic after hard flicks (lowest collider point) |
|---|---|---|---|---|---|
| Cup | 90° | −47.9 | 74.6° (wide mouth raised) | 0 | ≥ −0.1 |
| Jar | 90° | −34.0 | 90° | 0 | ≥ −0.1 |
| Bottle | 90° | −32.5 | 90° | 0 | ≥ −0.1 |
| Beaker | 90° | −35.2 | 89.4° (on its rim bead) | 0 | ≥ −0.1 |
| Flask | 90° | −42.5 | 100.3° (neck lowered) | 0 | ≥ −0.2 |

"Before" counts the old turn about the base centre. The rule tests sweep every vessel empty, half full and full through every wobble sample and thirteen steps of the fall: nothing goes below −0.5 mm.

### Tests

- `restPose.test.ts`:
  - vessels: cup, jar, bottle, beaker and flask;
  - fills: empty, half and full;
  - poses: upright, every wobble sample, thirteen steps of the fall, and lying;
  - the checks: the lowest drawn point of the shell and the liquid is ≥ −0.5 mm; the liquid stays inside the inner wall and under the rim; the surface is level; the 3D ring is level and inside the wall in any lean direction; the mouth lies on the tray.
- **Realistic:** both engines are stepped after hard flicks, a backend switch, a restored tipped session and "Stand it up". Every body's lowest hull point stays ≥ −0.5 mm, and the drawn outline is never more than 1 mm outside the collider.
- **Visual:** a new gallery section, `tipped`. Each vessel lies tipped with liquid in 3D, at Low and High detail, from the default camera and from a low side camera, and in 2D. The section is in `bench.visual.ts`.
- **Unchanged:** reduced motion, `VITE_FEATURE_PHYSICS=false` (Quirky everywhere) and AR, apart from the fix. The Low ≥ 30 fps check still passes.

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
| P8-81 | Level liquid surface: `tilt.ts` maths, `leaningCom`, the tipping angle with moving liquid |
| P8-82 | Spill from real geometry: rest angle from the outline's hull, liquid kept below the rim |
| P8-83 | Rapier 3D follows the lean: centre of mass per degree, awake bodies only |
| P8-84 | planck 2D follows the lean |
| P8-85 | This section, the numbers table and the docs it touches |
| P8-86 | Visual and e2e checks with the new spill (gallery's tipped bottle) |
| P8-116 | §12: causes, design and tests for "nothing passes through the tray" |
| P8-117 | `restPose.ts`: lift, rest tilt, level liquid section and ring, mouth, lowest point (pure, tested) |
| P8-118 | Quirky lies at its real angle and is lifted, in 3D and 2D; a wobble sways about the right edge |
| P8-119 | 3D liquid with a level surface (clipping plane and cap) |
| P8-120 | 2D liquid with a level surface; 2D spill on the tray |
| P8-121 | 3D spill from the mouth, inside the tray, without z-fighting |
| P8-122 | Realistic: lowest-point checks in both engines; hull around the drawn glass; no knock on the pour target |
| P8-123 | Gallery `tipped` section and visual snapshots |
| P8-124 | Docs: this section, BUGFIX-LOG, BENCH-ART, PHASE-TASKS |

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
- Tipping of a partly filled cylindrical container (wedge of liquid, combined centre of mass, tipping criterion): Arveson, *Journal of the Washington Academy of Sciences* 104(1), https://www.washacadsci.org/Journal/Journalarticles/V.104.1a.pdf
- Centre of mass and maximum tilt of a water bottle against fill height: arXiv:2112.10585, https://arxiv.org/abs/2112.10585
- Circular segment area and centroid: https://mathworld.wolfram.com/CircularSegment.html
- Sutherland and Hodgman, *Reentrant polygon clipping*, Communications of the ACM 17(1), 1974
- three.js `Material.clippingPlanes`, `polygonOffset` and `WebGLRenderer.localClippingEnabled`: https://threejs.org/docs/#api/en/materials/Material
- The lowest point of a turned convex body is its support point in the downward direction: Gilbert, Johnson and Keerthi, *A fast procedure for computing the distance between complex objects in three-dimensional space*, IEEE Journal of Robotics and Automation 4(2), 1988
- Device hints: MDN `navigator.deviceMemory`, `NetworkInformation.saveData`, `WEBGL_debug_renderer_info`, `requestIdleCallback`
- Adaptive quality: https://drei.docs.pmnd.rs/performances/performance-monitor
- Transmission cost in three.js: https://discourse.threejs.org/t/transmission-effect-pbr-material-performance/59274
