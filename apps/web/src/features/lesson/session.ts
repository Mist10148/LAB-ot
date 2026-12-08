/**
 * Lesson session lifecycle: create, load, persist. Sessions and events live in
 * IndexedDB first (local-first) and are queued for sync.
 */
import { demoLesson, hasDemo } from '@/content/demo'
import type { Lesson, Mode } from '@/content/types'
import { makeEvent, newId } from '@/features/assessment/events'
import { DEMO_SESSION_PREFIX, db, recordEvent, saveSession, type SessionRecord } from '@/lib/db'
import { initialContents, type BenchContents } from '@/features/rules/reactions'
import type { PaperStepState } from '@/features/paper/stepResult'

export interface PlayerProgress {
  stepIndex: number
  acknowledged: string[]
  selfReports: string[]
  completedSteps: string[]
  predictions: Record<string, string>
  colors: Record<
    string,
    {
      label: string | null
      uncertain: boolean
      phRange?: string
      /** Neighbouring band the reading is also close to (shown as "Violet / Purple"). */
      alt?: string
      /** Why the camera is unsure (e.g. a tinted white card), for the hint shown. */
      reason?: string
      source?: 'camera' | 'virtual'
    }
  >
  previousColors: Record<string, string | null>
  /** Step in which each region's `previousColors` baseline was taken (B-101). */
  colorBaselineStep?: Record<string, string>
  /**
   * Lesson material ids on the virtual bench. Only read in Virtual mode (P5-13): Full Kit
   * and Improvised never count them, so ids saved by older sessions (which could fill a
   * gap virtually) are kept but ignored there. See `virtualForMode`.
   */
  virtual: string[]
  /** Lesson material ids the group confirmed by hand ("We have it"). */
  manual: string[]
  /** Lesson material ids the group said the camera got wrong ("Not right"). */
  rejected: string[]
  /**
   * Full Kit materials check (P5-10): false until the group has confirmed every required
   * material; true once done. Absent for other modes and for sessions saved before the
   * check existed, which start as before.
   */
  kitReady?: boolean
  /**
   * Improvised (P5-12): lesson material id -> documented substitute material id the group
   * accepted for it during preparation. Absent in older sessions.
   */
  substitutes?: Record<string, string>
  hintsUsed: Record<string, number>
  /** Offline hints shown per `${stepId}:${checkId}` so each issue has its own ladder. */
  issueHints: Record<string, number>
  attempts: Record<string, number>
  failedSinceHint: Record<string, boolean>
  reflections: Record<string, string[] | string>
  /** Materials already logged as detected (avoid duplicate events). */
  loggedMaterials: string[]
  /** What the virtual bench holds, as the reaction engine left it (P8-30). */
  bench?: BenchContents
  /**
   * Paper Mode per lesson step id (P7-21): paper or the on-screen bench, and the last
   * setup check of that step's drawing. Absent in older sessions.
   */
  paper?: Record<string, PaperStepState>
}

export const emptyProgress = (): PlayerProgress => ({
  stepIndex: 0,
  acknowledged: [],
  selfReports: [],
  completedSteps: [],
  predictions: {},
  colors: {},
  previousColors: {},
  virtual: [],
  manual: [],
  rejected: [],
  hintsUsed: {},
  issueHints: {},
  attempts: {},
  failedSinceHint: {},
  reflections: {},
  loggedMaterials: [],
})

type ColorReading = PlayerProgress['colors'][string]

/**
 * Apply new colour readings. The `color_changed` baseline is the colour a region had
 * before its first reading in this step (B-101): a second Check in the same step must
 * not compare against the first Check's reading, or a step that failed on another rule
 * could never pass.
 */
export function applyReadings(
  p: PlayerProgress,
  readings: Record<string, ColorReading>,
  stepId: string,
): Pick<PlayerProgress, 'colors' | 'previousColors' | 'colorBaselineStep'> {
  const colors = { ...p.colors }
  const previousColors = { ...p.previousColors }
  const colorBaselineStep = { ...p.colorBaselineStep }
  for (const [region, r] of Object.entries(readings)) {
    if (colorBaselineStep[region] !== stepId) {
      previousColors[region] = p.colors[region]?.label ?? null
      colorBaselineStep[region] = stepId
    }
    colors[region] = r
  }
  return { colors, previousColors, colorBaselineStep }
}

/**
 * The virtual materials that count in this mode (P5-13). Virtual materials are used only
 * while the group is in Virtual mode; Full Kit and Improvised count physical equipment
 * and accepted documented substitutes only.
 */
export function virtualForMode(mode: Mode | undefined, p: Pick<PlayerProgress, 'virtual'>) {
  return mode === 'virtual' ? p.virtual : []
}

/**
 * Progress as a physical mode (Full Kit, Improvised) shows it (P5-13). Simulated readings
 * from the virtual bench are set aside so they never stand in for a real observation.
 * The saved list of virtual materials stays (Virtual mode uses it again after a switch
 * back), and the events already logged are never touched.
 */
export function withoutVirtualReadings(p: PlayerProgress): PlayerProgress {
  const entries = Object.entries(p.colors)
  if (!entries.some(([, c]) => c.source === 'virtual')) return p
  return { ...p, colors: Object.fromEntries(entries.filter(([, c]) => c.source !== 'virtual')) }
}

/**
 * Progress restored from a saved session. Older sessions may hold virtual fills made in
 * Full Kit or Improvised before P5-13: they load, but those items count as missing again
 * (the group confirms them or, in Improvised, accepts a documented substitute).
 */
export function restoreProgress(state: unknown, mode: Mode): PlayerProgress {
  const restored: PlayerProgress = { ...emptyProgress(), ...(state as Partial<PlayerProgress>) }
  return mode === 'virtual' ? restored : withoutVirtualReadings(restored)
}

/**
 * Progress after the group switches an open session to another mode (P5-11). Everything
 * the group did is kept (step, confirmations, rejected camera matches, safety
 * acknowledgements, predictions, observations, bench). Virtual fills every lesson
 * material, as a new Virtual session does, and needs no preparation check. Leaving
 * Virtual sets its simulated readings aside (P5-13).
 */
export function progressForMode(
  lesson: Pick<Lesson, 'materials'>,
  p: PlayerProgress,
  mode: Mode,
): PlayerProgress {
  const next: PlayerProgress = { ...p }
  if (mode === 'virtual')
    next.virtual = [...new Set([...p.virtual, ...lesson.materials.map((m) => m.id)])]
  // A pending check carries over to Improvised, which has its own preparation (P5-12);
  // Virtual needs none. A check already done is never asked again.
  if (mode === 'virtual') delete next.kitReady
  return mode === 'virtual' ? next : withoutVirtualReadings(next)
}

export async function createSession(
  lesson: Lesson,
  mode: Mode,
  owner: {
    groupName: string
    classCode: string
    classId?: string | null
    assignmentId?: string | null
    /**
     * Start the lesson's two-minute demo path (P8-212). The presenter vouches for the
     * table, so the kit check is skipped and every material counts as confirmed by hand;
     * a Virtual bench may start pre-filled. The session is marked `demo`, stays on the
     * phone (never synced) and never counts towards progress, the dashboard or Challenge.
     */
    demo?: boolean
  },
): Promise<SessionRecord> {
  const { groupName, classCode } = owner
  const now = Date.now()
  const progress = emptyProgress()
  const demo = !!owner.demo && hasDemo(lesson, mode)
  if (mode === 'virtual') progress.virtual = lesson.materials.map((m) => m.id)
  // Full Kit and Improvised start with the materials check; nothing is filled
  // virtually (P5-10, P5-12).
  if ((mode === 'full_kit' || mode === 'improvised') && !demo) progress.kitReady = false
  if (demo && mode !== 'virtual') progress.manual = lesson.materials.map((m) => m.id)
  if (demo && mode === 'virtual' && lesson.virtual && lesson.demo?.benchStart)
    progress.bench = { ...initialContents(lesson.virtual), ...lesson.demo.benchStart }
  const path = demo ? demoLesson(lesson) : lesson
  const session: SessionRecord = {
    id: demo ? DEMO_SESSION_PREFIX + newId() : newId(),
    lessonId: lesson.id,
    mode,
    groupName: groupName || 'Group',
    classCode: classCode || null,
    classId: owner.classId ?? null,
    assignmentId: owner.assignmentId ?? null,
    status: 'in_progress',
    currentStepId: path.stages[0]?.steps[0]?.id ?? null,
    flag: null,
    startedAt: now,
    updatedAt: now,
    completedAt: null,
    state: progress,
    score: null,
    ...(demo ? { demo: true } : {}),
  }
  await saveSession(session)
  await recordEvent(
    makeEvent(session.id, 'session_started', {
      mode,
      lessonId: lesson.id,
      lessonVersion: lesson.version,
    }),
  )
  return session
}

export async function loadSession(id: string): Promise<SessionRecord | undefined> {
  return db.sessions.get(id)
}
