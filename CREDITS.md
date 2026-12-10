# Credits and Attributions

LAB-ot is built with open-source software, open datasets, and external services. As the hackathon rules require, this file credits every external asset and discloses our use of AI.

> **Maintenance rule:** any new library, dataset, model, font, icon, image, sound, or 3D model is added to this file **in the same pull request** that introduces it.

---

## Software libraries and frameworks

| Library | Use | License |
|---------|-----|---------|
| [React](https://react.dev/) | UI framework | MIT |
| [Vite](https://vitejs.dev/) | Build tool / dev server | MIT |
| [TypeScript](https://www.typescriptlang.org/) | Language | Apache-2.0 |
| [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) / [Workbox](https://developer.chrome.com/docs/workbox) | PWA, service worker, offline cache | MIT |
| [Tailwind CSS](https://tailwindcss.com/) | Styling | MIT |
| [shadcn/ui](https://ui.shadcn.com/) | Style reference for the in-house UI kit (no package installed) | MIT |
| [React Router](https://reactrouter.com/) | Routing | MIT |
| [Framer Motion](https://www.framer.com/motion/) | Animations | MIT |
| [Recharts](https://recharts.org/) | Dashboard charts | MIT |
| [Zustand](https://github.com/pmndrs/zustand) | State management | MIT |
| [i18next](https://www.i18next.com/) / react-i18next | Localization | MIT |
| [Dexie.js](https://dexie.org/) / dexie-react-hooks | IndexedDB wrapper | Apache-2.0 |
| [clsx](https://github.com/lukeed/clsx) / [tailwind-merge](https://github.com/dcastil/tailwind-merge) | Class name utilities | MIT |
| [Lucide](https://lucide.dev/) (lucide-react) | Icons | ISC |
| [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) | IndexedDB in tests | Apache-2.0 |
| [Pillow](https://python-pillow.org/) | Icon generation script | MIT-CMU |
| [three.js](https://threejs.org/) | 3D rendering | MIT |
| [Rapier](https://rapier.rs/) (`@dimforge/rapier3d-compat`) | Realistic physics on the 3D bench (lazy chunk) | Apache-2.0 |
| [planck.js](https://github.com/piqnt/planck.js) | Realistic physics on the 2D bench (lazy chunk) | MIT |
| [maath](https://github.com/pmndrs/maath) | Easing for the 3D bench | MIT |
| [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) / [drei](https://github.com/pmndrs/drei) | React renderer for three.js | MIT |
| [@react-three/xr](https://github.com/pmndrs/xr) | WebXR integration | MIT |
| [ONNX Runtime Web](https://onnxruntime.ai/) | In-browser model inference | MIT |
| [js-aruco2](https://github.com/damianofalcioni/js-aruco2) 2.0.0 (vendored: `aruco.js`, `cv.js`) | ArUco marker dictionary and detection for the Paper Mode setup sheet (`apps/web/src/vendor/js-aruco2/`) | MIT (includes ArUco BSD and OpenCV BSD-3-Clause notices; see note below) |
| [supabase-js](https://github.com/supabase/supabase-js) | Supabase client | MIT |
| [Ajv](https://ajv.js.org/) | JSON Schema validation (CI) and the generated standalone lesson validator | MIT |
| [axe-core](https://github.com/dequelabs/axe-core) | Accessibility tests | MPL-2.0 |
| [Fontsource](https://fontsource.org/) (`@fontsource-variable/inter`) | Self-hosted Inter font | MIT (package) / OFL-1.1 (font) |
| [pgTAP](https://pgtap.org/) | Database (RLS) tests | PostgreSQL License |
| [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/), [Playwright](https://playwright.dev/) | Testing | MIT / Apache-2.0 |
| [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) | Android TWA packaging | Apache-2.0 |
| [Ultralytics YOLO](https://github.com/ultralytics/ultralytics) | Training and exporting the detection model | **AGPL-3.0** (see note below) |

> **Licence note (js-aruco2):** js-aruco2 (Damiano Falcioni) and the js-aruco code it builds on (Juan Mellado) are MIT-licensed, with notices for the ArUco and OpenCV code they derive from; the full text is kept in `apps/web/src/vendor/js-aruco2/LICENSE.txt`. The upstream licence file also contains the LGPL-3.0 text of AForge.NET, which applies to its pose-estimation file (`posit2.js`). That file, `posit1.js` and `svd.js` are **not** copied into this repository. Only the module wrapper of the two vendored files was changed (see the folder's `README.md`).

> **Licence note (Ultralytics):** Ultralytics YOLO is AGPL-3.0. Our repository is public and MIT-licensed. We train with Ultralytics and distribute only the exported ONNX weights. Note that the **distributed v0 weights themselves are AGPL-3.0** (they are Ultralytics' COCO weights), so the MIT licence of this repository does not cover `apps/web/public/models/`. Before any commercial use, review AGPL obligations or obtain an Ultralytics Enterprise licence.

## Services

| Service | Use |
|---------|-----|
| [Supabase](https://supabase.com/) | Database, authentication, Edge Functions |
| [Google Gemini API](https://ai.google.dev/) | Default AI Lab Guide model provider |
| [Anthropic Claude API](https://www.anthropic.com/api) | Alternative AI Lab Guide model provider |
| [Vercel](https://vercel.com/) / [Netlify](https://www.netlify.com/) | Hosting |
| [Roboflow](https://roboflow.com/) | Dataset management and labelling |
| [Google Colab](https://colab.research.google.com/) | Model training (GPU) |

## Datasets

| Dataset | Source | License |
|---------|--------|---------|
| Chemistry Lab Image Dataset Covering 25 Apparatus Categories v3 | Hossain, Haque, Rahman, Mashrafi Mousum, Razzaque and Robin, [Figshare, DOI 10.6084/m9.figshare.29110433.v3](https://doi.org/10.6084/m9.figshare.29110433.v3); annotations converted from polygons to boxes where needed. Its test split is the Full Kit scan evaluation set (`ml/make_eval_sets.py`), and three test images make the e2e pan fixture `apps/web/e2e/fixtures/chemeq25-three-beakers.jpg`. Its train and valid splits (4,140 images) train the fine-tuned candidate (P8-140); the test split never does | CC BY 4.0 |
| COCO 2017 validation (household subset, scan evaluation only, not shipped) | Lin et al., [COCO](https://cocodataset.org/); labels in YOLO form from [Ultralytics](https://github.com/ultralytics/assets/releases/tag/v0.0.0); 200 images picked by `ml/make_eval_sets.py` with a fixed seed | Annotations CC BY 4.0; each image keeps its own Flickr licence (kept on this computer, never committed) |
| Open Images V7 subset (training data for the fine-tuned candidate, P8-140) | [Open Images](https://storage.googleapis.com/openimages/web/index.html), validation and test splits: 2,808 images of 18 of our classes, people dropped; each image's author, licence and page in `ml/datasets/sinag-v1/source-map.csv` (kept on this computer) | Annotations CC BY 4.0 (Google LLC); images listed as CC BY 2.0, credited per image |
| COCO 2017 train subset (training data for the fine-tuned candidate, P8-140) | Lin et al., [COCO](https://cocodataset.org/); 2,151 images of 16 household classes whose own Flickr licence is CC BY 2.0, "no known copyright" or US government work (14,754 others dropped for their licence, 16,473 for showing people); per-image credits in `source-map.csv` | Annotations CC BY 4.0; images CC BY 2.0 or no known restrictions |
| LAB-ot synthetic renders (P8-141) | Our own renders of the bench's 3D items (`/dev/synth`, `apps/web/scripts/synth-render.ts`) | MIT (this repo) |
| ChemEq25 v5 (laboratory equipment detection) | Haque, Hossain, Rahman, Mashrafi, Razzaque and Robin, [Mendeley Data, DOI 10.17632/zptphkynt6.5](https://data.mendeley.com/datasets/zptphkynt6/5); [associated paper](https://doi.org/10.1038/s41597-025-05952-3) | CC BY 4.0 |
| Open Images V7 train subset, coin and flashlight (tier-c candidate, P8-219) | [Open Images](https://storage.googleapis.com/openimages/web/index.html), train split: 556 images (500 coin, 73 flashlight, some with both; 16 held out for testing), people dropped; each image's author, licence and page in `ml/datasets/parts/openimages-tierc/source.csv` (kept on this computer) | Annotations CC BY 4.0 (Google LLC); images listed as CC BY 2.0, credited per image |
| Open Images V5 validation subset (bottle and spoon, experimental evaluation) | [Open Images](https://storage.googleapis.com/openimages/web/download.html); image-level credits in `ml/datasets/openimages-starter/image_attribution.csv` | Image metadata lists CC BY 2.0; annotations CC BY 4.0. Preserve individual credits. |
| COCO128 (pipeline smoke test) | [Ultralytics COCO128](https://docs.ultralytics.com/datasets/detect/coco128/), derived from COCO | Image licenses vary; verify individual COCO image credits before redistribution. |
| chemlab | [Roboflow Universe](https://universe.roboflow.com/trupti-satpute/chemlab) | Check on page before use |
| lab-glassware-augmented | [Roboflow Universe](https://universe.roboflow.com/trupti-satpute/lab-glassware-augmented) | Check on page before use |
| LabAssist object-detection | [Roboflow Universe](https://universe.roboflow.com/labassist/object-detection-ypcrs) | Check on page before use |
| first-data | [Roboflow Universe](https://universe.roboflow.com/cola-new-ver/first-data) | Check on page before use |
| hand-drawn-circuits (stretch) | [Roboflow Universe](https://universe.roboflow.com/school-jl9q1/hand-drawn-circuits) | CC BY 4.0 |
| CGHD (stretch, reference) | [DFKI / Zenodo](https://zenodo.org/records/15333233) | Check on page before use |
| LAB-ot own photos | Collected by the team | MIT (this repo) |

## Models

| Model | Use | License |
|-------|-----|---------|
| YOLO11n / YOLOv8n pretrained weights (Ultralytics) | Starting point for fine-tuning | AGPL-3.0 |
| LAB-ot detector v0 (`sinag-detector-v0-coco-320.onnx`) | YOLO11n COCO weights exported to ONNX (bootstrap) | AGPL-3.0 (Ultralytics) |
| LAB-ot lab equipment detector (`sinag-detector-lab-320.onnx`) | YOLO11n fine-tuned on the Figshare Chemistry Lab Image Dataset v3, with polygon annotations converted to boxes | AGPL-3.0 (Ultralytics); dataset CC BY 4.0 |
| LAB-ot detector v1 (fine-tuned, planned) | Equipment and substitute detection | Released with this repo |

## Content sources

Science facts, curriculum competencies, and statistics are cited in [docs/REFERENCES.md](docs/REFERENCES.md).

## Visual assets

| Asset | Source | License |
|-------|--------|---------|
| Step illustrations | Original inline SVGs drawn in code (`features/lesson/components/StepIllustration.tsx`) | MIT (this repo) |
| 3D models (cups, beakers, droppers) | Original, by the team, unless listed here | MIT (this repo) |
| Icons | [Lucide](https://lucide.dev/) | ISC |
| App icon / PWA icons | Original, generated by `scripts/make_icons.py` | MIT (this repo) |
| 3D apparatus in Virtual Mode | Procedural three.js geometry, by the team | MIT (this repo) |
| Cup, bottle, jar, beaker, flask, test tube, dropper and tray models (`apps/web/public/bench/*.glb`) | Original. The cup, bottle, jar, beaker, flask, test tube, dropper and tray models are generated by a Blender script (scripts/build-bench-assets.py) written with an AI coding assistant (Claude) and reviewed by the team; no generative image or mesh tool was used. Built from the catalog dimensions (`assets/blender/profiles.json`); editable Blender sources in `assets/blender/` | MIT (this repo) |
| Font | [Inter](https://rsms.me/inter/) by Rasmus Andersson, self-hosted via Fontsource | SIL Open Font License 1.1 |
| Colour reference mat (`docs/print/`) | Original, generated from the lesson's colour guide by `features/print/referenceMat.ts` | MIT (this repo) |
| Challenge Mode stories and bug-hunt scenes | Original, by the team (emoji icons render with the device's system font) | MIT (this repo) |
| Mini-game cards (Safe or Not?, Colour Detective) and Lab Almanac facts (`lessons/minigames.json`, `lessons/almanac.json`) | Original text by the team; colour families and approximate pH values follow common red-cabbage indicator charts [R82][R83] | MIT (this repo) |
| Sound effects: tap, pick-up, put-down, step-done and "not yet" sounds (`apps/web/public/sfx/success.mp3`, `pickup.mp3`, `putdown.mp3`, `error.mp3`) | [Interface Sounds](https://kenney.nl/assets/interface-sounds) by Kenney (`confirmation_002`, `glass_001`, `drop_002`, `error_002`), via the [kenney-interface-sounds](https://github.com/Calinou/kenney-interface-sounds) mirror; converted to mono MP3 and normalised by the team | CC0 1.0 |
| Sound effects: pour, splash and bubble (`pour.mp3`, `splash.mp3`, `bubble.mp3`) | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) by rubberduck on OpenGameArt (`loop_water_01`, `splash_02`, `bubble_02`); converted and normalised by the team | CC0 1.0 |
| Sound effect: lesson finished (`complete.mp3`) | [Win sound effect](https://opengameart.org/content/win-sound-effect) on OpenGameArt; cut to 2.2 s with a fade by the team | CC0 1.0 |

*(Add any third-party image, sound, or 3D model here with its author, link, and license.)*

---

## AI-use disclosure

The hackathon rules allow AI-generated code as a development aid, but the project must be original and the team must be able to explain and defend it. Limited use of AI must be disclosed. We disclose the following:

| Area | AI use | Human role |
|------|--------|------------|
| **Product feature** | LAB-ot's AI Lab Guide calls a third-party large language model (Gemini by default, Claude as an alternative) at runtime | Prompts, guardrails, hint ladder, and evaluation designed and tested by the team |
| **Documentation** | An AI assistant helped draft and structure parts of the documentation, based on the team's project proposal (including its second revision) and research; it also searched for and summarised the sources in docs/REFERENCES.md, which the team checks before quoting | All content was reviewed, edited, and approved by the team |
| **Code** | An AI coding assistant (Claude) was used during development, including two code audits, bug fixes, new features (the dangerous-combination checker, Limited Kit Challenge, Never Mix, the circuits solver and board), tests, and five lesson drafts including simple circuits (December 2026, listed in docs/BUGFIX-LOG.md and the git history) | All code is reviewed, understood, and tested by team members, who can explain it during judging |
| **Translations** | AI produced first drafts of Filipino text (UI, lessons, mini-games, almanac), marked as drafts in the files | Native speakers review the final lesson text |
| **Promotional poster** | **No AI-generated assets** (as required by the poster rules) | Created entirely by the team |
| **In-app images and 3D assets** | None planned. Any AI-generated asset will be listed above | — |
