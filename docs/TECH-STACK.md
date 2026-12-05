# Technology Stack

This document lists every major technology in LAB-ot: what it does, why we chose it, what we considered instead, and the known risks and fallbacks.

> Related: [ARCHITECTURE](ARCHITECTURE.md) · [COMPUTER-VISION](COMPUTER-VISION.md) · [AI-LAB-GUIDE](AI-LAB-GUIDE.md)

---

## 1. Summary table

| Layer | Choice | Purpose |
|-------|--------|---------|
| App framework | **React 19 + Vite + TypeScript** | Single-page app, fast dev server, type safety |
| PWA | **vite-plugin-pwa (Workbox)** | Installable app, offline caching, service worker |
| Android package | **Bubblewrap (Trusted Web Activity)** | Produces an `.apk` from the PWA for submission |
| UI | **Tailwind CSS v4** with semantic colour tokens (light and dark), a small in-house component kit in the shadcn/ui style, **lucide** icons, **Inter Variable** (self-hosted via Fontsource, works offline) | Consistent, accessible components on phone, tablet and desktop |
| Animation | **Framer Motion** | Step transitions, feedback animations |
| Charts | **Recharts** | Teacher dashboard charts |
| State | **Zustand** | Lightweight app and lesson state |
| i18n | **i18next + react-i18next** | English and Filipino |
| Local storage | **Dexie (IndexedDB)** | Offline progress, outbox for sync |
| 3D | **three.js via React Three Fiber + drei** | Virtual materials and scenes |
| AR | **WebXR (@react-three/xr)** with a plain 3D fallback | Place experiments on the desk; ArUco marker anchoring is planned (P5-04) |
| Object detection | **YOLO (Ultralytics YOLO11n / YOLOv8n)** → **ONNX** → **ONNX Runtime Web** | On-device recognition: a household model (COCO) on every frame and a 25-class lab-equipment model on every third |
| Color analysis | **Canvas pixel math** (white-patch correction, CIELAB, CIEDE2000) | pH color reading |
| AI Lab Guide | **Provider-agnostic adapter**: **Gemini Flash** (default), **Claude** Haiku/Sonnet (alternative) | Vision + chat tutor |
| Voice | **Web Speech API** (SpeechRecognition + speechSynthesis) | Push-to-talk and read-aloud |
| Backend | **Supabase** (Postgres, Auth, RLS, Realtime, Edge Functions) | Data, auth, secure AI proxy |
| Hosting | **Vercel** or **Netlify** | HTTPS hosting (needed for camera and WebXR) |
| Testing | **Vitest**, **Testing Library**, **axe-core**, **Playwright**, **pgTAP** | Unit, component, accessibility, end-to-end and RLS tests |
| Code quality | **ESLint**, **Prettier**, **TypeScript strict** | Consistent code |
| CI | **GitHub Actions** | Content validation, Prettier, type-check, lint, unit tests, build, secret scan, Playwright e2e, Deno check of the Edge Function |
| Lesson validation | **Ajv** (CI) and an Ajv **standalone** validator generated from the schema (runtime) | Validate lessons without `eval`, so the CSP stays strict |
| ML training | **Python, Ultralytics, Roboflow, Google Colab (T4 GPU)** | Train and export the detector |

---

## 2. Choices in detail

### 2.1 React + Vite + TypeScript as a PWA

- **Why:** One codebase serves student phones and teacher laptops. The team already knows React. Vite gives fast builds. A PWA installs from the browser, works offline, and updates without an app store.
- **Alternatives considered:** a native Android app (Kotlin, ARCore) has stronger AR but takes more time and needs a separate dashboard; Flutter has weaker web AR and ML support; Unity has heavy builds and is slow on low-end phones.
- **Risks:** browser API differences between devices. **Mitigation:** capability detection plus fallback chains (see [ARCHITECTURE §7](ARCHITECTURE.md#7-ar-and-3d-strategy-fallback-chain)).

### 2.2 Packaging: Bubblewrap / Trusted Web Activity

- The hackathon requires a runnable build (`.apk`, `.exe`, or `.zip`). Bubblewrap wraps the hosted PWA into an Android app that runs it in Chrome:
  ```bash
  npm i -g @bubblewrap/cli
  bubblewrap init --manifest=https://<our-domain>/manifest.webmanifest
  bubblewrap build        # -> app-release-signed.apk
  ```
- We publish `/.well-known/assetlinks.json` with the signing key's SHA-256 fingerprint (`bubblewrap fingerprint add`). Without it, the app shows a browser address bar [R52][R53].
- **Fallback:** we also submit the built web app (`dist/`) as a `.zip`, along with the hosted URL.

### 2.3 UI: Tailwind + shadcn/ui + Framer Motion + Recharts

- The UI kit (`apps/web/src/components/ui/`) is written in the shadcn/ui style: small components copied into the repo, so they are customizable and add no runtime theme cost. No Radix package is installed; dialogs (the sheet) implement focus trapping and Escape themselves.
- Framer Motion handles short, purposeful animations: correct/incorrect feedback and step transitions. Animations respect `prefers-reduced-motion`.
- Recharts provides simple bar and line charts for the dashboard.

### 2.4 3D and AR

- **React Three Fiber** lets 3D scenes be written as React components. **drei** adds helpers (GLTF loader, text, controls).
- **@react-three/xr** (v6) provides `createXRStore`, `enterAR()`, and hit-test hooks to place objects on real surfaces [R38].
- **WebXR support:** Android Chrome on ARCore-certified devices supports `immersive-ar` with hit-test [R36]. **iOS Safari does not support WebXR AR** [R37].
- **Marker fallback (planned, not built, P5-04): js-aruco2.** It is pure JavaScript (MIT licence), detects printed ArUco markers, and estimates their pose. It is lighter than natural-image tracking and works on iOS [R46]. A printed **marker mat** (A4) gives virtual items a stable anchor next to real ones.
- **Last fallback:** a plain 3D canvas with orbit controls.

### 2.5 Object detection: YOLO → ONNX → ONNX Runtime Web

- **Model:** YOLO11n (or YOLOv8n). The "nano" models are about 2.6M parameters and suit phones.
- **Training:** Ultralytics on Google Colab, using merged Roboflow datasets plus our own photos (see [COMPUTER-VISION](COMPUTER-VISION.md)).
- **Export** [R39]:
  ```bash
  yolo export model=best.pt format=onnx imgsz=320 simplify=True opset=12 nms=True
  ```
  We use 320 px input (about 4× fewer pixels than 640). Both shipped models (household v0 and the 25-class lab-equipment model) are FP32, about 10.6 MB each: an INT8 dynamic-quantization trial was smaller but slower, so quantization waits for a calibration set ([ml/README](../ml/README.md)).
- **Runtime:** ONNX Runtime Web inside a Web Worker, one session per model: WebGPU is tried first, then single-thread WASM [R41]. WebGPU is on by default in Chrome on Android 12+ with supported GPUs. Other devices fall back to WASM [R40].
- **Risk:** frame rate on low-end phones is unknown until measured. **Mitigation:** benchmark on the team's phones in Phase 0. Use every-Nth-frame inference or a "Scan" tap, and present results as "scan and confirm" rather than smooth live tracking.

### 2.6 Color analysis

- The pH check needs reliable color under different classroom lights. Raw RGB is affected by lighting and auto white balance.
- **Approach:** a **white reference card** placed behind or next to the cups. We sample the card, scale each RGB channel so the card becomes neutral (white-patch correction), convert the liquid region to **CIELAB**, and find the nearest reference color with **ΔE** [R42][R43].
- This needs only about 100 lines of canvas math, so the large **OpenCV.js** download (several MB) is avoided. OpenCV.js stays an optional, lazy-loaded fallback for card detection if needed.
- Where supported, we lock white balance with `track.applyConstraints({ advanced: [{ whiteBalanceMode: 'manual' }] })`.

### 2.7 AI Lab Guide: provider-agnostic adapter

- **Default:** the latest **Gemini Flash** model (vision + chat), on the free tier during development [R61].
- **Alternative:** **Claude** (Haiku for fast replies, Sonnet for harder questions) [R62].
- **Configuration only by environment variables** (`LLM_PROVIDER`, `LLM_MODEL`, `LLM_MODEL_ESCALATION`). Model IDs are never hardcoded.
- **When it is called:** only when a student asks a question or taps "Check" and wants help. **Never per frame.** Real-time detection is YOLO's job.
- Calls go through a **Supabase Edge Function** so the API keys never reach the browser.
- Full design: [AI-LAB-GUIDE](AI-LAB-GUIDE.md).

### 2.8 Voice: Web Speech API

- **SpeechRecognition** on Android Chrome sends audio to an online service, so it **needs internet**. On-device recognition is not available on Android Chrome [R44][R60].
- **Filipino (`fil-PH`)** is expected to work but must be tested on real devices.
- **speechSynthesis** voices differ by device. We match `fil`, `fil-PH`, and `fil_PH`, and fall back to text.

### 2.9 Backend: Supabase

- **Postgres** with **Row Level Security** for teacher and group data.
- **Auth:** teacher email login; anonymous group sessions linked to a class code.
- **Custom access token hook** to add `user_role` to the JWT. RLS policies read `auth.jwt() ->> 'user_role'` [R47][R48].
- **Realtime** to show live group status on the dashboard.
- **Edge Functions (Deno)** for the AI proxy: they verify the JWT, rate-limit, call the provider, and stream the reply [R49].
- **Free tier** is enough for the hackathon and a pilot.

### 2.10 Hosting: Vercel or Netlify

- Free HTTPS (required for `getUserMedia` and WebXR), preview deployments for each pull request, and easy custom headers.
- We must make sure `/.well-known/assetlinks.json` is served correctly, since some setups hide dot-folders.
- Never test the camera on a plain-HTTP LAN IP. Use `localhost`, the Vite `--host` option with HTTPS, or a preview URL.

---

## 3. Versions in use (first build)

| Package | Version |
|---------|---------|
| react / react-dom | 19.3 |
| vite | 8.4 |
| typescript | 6.0 (strict) |
| tailwindcss | 4.3 (`@tailwindcss/vite`) |
| react-router | 8.5 (library mode) |
| vite-plugin-pwa | 2.0 |
| onnxruntime-web | 1.31 (WebGPU → WASM, single-threaded) |
| three / @react-three/fiber / drei / xr | 0.187 / 9.8 / 10.7 / 6.6 |
| zustand / dexie / i18next | 5.1 / 4.4 / 27.2 |
| @supabase/supabase-js | 2.120 |
| framer-motion | 14.14 |
| recharts | 3.11 |
| lucide-react | 1.86 |
| @fontsource-variable/inter | 5.3 |
| vitest | 5.1 |
| @playwright/test | 1.65 |
| axe-core | 4.14 |
| ajv | 8.20 (build time only) |

Measured on the development laptop (Chrome, WebGPU): YOLO11n 320 px inference took **≈ 37 ms per frame** after a ~2.3 s warm-up. Phone measurements on a TECNO KJ8 are in [TESTING §2.1](TESTING-AND-EVALUATION.md); the full device spike (P0-10) is still open.

**Bundle (production build):** the first load is the app shell plus vendor chunks (`react` ≈ 99 kB, `dexie` ≈ 32 kB, `i18n` ≈ 18 kB, app ≈ 80 kB, all gzip). The animation library (`motion`, ≈ 46 kB) is no longer on the start-up path: only the lesson summary and celebrations load it. Heavy parts load on demand: the player with the 2D bench (82 kB raw / 29 kB gzip), the 3D bench with three.js and WebXR (≈ 1.18 MB raw / 321 kB gzip, only when a step shows it; it includes the studio environment, contact shadows and the bench's effects, but no physics engine), the dashboard charts, and the detector model and runtime (cached on first use). Only the onnxruntime-web binary that the WebGPU build loads is deployed (`ort-wasm-simd-threaded.asyncify.*`).

## 4. Version policy

- Use the latest stable versions at project start. Pin exact versions in `package-lock.json`.
- Upgrade only between phases, never during the final phase.

---

## 5. Risk register (technology)

| Risk | Fallback |
|------|----------|
| iOS has no WebXR | Plain 3D view today; marker mat (js-aruco2) planned |
| Slow detection on low-end phones | 320 input, quantization, worker, every-Nth-frame, tap-to-scan |
| WebGPU unavailable | WASM backend |
| Speech recognition fails offline or for `fil-PH` | Typed input; English recognition |
| No Filipino voice on some phones | On-screen text |
| Lighting changes the color reading | White card, Lab/ΔE, ranges, per-device calibration |
| LLM free-tier limits or outage | Switch provider by env; offline hints; rate limits |
| APK verification fails | Runs as a Custom Tab; submit web `.zip` + URL |
