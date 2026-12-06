# Glossary

Terms used across the LAB-ot documentation. Where it helps, the Filipino (FIL) words used in the app are listed. Native speakers should review the translations.

## Science terms

| Term | Meaning | FIL |
|------|---------|-----|
| Acid | A substance with pH below 7; tastes sour (never taste in lab!) | Asido |
| Base | A substance with pH above 7; feels slippery (e.g. soap) | Base |
| Neutral | pH about 7; neither acidic nor basic (e.g. pure water) | Neutral |
| pH | A scale from 0 to 14 showing how acidic or basic a solution is | pH |
| Indicator | A substance that changes color depending on pH | Indikador |
| Anthocyanin | The colored pigment in red cabbage that acts as an indicator | Antosyanin |
| Solution | A mixture where one substance is dissolved in another | Solusyon |
| Prediction | What you expect will happen, before you do it | Hula / prediksyon |
| Observation | What you actually see happen | Obserbasyon |
| Circuit | A closed path that electric current flows through | Sirkito |
| Conductor | A material that lets electricity flow (e.g. metal) | Konduktor |
| Insulator | A material that blocks electricity (e.g. plastic) | Insulator |
| Series / parallel | Components connected one after another / side by side on separate paths | Serye / parallel |
| Short circuit | A path with almost no resistance that skips the load; dangerous heating | Short circuit |

## Product terms

| Term | Meaning |
|------|---------|
| **LAB-ot** | The product. The name plays on two Hiligaynon meanings: *labot* (care and concern) and *lab-ot* (reaching for something). |
| **AI Lab Guide / "LAB-ot"** | The AI lab partner students talk or chat with |
| **Experiment Finder** | Scans what the group has and suggests safe experiments from the curated catalog: ready now, almost (with substitutes), or virtual |
| **Mode** | How materials are provided: Improvised (main), Full Kit (standard equipment, when present), or Virtual. Virtual materials are used only in Virtual mode (P5-13). Paper Mode is an option inside Virtual, not a mode of its own |
| **Standard equipment** | Beakers, droppers, test tubes: recognized when a school has them (`full_kit` in the code). In Full Kit the group confirms the kit before the lesson starts (P5-10) |
| **Improvised Mode** | Using household materials (cups, spoons, calamansi) and, for a missing item, only a documented substitute the group accepts (P5-12, P5-13) |
| **Paper Mode** | An optional Virtual pathway (preview, behind a flag) for lessons that explicitly support it, separating-mixtures first: draw the lab setup on a printed sheet, scan it, name and check the apparatus. The AR overlay on the paper is planned (P5-14, P7-07) |
| **Virtual Mode** | Entire experiment in AR or 3D. The only mode that uses virtual materials |
| **Documented substitute** | A household item the lesson data allows in place of a missing material, accepted by the group in Improvised mode and always labelled as a substitute |
| **Fill the gap** (retired) | Earlier behaviour that added a virtual item to a real setup; removed in P5-13. Older sessions that used it still load, with those items counted as missing |
| **Safety-First Improvisation** | Safety built into improvised experiments: a curated library of safe materials, dangerous-combination warnings, safety levels, and checks before each step |
| **Hazard list** | `lessons/hazards.json`: household products that are never part of an experiment and the pairs that must never be mixed, with sources |
| **Safety check (Finder)** | The Finder card where the group marks products nearby and sees every dangerous pair |
| **Limited Kit Challenge** | Weekly Challenge Mode puzzle: a kit dealt the same on every phone; find the experiment it allows, spot the hazard, pick a substitute |
| **Never Mix** | Mini-game built from the hazard list: is this pair safe to mix, or never? |
| **Safety Steward** | Challenge Mode medal for perfect Never Mix rounds and spotting the kit's hazard |
| **Circuit board** | The tap-to-build circuit grid of the simple-circuits lesson, checked by a DC solver |
| **Check my step** | Button that runs the step's rule checks |
| **Rule check** | A declarative test for a step (presence, count, color, order, safety) |
| **Hint ladder** | The AI Lab Guide's escalation: guiding question → hint → explanation |
| **Reference card** | Printed white card used to correct colors and position cups |
| **Marker mat** | Printed sheet with ArUco markers used to anchor virtual objects |
| **Process-based assessment** | Scoring how students worked (safety, procedure, predictions, self-correction), not just answers |
| **Self-correction** | Fixing a failed step without a hint |
| **Stars** | Rewards for good process in Challenge Mode |
| **Challenge Mode** | The optional game layer: points, levels, skill medals, missions, bug hunts, roles and the class goal ([ASSESSMENT §7](ASSESSMENT.md#7-challenge-mode-gamification)) |
| **LAB-ot points** | Points a group earns from process events (predicting, observing, fixing). Never taken away |
| **Level** | A group's rank from its points: Spark, Glow, Beam, Ray, Sunrise, Daylight |
| **Skill medal** | Bronze, Silver or Gold medal for a process skill; seven in all (Safety, Predictor, Observer, Fixer, Independent, Explainer and Safety Steward) |
| **Mission path** | The branching map of lessons and bug hunts, each with a short story |
| **Bug hunt** | A "fix the broken setup" puzzle: find and fix the planted mistakes in a scene |
| **Class lantern** | The one shared class goal; it fills as all groups do good lab work |
| **Science days** | Days with lab activity this week; a quiet week starts again at zero with no penalty |
| **Roles** | Camera, Reader, Recorder and Safety Officer, passed around the group each step |
| **Second opinion** | An optional, advisory AI check of a low-confidence colour reading |
| **Lesson builder** | The teacher tool to copy, adapt, import and export lessons |
| **Reference mat** | The printable A4 sheet with grey patches and cup circles that the camera reads colours against |
| **Class goal** | A shared target for the whole class, used instead of leaderboards |
| **Lesson file** | JSON document that defines an experiment ([LESSON-SPEC](LESSON-SPEC.md)) |
| **Join code** | 6-character code groups use to join a class |

## Technical terms

| Term | Meaning |
|------|---------|
| **PWA** | Progressive Web App: a website that installs and works offline like an app |
| **TWA** | Trusted Web Activity: packages a PWA as an Android APK |
| **Service worker** | Background script that caches files for offline use |
| **IndexedDB / Dexie** | Browser database / a library that makes it easy to use |
| **Outbox** | Local queue of changes waiting to be synced to the server |
| **YOLO** | "You Only Look Once", a fast object-detection model family |
| **ONNX / ONNX Runtime Web** | Portable model format / library that runs it in the browser |
| **WebGPU / WASM** | Fast GPU compute in the browser / portable CPU code in the browser |
| **mAP, precision, recall** | Detection accuracy metrics: overall quality, share of detections that are right, share of real objects found |
| **Multi-frame confirmation** | Counting a detection only if it appears in several recent frames |
| **WebXR / hit-test** | Browser AR API / finding real surfaces to place virtual objects on |
| **ArUco marker** | Black-and-white square code that a camera can locate precisely |
| **CIELAB (Lab), ΔE** | A color space close to human perception / the distance between two colors |
| **White-patch correction** | Adjusting colors so a known white area appears white |
| **Netlist** | List of circuit components and how they connect |
| **MNA** | Modified Nodal Analysis, a method to solve circuit voltages and currents |
| **LLM** | Large language model (the AI Lab Guide's brain) |
| **Adapter (LLM)** | Code layer that lets us switch AI providers by configuration |
| **Edge Function** | Server-side function on Supabase (used to protect API keys) |
| **RLS** | Row Level Security: database rules for who can see each row |
| **JWT** | Signed login token that carries the user's role |
| **SSE** | Server-Sent Events, used to stream AI replies |

## Education and policy terms

| Term | Meaning |
|------|---------|
| **DepEd** | Department of Education (Philippines) |
| **MATATAG** | DepEd's revised K–10 curriculum, rolled out from SY 2024–2025 |
| **MELC** | Most Essential Learning Competencies (earlier DepEd competency list) |
| **Learning competency** | A specific skill or knowledge students should show |
| **DO** | DepEd Order (policy issuance) |
| **RA 10173** | Data Privacy Act of 2012 |
| **RA 12027** | 2024 law on the language of instruction for Kindergarten to Grade 3 |
| **NPC** | National Privacy Commission |
| **PIA** | Privacy Impact Assessment |
| **Normalized gain (*g*)** | Learning gain relative to the maximum possible: (post − pre) / (100 − pre) |
| **Cohen's *d*** | Effect size: how big a difference is, in standard deviations |
