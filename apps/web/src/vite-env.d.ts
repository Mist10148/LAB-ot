/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_DETECTOR_MODEL_URL?: string
  /** e2e builds only: answer the detector with recorded boxes (P8-211). */
  readonly VITE_E2E_DETECTIONS?: string
  readonly VITE_FEATURE_WEBXR?: string
  readonly VITE_FEATURE_CHALLENGE_MODE?: string
  readonly VITE_FEATURE_SECOND_OPINION?: string
  readonly VITE_FEATURE_LESSON_BUILDER?: string
  readonly VITE_FEATURE_PAPER_MODE?: string
  readonly VITE_FEATURE_PHYSICS?: string
  readonly VITE_FEATURE_HAND_TRACKING?: string
  readonly VITE_FEATURE_SANDBOX?: string
  readonly VITE_FEATURE_FULLSCREEN_CAMERA?: string
  readonly VITE_FEATURE_LAB_JOURNAL?: string
  readonly VITE_FEATURE_WELCOME?: string
  readonly VITE_FEATURE_TEACHER_AREA?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** onnxruntime-web version: the runtime files live in /ort/<version>/ (vite.config.ts). */
declare const __ORT_VERSION__: string
/** First 8 hex digits of the bundled model's SHA-256, added to its URL as ?v=. */
declare const __MODEL_HASH__: string
declare const __LAB_MODEL_HASH__: string
