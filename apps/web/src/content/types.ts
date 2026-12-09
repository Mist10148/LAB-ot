/**
 * Types for Sinag Lab content files (lessons/*.json).
 * Spec: docs/LESSON-SPEC.md and docs/EXPERIMENT-FINDER.md
 */

export type Locale = 'en' | 'fil'
export const LOCALES: Locale[] = ['en', 'fil']

/** Localized string. `en` is required; other languages fall back to `en`. */
export type LStr = { en: string } & Partial<Record<Exclude<Locale, 'en'>, string>>

export type Mode = 'full_kit' | 'improvised' | 'virtual'
export type SafetyLevel = 'S1' | 'S2'
export type Subject = 'chemistry' | 'physics' | 'biology'

// ---------- Material ontology (lessons/materials.json) ----------

/**
 * Why a material (or a way of using a substitute) needs an adult watching: it is sharp
 * or pointed (or must be cut), a chemical or medicine, or hot.
 */
export type SupervisionKind = 'sharp' | 'chemical' | 'hot'

export interface Substitute {
  id: string
  quality: number
  /** Using this substitute in this role needs an adult (e.g. cutting a bottle into a funnel). */
  supervision?: SupervisionKind
}

export interface Material {
  id: string
  name: LStr
  category: string
  icon?: string
  detectClasses: string[]
  /**
   * Container classes this liquid or powder is carried in (P8-209). The camera can't see
   * what is inside, so a confirmed container makes the kit check ask "What's in it?".
   */
  containedIn?: string[]
  roleLabel?: LStr
  substitutes: Substitute[]
  virtual: boolean
  estimatedCostPHP?: number
  /** Any step that uses this material needs an adult watching (sharp, chemical, hot). */
  supervision?: SupervisionKind
}

export interface ForbiddenItem {
  detectClass: string
  /** The hazards.json id it is (P8-158), so a seen one reaches the safety checks. */
  hazard?: string
  reason: LStr
  /**
   * Detector classes that look like this item when the model can't recognise it
   * (a bleach bottle is just a "bottle" to the COCO model). Seeing one makes the
   * group read the label before confirming.
   */
  lookalikes?: string[]
}

export interface MaterialsFile {
  version: number
  materials: Material[]
  forbidden: ForbiddenItem[]
}

// ---------- Hazards (lessons/hazards.json) ----------

/** A household chemical that is never part of an experiment. */
export interface Hazard {
  id: string
  icon: string
  name: LStr
  /** Words that name it in text (AI reply filter). */
  aliases: string[]
  why: LStr
}

/** Two things that must never be mixed. `a`/`b` are hazard or material ids, or `category:<cat>`. */
export interface HazardPair {
  id: string
  a: string
  b: string
  produces: LStr
  why: LStr
  /** Reference id in docs/REFERENCES.md. */
  source: string
}

/** Two library materials that are safe to combine (Never Mix game contrast cards). */
export interface SafePair {
  id: string
  a: string
  b: string
  why: LStr
}

export interface HazardsFile {
  version: number
  hazards: Hazard[]
  pairs: HazardPair[]
  safePairs: SafePair[]
  neverInLibrary: LStr[]
}

// ---------- Experiment catalog (lessons/catalog.json) ----------

export interface CatalogEntry {
  id: string
  title: LStr
  subject: Subject
  grades: number[]
  safety: SafetyLevel
  durationMinutes: number
  required: string[]
  optional: string[]
  /** How many of a required material the experiment needs (default 1), e.g. 5 cups. */
  quantities?: Record<string, number>
  /**
   * Substitutes that work for THIS experiment, replacing the material's general list
   * (a spoon can replace a pencil as a "bent" object, but not in a conductor test).
   */
  substitutes?: Record<string, Substitute[]>
  competency: LStr
  summary: LStr
  hasLesson: boolean
}

export interface CatalogFile {
  version: number
  experiments: CatalogEntry[]
}

// ---------- Lessons (lessons/<id>/lesson.json) ----------

export type StageId = 'prepare' | 'predict' | 'do' | 'observe' | 'explain'

export interface LessonMaterial {
  /** Lesson-local id referenced by steps and checks. */
  id: string
  /** Ontology ids that satisfy this material. */
  materialIds: string[]
  name: LStr
  quantity: number
  required: boolean
}

export interface ColorBand {
  label: string
  name: LStr
  phRange: string
  /** Typical sRGB color of the indicator in this band (calibrate per extract). */
  rgb: [number, number, number]
  class: 'acidic' | 'neutral' | 'basic'
}

/** Rectangle in normalized (0..1) coordinates of the camera frame. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Region extends Rect {
  id: string
  label: LStr
}

export interface ColorGuide {
  /** Where the white reference card / paper must appear. */
  white: Rect
  regions: Region[]
}

export interface ChoiceOption {
  id: string
  label: LStr
  /** Optional swatch color (CSS) for color choices. */
  color?: string
}

export interface Prediction {
  id: string
  type: 'color_choice' | 'choice'
  prompt: LStr
  options: ChoiceOption[]
  answer: string
  /** Other option ids that also count as correct (e.g. two neighbouring colour bands). */
  accept?: string[]
  explain: LStr
}

interface CheckBase {
  id: string
  fail: LStr
  severity?: 'unsafe'
}

export type Check =
  | (CheckBase & { type: 'present'; material: string; min?: number })
  | (CheckBase & { type: 'count'; material: string; min: number; max?: number })
  | (CheckBase & {
      type: 'absent'
      detectClass: string
      /** Self-confirm text when the camera can't rule it out. */ confirm?: LStr
    })
  | (CheckBase & { type: 'color_in'; region: string; labels: string[] })
  | (CheckBase & { type: 'color_changed'; region: string })
  | (CheckBase & { type: 'order'; after: string })
  | (CheckBase & { type: 'ack'; safetyNote: string })
  | (CheckBase & { type: 'self_report'; question: LStr })
  | (CheckBase & {
      type: 'bench'
      /** Virtual bench vessel id. */
      vessel: string
      /** Liquid (a key of the vessel's contents) that must be in it. */
      liquid: string
      /** Least and most mL of `liquid` the vessel may hold; with neither, any amount above zero. */
      min?: number
      max?: number
      /** The vessel must also have been stirred since the last thing went into it (P8-256). */
      stirred?: boolean
    })

export type CheckType = Check['type']

export type OfflineHints = Record<string, Partial<Record<Locale, string[]>> & { en: string[] }>

export interface Step {
  id: string
  title: LStr
  instruction: LStr
  materials?: string[]
  safetyNotes?: string[]
  /** Predictions asked in this step (predict stage). */
  predictions?: string[]
  /** Prediction to compare with after this step passes. */
  compareWith?: string
  /** Regions to read in an observe step. */
  observe?: string[]
  /** Reflection questions answered in this step (explain stage). */
  reflections?: string[]
  checks: Check[]
  /** Expected outcome, used for virtual materials and feedback. */
  result?: { regions?: Record<string, string>; text?: LStr }
  offlineHints?: OfflineHints
  teacherOnly?: boolean
  /** Path under /lessons/<id>/media/ (original artwork only). */
  image?: string
  /** Virtual bench behaviour: `inflates` keeps the balloon inflated once this step's action is done. */
  bench?: { inflates?: boolean; circuit?: 'closed' | 'open' | 'test' | 'series' | 'parallel' }
}

export interface Stage {
  stage: StageId
  steps: Step[]
}

export interface SafetyNote {
  text: LStr
  icon?: string
  teacherOnly?: boolean
}

export interface Reflection {
  id: string
  type: 'order' | 'multi' | 'short'
  prompt: LStr
  options?: ChoiceOption[]
  /** For order: option ids in correct order. For multi: correct option ids. */
  answer?: string[]
  /** Short answers: words a good answer uses (either language); a missing one only nudges. */
  keywords?: string[]
}

export interface Competency {
  framework: string
  grade: number
  quarter?: number
  code?: string | null
  text: LStr
}

export interface Lesson {
  id: string
  version: number
  title: LStr
  summary: LStr
  /** What the lesson teaches, shown in the Lab Book once it is done (P8-187). */
  learned?: LStr
  subject: Subject
  gradeLevels: number[]
  durationMinutes: number
  modes: Mode[]
  competencies: Competency[]
  materials: LessonMaterial[]
  colorTable?: ColorBand[]
  colorGuide?: ColorGuide
  predictions: Prediction[]
  reflections: Reflection[]
  safety: { notes: Record<string, SafetyNote>; forbidden: string[] }
  stages: Stage[]
  aiTeacher: {
    defaultHintLevel: 'strict' | 'balanced' | 'supportive'
    allowVoice: boolean
    topicSummary: string
    keyConcepts: string[]
    misconceptions: string[]
  }
  kitGuide?: { item: LStr; estimatedCostPHP: number }[]
  /** Bug hunts for Challenge Mode (P7-12). */
  challenges?: Challenge[]
  /** What the virtual bench holds and what mixes make (P8-28, LESSON-SPEC §16). */
  virtual?: LessonVirtual
  /** A two-minute demo path through this lesson (P8-212); the full lesson stays the default. */
  demo?: LessonDemo
}

// ---- Virtual bench (P8-28)

/** What a reaction shows while it runs. */
/** `stir` is made by the engine for a stir action (P8-256); lesson files never list it. */
export type ReactionEffect = 'fizz' | 'bubbles' | 'precipitate' | 'inflate' | 'evaporate' | 'stir'

/** How long a reaction takes, so the benches never hard-code it (BENCH-ART §9). */
export interface ReactionTiming {
  /** Before anything shows (a reaction that starts a moment after the pour). */
  delayMs: number
  /** The colour fade, the fizz or the filling balloon. */
  durationMs: number
  /** Bubbles dying down, precipitate settling. */
  settleMs: number
}

export interface VirtualVessel {
  /** Catalog item (BENCH-ART §7): cup, jar, bottle, beaker… */
  item: string
  /** Label when it is not a colour-guide region (those use the region's label). */
  label?: LStr
  /**
   * A balloon can go on its mouth: it shows once a source with `action: "attach"` puts
   * it there, and fills when a reaction says `inflate`.
   */
  balloon?: boolean
  /** A cloth over the mouth (a filter), shown from this step on. */
  cover?: { kind: 'cloth'; fromStep: string }
  /** Liquid it already holds when the lesson starts. */
  start?: { liquid: string; ml: number }
}

/**
 * How a source goes into a vessel, so the bench shows the right action: `pour` (tip a
 * cup or bottle), `spoon` (a spoonful of powder), `drop` (drops from a dropper),
 * `attach` (stretch a balloon over the mouth; what it holds falls in), `sun` (leave the
 * vessel in the sun so the water evaporates), `stir` (stir what is in the vessel; it
 * changes no amount, it marks the vessel stirred until something more goes in, P8-256).
 */
export type SourceAction = 'pour' | 'spoon' | 'drop' | 'attach' | 'sun' | 'stir'

export interface VirtualSource {
  /** Liquid (or powder) state in the bench's colour table. */
  liquid: string
  /** How it goes in (default `pour`). */
  action?: SourceAction
  /** Name on the bench, when it is not a lesson material (or needs a clearer name). */
  label?: LStr
  /**
   * A vessel on the bench whose contents this moves (pouring Cup A into Cup B). Up to
   * `pourMl` moves, or everything when `pourMl` is larger. With `attach`, the vessel
   * itself (the filled balloon) leaves the table and goes on the target.
   */
  from?: string
  /** What stays behind in `from` (the sand a cloth or settling keeps). */
  keep?: string[]
  /** Only these vessels take it (the rice water goes into cup A only). */
  into?: string[]
  /** How much one pour adds, mL (a teaspoon is about 5 mL). */
  pourMl: number
  /** Catalog item it is poured from. */
  item: string
  /** Only these steps offer it (the balloon is tipped in on the attach step only). */
  steps?: string[]
}

export interface VirtualReaction {
  id: string
  /** Liquids that must already be in the vessel (empty: none). */
  needs: string[]
  /** The liquid whose pour starts it. Order does not matter: needs + adds must all be in. */
  adds: string
  /** The liquid state the vessel shows afterwards (a colour-table label or a liquid id). */
  result: string
  effects: ReactionEffect[]
  timing: ReactionTiming
  /** Colour-table state of a solid that settles (with the `precipitate` effect). */
  precipitate?: string
  /** What the vessel holds afterwards (evaporation leaves only the salt crystals). */
  leaves?: { liquid: string; ml: number }
}

export interface LessonVirtual {
  /** Pour targets, keyed by colour-guide region id (cups) or another id (`bottle`). */
  vessels: Record<string, VirtualVessel>
  /** What can be poured, keyed by lesson material id. */
  sources: Record<string, VirtualSource>
  reactions: VirtualReaction[]
}

// ---- Challenge Mode (P7-12, P7-13)

export interface ChallengeSceneItem {
  id: string
  icon: string
  label: LStr
  detail?: LStr
}

export interface ChallengeBug {
  id: string
  /** Scene item that is wrong. */
  item: string
  clue?: LStr
  options: { id: string; text: LStr }[]
  answer: string
  why: LStr
}

/** Bug hunt: a broken setup the group inspects and fixes. */
export interface Challenge {
  id: string
  title: LStr
  story: LStr
  plan?: LStr
  scene: ChallengeSceneItem[]
  bugs: ChallengeBug[]
}

export type MissionNode =
  | { id: string; kind: 'lesson'; lessonId: string; story?: LStr; after?: string[] }
  | {
      id: string
      kind: 'bughunt'
      lessonId: string
      challengeId: string
      story?: LStr
      after?: string[]
    }
  | { id: string; kind: 'soon'; catalogId: string; story?: LStr; after?: string[] }

export interface MissionUnit {
  id: string
  title: LStr
  story: LStr
  nodes: MissionNode[]
}

export interface MissionsFile {
  units: MissionUnit[]
}

// ---------- Challenge Mode extras (lessons/minigames.json, lessons/almanac.json) ----------

export interface SafeOrNotCard {
  id: string
  icon: string
  safe: boolean
  text: LStr
  why: LStr
}

export interface ColourFamily {
  id: string
  /** Colour band label in the lesson's colour table, for the swatch. */
  band: string
  label: LStr
}

export interface DetectiveLiquid {
  id: string
  icon: string
  answer: string
  ph: string
  name: LStr
  why: LStr
}

export interface MiniGamesFile {
  version: number
  safeOrNot: SafeOrNotCard[]
  colourDetective: { lessonId: string; families: ColourFamily[]; liquids: DetectiveLiquid[] }
}

export interface AlmanacFile {
  version: number
  facts: Record<string, LStr>
}

/** A lab tool in the Lab Book (lessons/labbook.json, P8-187): one per bench item. */
export interface LabBookTool {
  /** A bench catalog item id (features/bench/catalog.ts gives its name). */
  id: string
  /** Material ids whose finding counts as finding this tool. */
  materials: string[]
  /** Detector classes that count as finding it. */
  detectClasses: string[]
  about: LStr
  /** How to use it, 2 to 4 short steps. */
  howTo: LStr[]
  safety: LStr
}

export interface LabBookFile {
  tools: LabBookTool[]
}

/**
 * A short demo path (P8-212): some of the lesson's own steps, one prediction and one
 * reflection. Not a copy of the lesson: `demoLesson()` derives the path from the full
 * lesson, which stays the default.
 */
export interface LessonDemo {
  modes: Mode[]
  steps: string[]
  predictions: string[]
  reflections: string[]
  /** Virtual only: vessels that start filled (vessel id -> what the engine would hold). */
  benchStart?: Record<
    string,
    { contents: Record<string, number>; state: string | null; reaction?: string; pours?: number }
  >
  /** What the presenter says at the wow moment. */
  say?: LStr
}
