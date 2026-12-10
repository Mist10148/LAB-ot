import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Locale, SafetyLevel } from '@/content/types'
import { switchLanguage } from '@/i18n'
import type { BenchTray } from '@/features/bench/surface'

export type HintLevel = 'strict' | 'balanced' | 'supportive'
export type ThemePref = 'system' | 'light' | 'dark'
/** The look: Clay Notebook (the default) or Marker Notebook (thick ink outlines, hard shadows). */
export type DesignPref = 'clay' | 'marker'

/** Graphics preset (P8-17). Low is the compatibility mode; Custom means a toggle was changed. */
export type GraphicsPreset = 'auto' | 'low' | 'medium' | 'high' | 'custom'
/** Which bench to show: Auto picks 2D without WebGL 2 or on the Low preset. */
export type BenchView = 'auto' | '3d' | '2d'
/** How the bench is worked (P8-174): Hand (camera hand tracking, behind a flag; touch still
 *  works), Touch & mouse (drag and gestures), Buttons (the pour buttons and keys) or View
 *  only. Before v6, Touch & mouse was called Direct. */
export type ArInteraction = 'hand' | 'touch' | 'buttons' | 'view'
/** What the bench stands on (P8-169): see features/bench/surface.ts. */
export type { BenchTray } from '@/features/bench/surface'
/** How detailed the bench items are drawn (P8-56). Auto follows the device check. */
export type ModelDetail = 'auto' | 'low' | 'mid' | 'high'
/** How items move when knocked (P8-49): Realistic runs a physics engine, Quirky is the
 *  light hand-made motion. Auto: Realistic with Mid-poly and High-poly, Quirky with Low-poly. */
export type PhysicsStyle = 'auto' | 'realistic' | 'quirky'

/** Show labels (P8-291): On, Only on tap, or Off. */
export type ShowLabels = 'on' | 'tap' | 'off'

export interface GraphicsSettings {
  preset: GraphicsPreset
  /** Device pixel ratio cap for the 3D canvas (1 = fastest, 2 = sharpest). Used by Custom. */
  sharpness: number
  antialias: boolean
  /** Physical (transmissive) glass instead of plain transparent material. */
  realisticGlass: boolean
  /** Floating 3D labels above the cups (otherwise labels are plain page text). */
  labels3d: boolean
  /** Liquid colour fades and the balloon animation. */
  animations: boolean
  /** On the printed mat, draw the bench smaller so it fits the paper (Job A). Not part of
   *  the presets: changing it keeps the chosen preset. */
  fitToMat: boolean
  /** Low-poly, Mid-poly or High-poly (realistic). Changing it by hand sets the preset to Custom. */
  modelDetail: ModelDetail
  /** Realistic or Quirky physics. Always selectable; never changes the preset. */
  physics: PhysicsStyle
}

/** What the device check measured (P8-58), kept per device so it runs once per release. */
export interface DeviceCheck {
  /** Version of the check; a release that changes it tests again. */
  v: number
  /** Static hints the result was measured with; when they change, test again. */
  hintsKey: string
  /** p90 time of one physics step, ms, per engine (absent: not measured). */
  physics3dMs?: number
  physics2dMs?: number
  /** Average frames per second drawing the bench at a model detail level. */
  fps: Partial<Record<'low' | 'mid' | 'high', number>>
  /** When it ran (ms since epoch). */
  at: number
}

/** Persisted settings version; see `migrateSettings`. */
export const SETTINGS_VERSION = 9

export const DEFAULT_GRAPHICS: GraphicsSettings = {
  preset: 'auto',
  sharpness: 1.5,
  antialias: true,
  realisticGlass: true,
  labels3d: true,
  animations: true,
  fitToMat: true,
  modelDetail: 'auto',
  physics: 'auto',
}

interface SettingsState {
  locale: Locale
  groupName: string
  grade: number | null
  classCode: string
  /** Teacher supervision on -> S2 experiments allowed. */
  teacherSupervision: boolean
  hintLevel: HintLevel
  /** Talk to LAB-ot and read aloud on this device (solo mode). A teacher's assignment
   *  still decides talking when a class is joined (`voiceAllowed`). */
  voice: boolean
  /** Short bench and lesson sounds (pouring, splashes, a step done). */
  sounds: boolean
  privacyAccepted: boolean
  theme: ThemePref
  design: DesignPref
  graphics: GraphicsSettings
  benchView: BenchView
  arInteraction: ArInteraction
  /** Virtual tray, no tray (the real table) or Auto, the behaviour before P8-169. */
  benchTray: BenchTray
  /** Last device check (P8-58), or null before the first bench opens. */
  deviceCheck: DeviceCheck | null
  /** "Save your progress?" was put off until then (ms), or null (P8-109). */
  accountPromptSnoozedUntil: number | null
  /** Show the hidden Demo list link in Settings (P8-214). Off by default. */
  demoList: boolean
  /** Label cards on the bench (P8-291): always for this step's parts, only on tap, or off. */
  showLabels: ShowLabels
  /**
   * The welcome page (P8-312, VITE_FEATURE_WELCOME): someone chose a way in ('done') or
   * went on without an account ('skipped'); undefined shows it on the next start.
   */
  welcome: 'done' | 'skipped' | undefined
  setLocale: (l: Locale) => void
  update: (patch: Partial<Omit<SettingsState, 'setLocale' | 'update'>>) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      locale: 'en',
      groupName: '',
      grade: null,
      classCode: '',
      // Lessons are teacher-directed (DepEd DO 006 s. 2026), so S2 experiments are shown by default.
      teacherSupervision: true,
      hintLevel: 'balanced',
      voice: true,
      sounds: true,
      privacyAccepted: false,
      // Light unless the user picks Dark or System in Settings.
      theme: 'light',
      // Saves from before the switch have no design: the merge over these defaults gives Clay.
      design: 'clay',
      graphics: DEFAULT_GRAPHICS,
      benchView: 'auto',
      arInteraction: 'touch',
      benchTray: 'auto',
      deviceCheck: null,
      accountPromptSnoozedUntil: null,
      demoList: false,
      showLabels: 'on',
      welcome: undefined,
      setLocale: (locale) => {
        void switchLanguage(locale)
        document.documentElement.lang = locale
        set({ locale })
      },
      update: (patch) => set(patch),
    }),
    {
      name: 'sinag-settings',
      storage: createJSONStorage(() => localStorage),
      version: SETTINGS_VERSION,
      migrate: (persisted, version) => migrateSettings(persisted, version) as SettingsState,
      // A newer app may add graphics fields: keep the defaults for any a save lacks.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>
        return { ...current, ...p, graphics: { ...current.graphics, ...p.graphics } }
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          void switchLanguage(state.locale)
          document.documentElement.lang = state.locale
        }
      },
    },
  ),
)

type Persisted = Partial<Omit<SettingsState, 'setLocale' | 'update'>> & { locale?: string }

/**
 * Bring a saved settings object up to the current version.
 * - v1 removed Hiligaynon: a saved 'hil' choice becomes Filipino.
 * - v2 added graphics, bench view and AR interaction (P8-17): defaults are filled in.
 * - v3 added model detail and physics style (P8-49): model detail follows the saved preset
 *   (Custom keeps High-poly when realistic glass was on, else Mid-poly); physics is Auto.
 * - v4 added the account prompt's "Not now" time (P8-109): none yet.
 * - v5 added the bench tray choice (P8-169): Auto, which is what everyone had before.
 * - v6 renamed the Direct interaction to Touch & mouse (P8-174): same behaviour.
 * - v7 added Show labels (P8-291): On when the 3D labels were on, Off when they were off.
 * - v8 marked the welcome page done for anyone past the first-run card.
 * - v9 made Light the default theme: a save still on the old System default becomes Light;
 *   a saved Dark stays Dark.
 */
export function migrateSettings(persisted: unknown, version: number): Persisted {
  const s = { ...((persisted ?? {}) as Persisted) }
  if (s.locale !== 'en' && s.locale !== 'fil') s.locale = s.locale === 'hil' ? 'fil' : 'en'
  if (version < 2) {
    s.graphics = { ...DEFAULT_GRAPHICS, ...s.graphics }
    s.benchView ??= 'auto'
    s.arInteraction ??= 'touch'
  }
  if (version < 3) {
    // Read the save's own fields: the v2 step above already filled defaults in.
    const g: Partial<GraphicsSettings> = s.graphics ?? {}
    const saved: Partial<GraphicsSettings> = (persisted as Persisted | undefined)?.graphics ?? {}
    s.graphics = {
      ...DEFAULT_GRAPHICS,
      ...g,
      modelDetail:
        saved.modelDetail ?? detailForPreset(g.preset ?? 'auto', g.realisticGlass ?? true),
      physics: saved.physics ?? 'auto',
    }
  }
  if (version < 4) s.accountPromptSnoozedUntil ??= null
  if (version < 5) s.benchTray ??= 'auto'
  if (version < 6 && (s.arInteraction as string | undefined) === 'direct') s.arInteraction = 'touch'
  if (version < 7) s.showLabels ??= s.graphics?.labels3d === false ? 'off' : 'on'
  // Anyone past the first-run card already chose: the welcome page never shows to them.
  if (version < 8 && s.privacyAccepted) s.welcome ??= 'done'
  if (version < 9 && (s.theme ?? 'system') === 'system') s.theme = 'light'
  return s
}

/** "Not now" puts the account prompt off for this long (P8-109). */
export const ACCOUNT_SNOOZE_MS = 7 * 24 * 3_600_000

/**
 * Whether to offer "Save your progress?" (P8-110): only with a backend, only to someone
 * without an account (not a teacher, not a learner already), after a finished lesson,
 * and not within 7 days of "Not now".
 */
export function shouldOfferAccount(o: {
  configured: boolean
  role: string | null
  anonymous: boolean
  completedLessons: number
  snoozedUntil: number | null
  now: number
}): boolean {
  if (!o.configured || o.completedLessons < 1) return false
  if (o.role === 'teacher' || o.role === 'learner') return false
  // An email user who is neither (a teacher who has not finished signing up) is not asked.
  if (o.role !== null && !o.anonymous) return false
  return o.snoozedUntil === null || o.now >= o.snoozedUntil
}

/** The model detail a preset stands for: Low → Low-poly, Medium → Mid-poly, High → High-poly. */
export function detailForPreset(preset: GraphicsPreset, realisticGlass = true): ModelDetail {
  switch (preset) {
    case 'low':
      return 'low'
    case 'medium':
      return 'mid'
    case 'high':
      return 'high'
    case 'custom':
      return realisticGlass ? 'high' : 'mid'
    default:
      return 'auto'
  }
}

export function maxSafetyFor(teacherSupervision: boolean): SafetyLevel {
  return teacherSupervision ? 'S2' : 'S1'
}
