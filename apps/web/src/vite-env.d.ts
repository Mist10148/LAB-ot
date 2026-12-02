/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_DEFAULT_LOCALE?: string
  readonly VITE_DETECTOR_MODEL_URL?: string
  readonly VITE_FEATURE_WEBXR?: string
  readonly VITE_FEATURE_CHALLENGE_MODE?: string
  readonly VITE_FEATURE_SECOND_OPINION?: string
  readonly VITE_FEATURE_LESSON_BUILDER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
