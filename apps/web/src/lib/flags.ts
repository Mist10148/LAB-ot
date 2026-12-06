/**
 * Feature flags (PHASE-TASKS: stretch work ships behind flags so turning one off hides
 * it cleanly). Values come from VITE_FEATURE_* at build time.
 */
/**
 * Unset or blank keeps the default. `true`, `1`, `yes` and `on` (any case) turn a flag on;
 * anything else turns it off. Before B-157 only lowercase `true` counted, so `=1` or `=TRUE`
 * quietly turned a default-on flag off.
 */
export function parseFlag(v: string | undefined, fallback: boolean): boolean {
  const s = v?.trim().toLowerCase()
  if (!s) return fallback
  return s === 'true' || s === '1' || s === 'yes' || s === 'on'
}
const on = parseFlag

export const flags = {
  /** Missions, badges, LAB-ot points, class goals, bug hunts, roles (P7-10–13). */
  challenge: on(import.meta.env.VITE_FEATURE_CHALLENGE_MODE, true),
  /** Advisory AI second opinion on low-confidence checks (P4-12). */
  secondOpinion: on(import.meta.env.VITE_FEATURE_SECOND_OPINION, false),
  /** "Place on desk" WebXR AR in the virtual bench. */
  webxr: on(import.meta.env.VITE_FEATURE_WEBXR, true),
  /** Teacher lesson builder (P7-16). */
  lessonBuilder: on(import.meta.env.VITE_FEATURE_LESSON_BUILDER, true),
  /** Paper Mode preview: printable lab setup sheet and page scan (P7-02, P7-03). Unfinished, so off by default. */
  paperMode: on(import.meta.env.VITE_FEATURE_PAPER_MODE, false),
  /** Real rigid-body physics on capable devices (P8-49–62), on since P8-62. Off: Quirky
   *  motion everywhere and no physics engine is ever downloaded. */
  physics: on(import.meta.env.VITE_FEATURE_PHYSICS, true),
  /** Sandbox mode: free play with any material, no steps (P8-63–79). Off by default until
   *  every check passes; the route and its chunk are dropped from the build when off. */
  sandbox: on(import.meta.env.VITE_FEATURE_SANDBOX, false),
} as const
