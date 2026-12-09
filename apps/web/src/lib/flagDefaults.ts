/**
 * The one list of build-time feature flags and their defaults (B-168). `lib/flags.ts`
 * reads it in the app, and the build plugin in `vite.config.ts` reads it to hand the code
 * `'true'` or `'false'` for every flag, set or not. Before B-168 the plugin only defined
 * flags that were set, so an unset flag reached router.tsx's raw compare as `undefined`
 * and counted as off there, whatever its default here.
 *
 * Pure: no `import.meta`, so Node (the Vite config) can import it too.
 */
export const FLAG_DEFAULTS = {
  VITE_FEATURE_CHALLENGE_MODE: true,
  VITE_FEATURE_SECOND_OPINION: false,
  VITE_FEATURE_WEBXR: true,
  VITE_FEATURE_LESSON_BUILDER: true,
  VITE_FEATURE_PAPER_MODE: false,
  VITE_FEATURE_PHYSICS: true,
  VITE_FEATURE_SANDBOX: true,
  VITE_FEATURE_HAND_TRACKING: false,
  VITE_FEATURE_FULLSCREEN_CAMERA: false,
  VITE_FEATURE_LAB_JOURNAL: false,
  VITE_FEATURE_WELCOME: false,
  VITE_FEATURE_TEACHER_AREA: false,
} as const satisfies Record<string, boolean>

export type FlagName = keyof typeof FLAG_DEFAULTS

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

/**
 * What the build plugin defines: `import.meta.env.<FLAG>` as `"true"` or `"false"` for
 * every known flag (its default when unset), and for any other `VITE_FEATURE_*` that is set.
 */
export function flagDefines(
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const define: Record<string, string> = {}
  const names = new Set<string>([
    ...Object.keys(FLAG_DEFAULTS),
    ...Object.keys(env).filter((k) => k.startsWith('VITE_FEATURE_')),
  ])
  for (const key of names) {
    const fallback = (FLAG_DEFAULTS as Record<string, boolean>)[key]
    const raw = env[key]
    if (fallback === undefined && !raw?.trim()) continue
    define[`import.meta.env.${key}`] = JSON.stringify(String(parseFlag(raw, fallback ?? false)))
  }
  return define
}
