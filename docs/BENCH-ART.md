# Bench Art Guide

How every item on the virtual bench looks and behaves, in 2D and 3D. Read it before you add an item, a liquid state or an effect. The bench must look like one tidy, well-made educational app, never like placeholder shapes.

> Related: [ARCHITECTURE §7](ARCHITECTURE.md#7-ar-and-3d-strategy-fallback-chain) · [plan: bench art (Step 1)](plans/bench-art-step1.md) · [LESSON-SPEC §16](LESSON-SPEC.md#16-virtual-bench-virtual) · [TESTING](TESTING-AND-EVALUATION.md)

---

## 1. The main rule: chemistry and visuals are separate

```mermaid
flowchart LR
    U[Pour: drag, tilt, tap or button] --> I[interaction.ts + motion.ts<br/>pour zones, levels, knocks]
    I -->|requestPour| E[reactions.ts<br/>the rules engine]
    E -->|BenchEvent: state, volume, effects, timing| P[PlayerPage<br/>progress + colour checks]
    P --> B2[2D bench: animates]
    P --> B3[3D bench: animates]
```

- **The rules engine alone decides what a mix produces** (`features/rules/reactions.ts`, driven by the lesson's `virtual` block). It returns the new contents, the liquid state, the effects (fizz, bubbles, precipitate, inflate) and their timing.
- **Both benches only animate the engine's result.** They never decide a colour, a level or a reaction, and they never show a result the engine didn't return. Colours come from the shared liquid table (`features/bench/liquids.ts`); sizes come from the shared item catalog (`features/bench/catalog.ts`).
- **Every pour goes through one path** (`features/bench/interaction.ts` → `requestPour`), whether it came from a drag, a tilt, a tap or a button. A test checks that the 2D and 3D benches send the same engine calls for the same actions.

## 2. The look

Clean, friendly, slightly stylised realism. Real proportions and real materials (clear PET, glass, latex), but tidy: no scratches, labels or brand marks, no grime, no clutter. Bright and warm like the rest of LAB-ot ("sinag" is a ray of light), suitable for children.

- The bench is a **light lab tray** on a soft, warm backdrop, so coloured liquids read clearly. Liquids on a dark background are hard to read, so even the dark theme keeps a light tray.
- **Brand colours are for states, not objects.** Blue (`--color-brand-*`, Direction E) marks the chosen source; sun (`--color-sun-*`) marks a drop target and the last cup poured into. Apparatus itself is neutral (clear plastic, glass, steel, white latex-free plastic).
- **Motion is gentle and physical:** eased moves (no jumps), liquids that settle, bubbles that rise. Nothing bounces for show.

## 3. Colours

| What | Source | Rule |
|---|---|---|
| Tray, backdrop, labels, highlights | Theme tokens in `src/index.css` (`--surface`, `--surface-2`, `--line`, `--ink`, `--color-brand-*`, `--color-sun-*`) | Never hard-code a UI colour in a bench component. 3D reads the same values through `features/bench/palette.ts`. |
| Liquids | **One table in code:** `features/bench/liquids.ts` | Every state the engine can return has an entry: a text name (EN/FIL), an sRGB colour, an opacity and a turbidity. Red-cabbage bands are taken from the lesson's `colorTable`, so the bench, the colour reader and the chart never drift. |
| Apparatus | `features/bench/catalog.ts` (`material`) | Clear PET and glass are near-colourless with a faint cool tint; latex is warm white; steel is a light neutral grey. |

**Reference colours and their sources** (in `liquids.ts`, with a note on each entry):

| State | Colour | Source |
|---|---|---|
| Red-cabbage pH series: red, pink-red, violet, purple, blue, blue-green, green, yellow | The lesson's `colorTable` RGB values | RHS School Gardening colour chart [R82], University of Warwick outreach sheet [R92], RSC Education practical [R93]. *Placeholders until P3-06 calibrates them with our own extract under classroom light.* |
| Raw red-cabbage extract | Deep violet-purple | Same sources: the unreacted extract is purple-violet (about neutral). |
| Water, vinegar, calamansi juice, soapy water, baking-soda solution | Near-clear tints; soap and baking soda are slightly cloudy | Observed household liquids. |
| Iodine (amber-brown) and iodine–starch (blue-black) | Amber-brown; blue-black | Iodine test for starch with diluted povidone-iodine [R99, R100]. Used by the starch test lesson. |
| Cloudy white (`chalk`) and sugar water | Opaque off-white; near-clear | Milky limewater and starchy rice or kamote washing water look the same off-white; sugar water is observed clear. Used by the starch test lesson. |

**Colour management.** All table colours are sRGB. three.js converts them to linear for lighting (`ColorManagement` on), renders with `NeutralToneMapping` (chosen on purpose: it keeps mid-range hues close to the input, where ACES shifts reds and blues) and outputs sRGB. A unit test checks that each table colour, after the tone curve at the bench's exposure (1.1), stays within ΔE00 7 of the table value (most are under 5; the darkest, raw extract and iodine–starch, are the furthest). 2D uses the table colour directly.

## 4. Light and shadow

One light setup for both benches, so a student switching views sees the same scene:

| Light | Direction | Strength | 3D | 2D |
|---|---|---|---|---|
| **Key** | From the upper left, in front: azimuth −35°, elevation 50° | 1 | Directional light, soft | Highlights on the upper-left of every item |
| **Fill** | From the right | 0.35 × key | Directional light, no shadow | Right side of glass slightly darker |
| **Rim** | From behind, above | 0.5 × key | Directional light | Thin bright edge on the back rim |
| **Environment** | Studio softbox shapes in a warm room | — | drei `Environment` with `Lightformer`s built in code (no HDRI file, works offline) over a warm base colour, so glass never reflects black | — |

- **Shadows fall down and to the right**, soft, and always touch the item's base: nothing floats. 3D uses `ContactShadows` (High and Medium) or a baked radial shadow image (Low). 2D uses a blurred ellipse under each item, offset 2 px right.
- In **AR**, WebXR light estimation replaces the key and environment when the phone supports it, so items match the room.

## 5. 2D drawing rules

The 2D bench is drawn like `StepIllustration.tsx`, scaled up:

| Rule | Value |
|---|---|
| Outline | `currentColor`, **2.5 px** at the bench's 360-unit view box, `stroke-linecap` and `stroke-linejoin` **round** |
| Corner rounding | Rims and bases have a 1.5–3 px radius; no sharp 90° corners on apparatus |
| Layers, back to front | shadow → back wall → liquid → meniscus → front wall → highlight → outline → label |
| Glass and plastic | A light vertical gradient (`--surface` at 35% → 15%), so the liquid shows through |
| Liquid | The table colour with a slight top-to-bottom darkening; a curved (meniscus) top edge |
| Highlight | One **1.5 px** stroke at 60% white along the upper-left side, plus a short rim glint |
| Vector only | No bitmaps, so it stays sharp at every size and in print |

Gradient and filter ids are scoped per item (`useId`), so several items never share or override each other's paint.

## 6. Labels

- **Font:** Inter (the app font), weight 600, **13 px** in 2D at phone size; 3D labels are drawn in Inter on a canvas once the font has loaded.
- **Backing pill:** every label sits on a rounded pill of `--surface` at 92% opacity with a 1 px `--line` border (dark theme: `--surface-2`). The pill keeps text at **WCAG AA (≥ 4.5:1)** over any scene and over the camera feed.
- **Placement:** centred above the item's rim, never over the liquid. The chosen item's pill turns sun-yellow; the text stays `--ink`.
- **Never colour alone:** each liquid state also has a text name, shown in the aria-live summary ("Cup A: pink-red") and on the label ("A · pink-red" when space allows).

## 7. Real objects

**Bench models (P8-203, December 2026).** The cup, bottle, extract jar, beaker, Erlenmeyer flask, test tube, dropper and tray are original models built by `scripts/build-bench-assets.py`, headless with Blender 5.2 (`blender -b --factory-startup --python-exit-code 1 --python scripts/build-bench-assets.py`). The script, not a live Blender session, is the source of truth: two runs give byte-identical files. It reads `assets/blender/profiles.json`, which `bench-assets.test.ts` keeps equal to the catalog (`npx vitest run bench-assets -u` refreshes it after a catalog change), and writes `assets/blender/<item>.blend`, `apps/web/public/bench/<item>.glb` (High-poly) and `<item>-mid.glb` (Mid-poly). The files are Y-up, in metres, with the pivot at the base centre, and hold geometry only (no textures, UVs, materials or animation): the bench keeps its own glass and tray materials (§8). A vessel file holds `<item>_outer` (the outside and rim bead) and `<item>_inner` (the inside), so the check can compare each with the catalog; the app merges them. No brand, no label.

The glassware and the dropper (UI/UX round 2) keep the catalog outline and add what makes each read as lab ware, each in a declared band the check leaves out: the beaker's pour spout (to the side, the last 10 mm under the rim), raised graduation marks every 50 mL to 250 mL on the beaker and flask (the 100 and 200 mL marks longer), a flared rim on the flask (last 4 mm) and the test tube (last 5 mm), and on the dropper a collar where the bulb meets the stem and stem marks every 0.25 mL. Marks face the bench camera (glTF +Z). The mark heights come from the same volume sum as `levelForVolume`, so a liquid filled to 100 mL meets the 100 mL mark. These four were built with Blender 5.3; the older files were left as they were (a 5.3 rebuild changes their bytes, not their shapes).

| Model | Features | Triangles High / Mid (budget) | Bytes High / Mid |
|---|---|---|---|
| Cup | Rolled rim bead, 0.4 mm wall, recessed base with a moulded foot ring and a stacking ledge | 1,920 / 960 (2,500 / 1,200) | 40,736 / 21,164 |
| Bottle | 0.45 mm wall, helical neck thread and support ring, shoulder, wavy grip panel (four grooves), five-foot petaloid base | 7,296 / 3,968 (8,000 / 4,000) | 147,700 / 82,400 |
| Jar | 5 mm glass base with a slight punt, helical thread on the 58 mm mouth, rounded shoulder | 4,128 / 2,112 (5,000 / 2,500) | 83,812 / 46,024 |
| Tray | Moulded raised edge round a flat floor at −0.5 mm | 788 / 436 (2,000 / 800) | 18,568 / 10,700 |

The outer and inner outlines stay within ±0.5 mm of the catalog outside the declared feature bands (the cup's foot and stacking ledge, the bottle's petaloid base, grip panel and thread, the jar's punt and thread, every rim bead). The measured gap is 0.000 mm, and an injected 0.6 mm drift fails the check. Grip grooves are 0.8 mm deep and petaloid valleys lift 1.1 mm, inside the 1.05 mm and 1.6 mm the liquid keeps from the outer skin, so liquid never shows through a wall. The tray model is built at the red-cabbage size (726 × 244 mm) and stretched to the layout within ±15 %; further off (other lessons) and on Low the procedural tray is drawn. Low and 2D keep the procedural shells, and so does any item while its model loads or if it fails to load. The service worker precaches the models (+293 KiB). Blender QA (`qa_check`): no errors; the one warning is close opposing faces in the thin cup and bottle walls, which is the real wall thickness. The tray's lowest point is −16.5 mm because its top sits at −0.5 mm, as the procedural tray's does. Clay review sheets are in `runs/evidence/blender/`.

All sizes are real, in millimetres, in **one catalog** (`features/bench/catalog.ts`) that both benches read. 3D is in metres (1 unit = 1 m); 2D draws the same profile at a fixed px-per-mm scale. Round items are built from their outline profile (`LatheGeometry` in 3D, the same outline in 2D): rim lip, base thickness, taper, shoulder and neck, with edges bevelled slightly so they catch light.

| Item | Real reference | Size (mm) | Capacity |
|---|---|---|---|
| Clear plastic cup | 9 oz PET squat cup [R95] | Ø 95 top, Ø 57 base, 73 high | 270 mL to the fill line |
| Shallow dish | Small saucer or plastic lid | Ø 120 top, Ø 70 foot, 18 deep | 90 mL |
| Glass jar | Small jam jar | Ø 68, 90 high, Ø 58 threaded mouth | 250 mL |
| Plastic bottle | 500 mL PET water bottle | Ø 65, 205 high, Ø 25 neck | 500 mL |
| Spoon | Teaspoon | 135 long, 40 × 28 bowl | 5 mL |
| Funnel | Small kitchen funnel | Ø 75 mouth, 85 high, Ø 10 stem | — |
| Dropper | 3 mL plastic pipette | 150 long, Ø 15 bulb | 3 mL |
| Balloon | 9″ latex balloon | Ø 24 × 55 flat; grows as it fills | 15 mL of powder (2 teaspoons of baking soda) |
| Beaker | 250 mL low-form beaker | Ø 70, 95 high | 250 mL |
| Erlenmeyer flask | 250 mL flask | Ø 85 base, Ø 34 neck, 140 high | 250 mL |
| Test tube | 16 × 150 mm | Ø 16, 150 high, round bottom | 25 mL |

**On the printed mat ("mat fit", Job A).** When the camera overlay finds the printed reference mat, the bench is drawn smaller by **one uniform factor** so all of it fits the A4 paper (`features/bench/matFit.ts`). Cups A–E stand exactly on the printed cup circles (positions from `features/print/matLayout.ts`, the single source of truth for the mat), sources stand in a row along the mat's near edge, clear of the corner markers, and the paper replaces the tray. The factor is the smallest one that fits every source of the lesson (so it stays the same from step to step), never below **0.5**: about 56% for red cabbage and 78% for the balloon lesson. The status line says so ("Shown at 56% size to fit the mat"). Volumes, levels and the reaction engine stay in real mL: only the drawing is smaller. The free 3D view, the 2D bench and WebXR stay at real size. **Settings → Graphics → Fit bench to mat** (on by default) turns it off.

**Liquids** sit 0.6 mm inside the inner wall, have a curved meniscus (about 1.5 mm rise at the glass), and their height comes from the tracked volume through the item's inner profile. For example, **50 mL in the cup is about 2 cm deep**. The surface stays level when a container tilts. A held source shows what it still holds: half its capacity at the start, less what it has poured, never below 15 % (P8-196). Its surface stays level and its volume unchanged at any tilt from 0° to 120° (`surfaceHeight`, `surfaceRing`). **Slosh** (P8-200, `features/bench/slosh.ts`): the surface leans from the vessel's acceleration as a damped spring (2.5 Hz, damping 0.35), bounded below the rim, and is level again within about a second of stopping.

## 8. Materials by preset and model detail

The preset sets the **model detail** (P8-56, P8-57): High → **High-poly (realistic)**, Medium → **Mid-poly**, Low → **Low-poly**. A student can also pick the model detail by hand (Settings › Graphics), which switches the preset to Custom. All three are built from the same catalog dimensions, so the drawn shapes always match the physics colliders. Mid-poly and High-poly draw the cup, bottle, jar, beaker, flask, test tube, dropper and tray models (§7); Low-poly downloads nothing.

| | High-poly (High) | Mid-poly (Medium) | Low-poly (Low) |
|---|---|---|---|
| Glass and plastic | `MeshPhysicalMaterial`: transmission 1, thickness from the wall, ior 1.5, roughness 0.04, soft specular edge | `MeshStandardMaterial`, fake see-through (rim-brightened, opacity 0.25) | Same as Mid-poly |
| Glass in AR and over the camera | Glossy physical glass without transmission (nothing behind it to refract, and it would cost a full extra pass): clear-coat, studio reflections, a fresnel edge | Same as on the bench | Same as on the bench |
| Segments around | 48 | 32 | 16 |
| Shadows | `ContactShadows`, softer and wider (blur 3), re-rendered only when something moves | `ContactShadows` (blur 2) | A baked radial shadow image |
| Environment | Lightformer studio (256 px) | Same | Same, 128 px |
| 2D drawing | Mid-poly, plus a broad soft reflection on the right and a faint refraction band inside the left wall | The drawing below, plus the wall's inside face (its thickness) and a firmer rim | The drawing as it always was |

The one table of segments is `DETAIL_SEGMENTS` in `lib/graphics.ts` (B-135). The 2D detail layers are gradients and paths only, never SVG filters, so the 2D bench keeps its frame rate.

**Draw order** (so cups, liquids and glass never flicker or show through in the wrong order): opaque things first, then glass back faces (render order 1), then liquid (2, writes depth), then glass front faces (3) (`ORDER` in `materials3d.tsx`). Glass never writes depth. Low keeps the same shapes, colours and layout: it must look tidy and deliberate, not broken.

## 9. Interaction feel

- **Hands-on pour (P8-197, P8-198):** a student picks up a source and carries it. Carrying never tips it, whatever cup it passes over: nearness to a cup does nothing. To pour they pull down (0.9° per pixel; a sideways move carries again). With the mouth over a cup's pour zone (radius + 100 mm) that works at once, and only the mouth needs to be there: the body of the bottle may stand off to one side (P8-239). Elsewhere they hold still for 300 ms first. Escape or the "Put it down" button lets go without pouring (P8-240). The mouse wheel, ↑/↓ (10° a step), a second finger dragged up or down, and in Hand mode the wrist's roll (1:1, P8-202) tip it too. A gauge shows the tilt against the 70° pour angle ("Hold the mouth over a cup, then pull down to pour." / "Pouring. Tip it back to stop."). Past 70° a stream leaves the low side of the lip and falls to the liquid below it or to the tray; tipped back, it ends with a 150 ms tail. Once the stream has stayed in one mouth (radius + 100 mm) for 350 ms, the engine is asked once for that vessel in that gesture and gives the lesson's `pourMl`; both levels follow the stream with no scripted lift. A refusal (full, tipped, wrong vessel) stops the stream into that mouth. Letting go or cancelling never pours, and nothing animates after release. A tap on a cup, the buttons and keys 1–9/U keep the scripted pour, and View only does nothing.
- **Bench coach (P8-245 to P8-248):** under the Virtual bench a live region says what went wrong and how to fix it, in English and Filipino: a spill on the tray (Wipe it up), a tipped cup (Stand it up) and too much of a liquid, read from the step's own bench check `max` (Start this step again, which returns the bench to how the step first showed; not saved). A new mistake shakes the bench once and plays the error sound; reduced motion and the Lite tier drop the shake, and the sentence is always shown. A wrong bench state fails Check my step whatever is ticked, so Next stays shut. A spill is drawn as an uneven blotch (`puddleShape.ts`), a spoon of sand or salt has its own grain sound, and the cloth is one funnel with a small patch of the sand it caught.
- **Cup pours and the sun (P8-261, P8-262), stir (P8-256):** a cup a source pours out of (Cup A through the cloth, the filtrate cup) is lifted like a bottle: the real cup hides, a copy follows the pointer, tips with the same gauge, "Put it down" and Escape, and its stream pours into the cup below through the same engine action (the cloth keeps the sand back). A held cup never pours into itself. A tap on it still chooses its source, and the buttons keep the scripted tilt. Both benches. The sun is only an icon in the bench's upper right (name on hover) and a click is all it takes; it cannot be dragged. A lesson step can have a `stir` source: a "Stir the mixture" button, grey until the step's amounts are right, that marks the cup stirred (until more goes in) and shows a spoon; a bench check with `stirred: true` needs it.
- **Hand in the camera (P8-295 to P8-299, Hand flag, off):** with the camera overlay on and the bench placed on the mat, Hand mode reads the hand from the same back camera the mat is read from (one stream; a frame the mat has just read is skipped). A pinch picks the cup nearest the ray from the camera through the pinch to the tray, with palm width giving depth so a hand behind a cup does not grab it. Grab, carry and tip go through the same path as touch. Above 20 fps the hand is drawn back over the bench, so it looks in front of the cups. Off the mat it says the mat is needed; 5 s without a hand, or a failure, goes back to touch. The panel sits under the mat status line.
- **Missed streams (P8-199):** a stream that falls on the tray leaves a puddle the engine describes (`trayPuddle`: the pour's mL times the time off target over 600 ms, never more than one pour). Nothing is poured, recorded or scored. Up to six puddles stay until the step changes.
- **Sounds:** quiet CC0 sounds (`lib/sfx.ts`, CREDITS.md) for picking up and putting down a source, the stream while it flows by hand, a tap or button pour (timed with the scripted stream), a bubble when a hand pour counts, a splash for a puddle, a soft buzz for a refused pour or a "not yet", a chime for a step done and another when the lesson ends. Settings → Sounds turns them all off. They are cached for offline use (80 KB in all).
- **Actions match the lesson** (`action` in the lesson's `virtual` block, LESSON-SPEC §16): a bottle or cup pours a stream; a spoon drops grains of powder; a dropper falls in drops; one vessel pours into another from where it stands (Cup A through the cloth into Cup B), with the cloth drawn over the filter cup: the stream lands on the cloth and what the engine lets through drips from under it onto the liquid below, in 2D and 3D (`features/virtual/cloth.ts`, P8-268); a balloon is put on the bottle (nothing falls; the balloon then sits on the mouth and fills with the fizz); a dish left in the sun dries to salt crystals as its level falls. Sand stays as a layer at the bottom under the water. The buttons say the same ("Spoon into Cup A", "Add drops to A rice", "Put the balloon on Bottle", "Leave Dish in the sun") and offer only the vessels the source goes into.
- **Levels:** pours raise the level. A container never overflows: a pour that would is refused and the summary says "Cup A is full".
- **Collisions, wobbles and tipping (Job D, `features/bench/motion.ts`):** items are simple circles on the tray (the catalog's footprint). **A carried source never knocks anything (P8-197)**, however fast, in Quirky and Realistic physics: it is carried clear of the highest rim and, in Realistic, has no body while it is held. The engine's `tip`, saved tipped sessions, Stand it up and Realistic contacts between vessels stay. A tipped vessel **spills**: what it keeps on its side follows from its shape (it comes to rest on the edge of its outline under its centre of mass and keeps the liquid below its rim's lowest point there: a cup or beaker keeps nothing, a narrow-necked bottle about a quarter, a conical flask, which lies with its neck low, nothing; [physics plan §11](plans/bench-physics.md#11-level-liquid-surface-and-spill-from-real-geometry-p8-81-to-p8-86)), and the **rules engine** (`tip` in `reactions.ts`) alone changes the volume and refuses pours into it ("Cup A tipped over. Stand it up first."). A knocked vessel turns about its base edge to the angle it really lies at (a flared cup with its mouth raised, a flask with its neck low) and rests **on** the tray: its lowest drawn point never goes under it, and the liquid it keeps has a level surface ([physics plan §12](plans/bench-physics.md#12-nothing-passes-through-the-tray-p8-116-to-p8-124)). A pool of the spilled liquid starts at the mouth, runs on along the vessel and stays on the tray, a hair above it. **Stand it back up** with a tap or click on the vessel, or the keyboard-reachable "Stand Cup A up" button in the bench controls; the engine sets it back as it was before the knock, so a knock can never block a lesson. A source let go past the tray's edge drops back onto the tray. Both benches feed the same `PourDrag` and draw the same pose (`poseAt`), and a parity test checks that a carry knocks nothing in 2D and 3D alike.
- **Two physics styles (P8-48 to P8-62, [plan](plans/bench-physics.md)):** what is described above is **Quirky** physics (`motion.ts`), which needs no engine and runs on every phone. Capable devices run **Realistic** physics instead: a real rigid-body world (Rapier in 3D, planck.js in 2D) with real masses (glass or plastic plus the liquid inside), real friction and restitution, gravity at 9.81 m/s². A carried source has no body, so carrying never knocks a cup (P8-197); vessels that touch still push one another, and a full cup takes a much harder hit than an empty one. A vessel counts as tipped once it passes its tipping angle (its centre of mass over the edge of its base). The liquid's surface stays level as a vessel leans, so its centre of mass moves to the low side and a filled vessel tips a little sooner (a full cup at 33° rather than 37°). The tip goes to the same rules engine, so spills, refusals, the summary and "Stand it up" are unchanged. **Settings › Graphics › Physics style** is Auto, Realistic or Quirky; Auto uses Realistic with Mid-poly and High-poly and Quirky with Low-poly, after a short device check. No liquid simulation in either style.
- **Real size:** items stay at real size. In AR, resizing changes the tray only, never the items on it.
- **Timing:** how long a fizz or a balloon takes comes from the lesson's reaction data, not from numbers in the components.
- **Easing:** every move eases (critically damped); picked items get a soft outline (3D) or a sun-coloured stroke (2D); drop targets glow.
- **Reduced motion** (system setting or Settings › Graphics › Animations off): colours and levels change at once; a tipped source shows no stream, tail or slosh; bubbles and fizz become a still picture of a few bubbles; a knocked item does not sway, and a tipped one snaps straight to where it lies.

## 10. Accessibility

- Liquid states are never shown by colour alone (section 6).
- **Colour-blind check** (`features/bench/cvd.ts`, Machado, Oliveira & Fernandes 2009 [R94], severity 1): see section 12 for the result.
- Labels meet AA on the scene and on the camera feed (backing pill).
- Keyboard and screen-reader users pour with the same source radiogroup and "Pour into …" buttons in 2D, 3D and AR.

## 11. Example drawings (style lock-in)

One drawing per item type, made from the catalog before the benches were rebuilt, in `docs/images/bench/examples/`:

| Cup | Jar | Bottle | Spoon | Funnel |
|---|---|---|---|---|
| ![cup](images/bench/examples/cup.svg) | ![jar](images/bench/examples/jar.svg) | ![bottle](images/bench/examples/bottle.svg) | ![spoon](images/bench/examples/spoon.svg) | ![funnel](images/bench/examples/funnel.svg) |
| **Dropper** | **Balloon** | **Beaker** | **Flask** | **Test tube** |
| ![dropper](images/bench/examples/dropper.svg) | ![balloon](images/bench/examples/balloon.svg) | ![beaker](images/bench/examples/beaker.svg) | ![flask](images/bench/examples/flask.svg) | ![test tube](images/bench/examples/test-tube.svg) |

Regenerate with `npm run bench:examples`.

## 12. Checks and results

### 12.1 Colour-blind check

`cvdReport` (in `features/bench/liquids.test.ts`) measures CIEDE2000 between every pair of red-cabbage states as seen with each deficiency (Machado 2009, severity 1, linear RGB). Under about 5 is hard to tell apart; under about 10 is unreliable at a glance. The closest pairs:

| Pair | Normal | Protanopia | Deuteranopia | Tritanopia |
|---|---|---|---|---|
| Violet / Blue | 19.3 | **2.6** | 8.3 | 44.9 |
| Purple / Blue | 13.1 | **4.9** | **3.4** | 35.7 |
| Violet / Purple | 8.4 | **4.2** | 7.4 | 13.0 |
| Pink-red / Blue-green | 52.1 | 5.5 | 20.6 | 59.5 |
| Blue-green / Green | 30.7 | 32.9 | 33.9 | 6.7 |
| Red / Green | 67.2 | 25.3 | 6.8 | 58.9 |

**Result:** the lesson's neighbouring bands (violet, purple, blue) are hard to tell apart for protanopes and deuteranopes, and violet / purple is close even with normal vision (which is why the colour reader reports them as "Violet / Purple"). That is the nature of the indicator, so we do not change the colours. Instead, the text name is always shown: on the cup's label, in the aria-live summary and in the results table. The cups the lesson puts side by side (pink-red, purple, blue, blue-green) are all at least 13 apart with normal vision.

### 12.2 Screenshots

From the developer gallery (`/dev/bench-gallery`, development builds only) and a real lesson, with `node apps/web/scripts/screenshots.mjs --bench`:

| | |
|---|---|
| Red-cabbage bench, 3D, desktop | ![3D desktop](images/bench/lesson-3d-desktop.png) |
| Red-cabbage bench, 2D, desktop | ![2D desktop](images/bench/lesson-2d-desktop.png) |
| Phone (360 × 800), 3D and 2D | ![3D phone](images/bench/lesson-3d-phone.png) ![2D phone](images/bench/lesson-2d-phone.png) |
| Every item (High, light) | ![items](images/bench/gallery-items-high-light.png) |
| Levels from volume (Low) | ![levels low](images/bench/gallery-levels-low-light.png) |
| Every liquid state (dark) | ![colours dark](images/bench/gallery-colours-high-dark.png) |
| Effects and highlights | ![effects](images/bench/gallery-effects-high-light.png) |

All 13 gallery captures (four sections × High/Low/dark, plus a phone capture) are in [`images/bench/`](images/bench/).

### 12.3 Review rounds

Each round was screenshotted, looked at and judged against this checklist: proportions look real; no flicker or wrong see-through; shadows ground the items; colours match the table; labels are readable; 2D and 3D match; Low still looks tidy; nothing is clipped or overlapping.

| Bench | Rounds | What the rounds found and fixed |
|---|---|---|
| 3D lesson bench | **8** | Outlines drawn in metres (giant coral shapes); camera fitted to a portrait aspect (tiny scene); transmission glass with nothing behind it (milky cups: the backdrop is now drawn in the scene); glass writing depth (liquid hidden); keystone lean (a narrower, lower camera); silhouette outlines showing through glass (glow rings instead); tray bevel above y = 0 (buried shadows); labels too small on phones (two-line pills that grow on narrow screens). |
| 2D lesson bench | **3** | Label pills overlapping their neighbours (two-line labels); empty space under the drawing (centred). |
| Gallery (2D and 3D, Low and High, light and dark) | **7** | Balloon off-white in 2D but red in 3D; invisible bubbles and precipitate; no spoon handle in 3D; dark patches in glass floors (the environment was black where there was no light panel); contact shadows inside glass bases; the sticky header over captures; long labels overlapping in long rows. |

**Result:** every item passes the checklist on the final round. Fifteen gallery snapshots guard it (five sections at High light, Low light and High dark) (`npm run test:visual`), and the Low preset holds **47 fps** with the CPU slowed 4× (target ≥ 30).

### 12.4 Bundle size

| Chunk | Before | After |
|---|---|---|
| 3D bench (`VirtualBench-*.js`, lazy) | 1,098,692 B | 1,184,426 B (+85.7 kB raw, 320.7 kB gzip) |
| Lesson player with the 2D bench (`PlayerPage-*.js`) | ≈ 48 kB | 81.9 kB raw (28.7 kB gzip): the catalog, profile maths, colour table, engine and the layered 2D drawing |
| Gallery | — | 0 (development builds only) |
| Physics engine | — | not added at first (see the next table) |

**Physics (December 2026, P8-52 to P8-55).** Each engine is its own lazy chunk, left out of the service worker's precache (B-137), so a device on Quirky physics never downloads it:

| Chunk | Size |
|---|---|
| `physics-rapier3d-*.js` (Rapier 0.21, WebAssembly embedded) | 4.33 MB raw, **1.67 MB gzip** |
| `physics-planck-*.js` (planck.js 1.5.1) | 206 kB raw, **45 kB gzip** |
| App entry chunk | 29.4 → 30.0 kB gzip (+0.6 kB: the decision function and device hints) |
| Lesson player (`PlayerPage-*.js`) | 34.0 → 34.8 kB gzip |
| 3D bench (`VirtualBench-*.js`) | 327.8 → 328.6 kB gzip |

### 12.5 Hands-on pour and bench models (P8-195 to P8-204, December 2026)

| Check | Result |
|---|---|
| Typecheck, lint, production build, `check:secrets` | Pass |
| Prettier | Pass, apart from the generated `src/content/validateLesson.gen.js` (not touched) |
| Unit tests | 1,452 in 172 files (was 1,385), plus the shared-AR helper |
| Bench model check (`bench-assets.test.ts`) | 16 pass; outline gap 0.000 mm; a 0.6 mm drift fails it |
| e2e: bench3d, bench2d, modes, mat, ar, shared-ar, hand | 53 pass, 2 skipped (16.5 min) |
| 3D bench chunk (`VirtualBench-*.js`) | 1,207.79 → 1,214.11 kB (332.72 → 334.37 kB gzip) |
| Precache | 90 → 96 entries, 3,843 → 4,136 KiB (the new models) |
| Full e2e, visual suite with the Low gate, fps (Low, Auto, High) | Not run yet |
| Physical phone | Not run |

The before stills and clip are in `runs/evidence/before/`, the after stills and clip (taken with the cup rim bead in the outer skin) in `runs/evidence/after/`, and a side-by-side sheet in `runs/evidence/before-after.png`.
