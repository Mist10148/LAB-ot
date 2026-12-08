/**
 * Feature flags (PHASE-TASKS: stretch work ships behind flags so turning one off hides
 * it cleanly). Values come from VITE_FEATURE_* at build time.
 */
import { FLAG_DEFAULTS as D, parseFlag } from './flagDefaults'

export { parseFlag }
const on = parseFlag

export const flags = {
  /** Missions, badges, LAB-ot points, class goals, bug hunts, roles (P7-10–13). */
  challenge: on(import.meta.env.VITE_FEATURE_CHALLENGE_MODE, D.VITE_FEATURE_CHALLENGE_MODE),
  /** Advisory AI second opinion on low-confidence checks (P4-12). */
  secondOpinion: on(import.meta.env.VITE_FEATURE_SECOND_OPINION, D.VITE_FEATURE_SECOND_OPINION),
  /** "Place on desk" WebXR AR in the virtual bench. */
  webxr: on(import.meta.env.VITE_FEATURE_WEBXR, D.VITE_FEATURE_WEBXR),
  /** Teacher lesson builder (P7-16). */
  lessonBuilder: on(import.meta.env.VITE_FEATURE_LESSON_BUILDER, D.VITE_FEATURE_LESSON_BUILDER),
  /** Paper Mode preview: printable lab setup sheet and page scan (P7-02, P7-03). Unfinished, so off by default. */
  paperMode: on(import.meta.env.VITE_FEATURE_PAPER_MODE, D.VITE_FEATURE_PAPER_MODE),
  /** Real rigid-body physics on capable devices (P8-49–62), on since P8-62. Off: Quirky
   *  motion everywhere and no physics engine is ever downloaded. */
  physics: on(import.meta.env.VITE_FEATURE_PHYSICS, D.VITE_FEATURE_PHYSICS),
  /** Sandbox mode: free play with any material, no steps (P8-63–79). On by default since
   *  P8-114; `false` drops its route and chunks from the build. */
  sandbox: on(import.meta.env.VITE_FEATURE_SANDBOX, D.VITE_FEATURE_SANDBOX),
  /** Hand mode: work the bench with one hand in front of the camera (P8-174–181). Off by
   *  default: the Hand choice is hidden and the hand-tracking code and model never load. */
  handTracking: on(import.meta.env.VITE_FEATURE_HAND_TRACKING, D.VITE_FEATURE_HAND_TRACKING),
} as const
