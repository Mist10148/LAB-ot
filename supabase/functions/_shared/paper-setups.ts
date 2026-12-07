// Paper Mode setup model (P7-04, P7-05). Pure TypeScript with no Deno or browser APIs, so
// the ai-teacher Edge Function (prompt and server-side validation) and the web app
// (client-side validation, the editor and the setup check) share one definition.
// Spec: docs/COMPUTER-VISION.md §6.
//
// Each Paper Mode lesson lists the apparatus a drawing may contain, grounded in the
// lesson's own materials or step instructions, plus the relationships the student can
// draw: an item resting in another, and liquid poured from one item into another. Each
// drawable lesson step narrows these to its own apparatus and relations (P7-23). Only
// separating-mixtures is enabled; another chemistry lesson needs one more entry here and
// its own rules in apps/web/src/features/paper/setupCheck.ts.

export interface Localized {
  en: string
  fil: string
}

export interface ApparatusSpec {
  /** Type id used in the JSON result. */
  type: string
  /** Short name shown to students and used as the default label. */
  name: Localized
  /** How the item usually looks in a drawing (English, for the model). */
  looksLike: string
  /** Where the lesson names it: one of its materials, or the step whose instruction does. */
  grounding: { material: string } | { step: string }
  /** Most items of this type one drawing may contain (the lesson's quantity). */
  max: number
}

/**
 * A setup the drawing can show, matched to the lesson step it belongs to (P7-23). Each step
 * allows only its own apparatus and relations, so a drawing is read and checked for the
 * step the group is on.
 */
export interface SetupStageSpec {
  id: string
  /** Lesson step id; the step's title names the setup in the app. */
  step: string
  /** What a drawing of this step shows (English, for the model). */
  shows: string
  /** Apparatus types this step uses (a subset of the lesson's). */
  apparatus: readonly string[]
  /** "Rests in" pairs allowed in this step. */
  inside: Readonly<Record<string, readonly string[]>>
  /** Types liquid can be poured from, and into, in this step. */
  flowFrom: readonly string[]
  flowTo: readonly string[]
}

export interface PaperSetupSpec {
  lessonId: string
  apparatus: readonly ApparatusSpec[]
  /** "Rests in" pairs: item type -> holder types it may sit in. */
  inside: Readonly<Record<string, readonly string[]>>
  /** Types liquid can be poured from, and into. */
  flowFrom: readonly string[]
  flowTo: readonly string[]
  stages: readonly SetupStageSpec[]
}

export const PAPER_SETUPS: Readonly<Record<string, PaperSetupSpec>> = {
  'separating-mixtures': {
    lessonId: 'separating-mixtures',
    apparatus: [
      {
        type: 'cup',
        name: { en: 'Cup', fil: 'Baso' },
        looksLike: 'a clear cup or glass, drawn as an open-topped container, often labelled A or B',
        grounding: { material: 'cups' },
        max: 2,
      },
      {
        type: 'cloth',
        name: { en: 'Cloth', fil: 'Tela' },
        looksLike:
          'a thin cloth used as a filter: a sagging curve or wavy sheet over a cup mouth or inside a funnel',
        grounding: { material: 'cloth' },
        max: 1,
      },
      {
        type: 'funnel',
        name: { en: 'Funnel', fil: 'Embudo' },
        looksLike: 'a funnel or the cut-off top of a plastic bottle: a cone with a narrow spout',
        grounding: { material: 'funnel' },
        max: 1,
      },
      {
        type: 'shallow_dish',
        name: { en: 'Shallow dish', fil: 'Mababaw na pinggan' },
        looksLike: 'a shallow dish, saucer or plastic lid holding a thin layer of liquid',
        grounding: { step: 'do-evaporate' },
        max: 1,
      },
      {
        type: 'spoon',
        name: { en: 'Spoon', fil: 'Kutsara' },
        looksLike: 'a spoon for measuring and stirring',
        grounding: { material: 'spoon' },
        max: 1,
      },
    ],
    // The cloth may line the funnel or sit over a cup's mouth (the lesson's no-funnel
    // option); the funnel rests in the receiving cup.
    inside: { cloth: ['funnel', 'cup'], funnel: ['cup'] },
    flowFrom: ['cup', 'funnel', 'cloth'],
    flowTo: ['cup', 'funnel', 'cloth', 'shallow_dish'],
    // The spoon belongs to mixing (prep-mix), which has no drawing: neither step allows it.
    stages: [
      {
        id: 'filter',
        step: 'do-filter',
        shows:
          'decanting the liquid from one cup through a cloth (lining a funnel, or held over the mouth of a second cup) into the second cup',
        apparatus: ['cup', 'cloth', 'funnel'],
        inside: { cloth: ['funnel', 'cup'], funnel: ['cup'] },
        flowFrom: ['cup', 'funnel', 'cloth'],
        flowTo: ['cup', 'funnel', 'cloth'],
      },
      {
        id: 'evaporate',
        step: 'do-evaporate',
        shows:
          'pouring a little of the filtered liquid from a cup into a shallow dish that is left in the sun to evaporate',
        apparatus: ['cup', 'shallow_dish'],
        inside: {},
        flowFrom: ['cup'],
        flowTo: ['shallow_dish'],
      },
    ],
  },
}

/** Lessons whose drawings can be recognized and checked. */
export const PAPER_SETUP_LESSONS: readonly string[] = Object.keys(PAPER_SETUPS)

/** The drawable setup of a lesson step, or null when the step has none (P7-23). */
export function stageForStep(lessonId: unknown, stepId: unknown): SetupStageSpec | null {
  if (typeof lessonId !== 'string' || typeof stepId !== 'string') return null
  if (!Object.prototype.hasOwnProperty.call(PAPER_SETUPS, lessonId)) return null
  return PAPER_SETUPS[lessonId].stages.find((s) => s.step === stepId) ?? null
}

/**
 * The lesson's setup model narrowed to one step (P7-23): only that step's apparatus,
 * resting pairs and pours, and only that stage. Recognition, validation and hand entry
 * all use it, so a step can never be filled with another step's apparatus.
 */
export function stepSpec(lessonId: unknown, stepId: unknown): PaperSetupSpec | null {
  const stage = stageForStep(lessonId, stepId)
  if (!stage) return null
  const spec = PAPER_SETUPS[lessonId as string]
  return {
    lessonId: spec.lessonId,
    apparatus: spec.apparatus.filter((a) => stage.apparatus.includes(a.type)),
    inside: stage.inside,
    flowFrom: stage.flowFrom,
    flowTo: stage.flowTo,
    stages: [stage],
  }
}

/** The printed sheet (A4 portrait), mm. Must match apps/web/src/features/paper/sheet.ts. */
export const SHEET_MM = { w: 210, h: 297 } as const

export const SETUP_LIMITS = {
  /** Longest model reply accepted, characters. */
  replyChars: 8000,
  apparatus: 12,
  relations: 16,
  label: 24,
  /** Smallest box side, mm. */
  minSide: 3,
} as const

export interface ApparatusItem {
  id: string
  type: string
  label: string
  /** Top-left corner and size on the sheet, mm. */
  x: number
  y: number
  w: number
  h: number
  /** The model (or student) is not sure about this item. */
  unsure: boolean
}

export type SetupRelation =
  | { type: 'in'; item: string; holder: string; unsure: boolean }
  | { type: 'flow'; from: string; to: string; unsure: boolean }

export interface PaperSetup {
  apparatus: ApparatusItem[]
  relations: SetupRelation[]
  /** A flame, candle, stove or burner is drawn (never part of this lesson). */
  heatSource: boolean
}

export type SetupValidation = { ok: true; setup: PaperSetup } | { ok: false; errors: string[] }

const ID = /^[A-Za-z0-9_-]{1,12}$/
const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const round1 = (n: number) => Math.round(n * 10) / 10

function onlyKeys(o: Record<string, unknown>, allowed: readonly string[], at: string): string[] {
  return Object.keys(o)
    .filter((k) => !allowed.includes(k))
    .map((k) => `${at}: unknown field "${k.slice(0, 20)}"`)
}

function cleanLabel(s: string): string {
  return s
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Strict check of a recognized or edited setup against the lesson's spec. Anything
 * malformed, oversized, unknown or inconsistent is rejected with reasons; nothing is
 * repaired or guessed. Coordinates are rounded to 0.1 mm.
 */
export function validateSetup(raw: unknown, spec: PaperSetupSpec): SetupValidation {
  const errors: string[] = []
  if (!isObj(raw)) return { ok: false, errors: ['not an object'] }
  errors.push(...onlyKeys(raw, ['apparatus', 'relations', 'heatSource'], 'setup'))
  if (!Array.isArray(raw.apparatus)) errors.push('apparatus must be a list')
  if (!Array.isArray(raw.relations)) errors.push('relations must be a list')
  if (typeof raw.heatSource !== 'boolean') errors.push('heatSource must be true or false')
  if (errors.length) return { ok: false, errors }
  const rawItems = raw.apparatus as unknown[]
  const rawRels = raw.relations as unknown[]
  if (rawItems.length > SETUP_LIMITS.apparatus) return { ok: false, errors: ['too many apparatus'] }
  if (rawRels.length > SETUP_LIMITS.relations) return { ok: false, errors: ['too many relations'] }

  const types = new Map(spec.apparatus.map((a) => [a.type, a]))
  const items: ApparatusItem[] = []
  const byId = new Map<string, ApparatusItem>()
  const perType = new Map<string, number>()
  rawItems.forEach((r, i) => {
    const at = `apparatus[${i}]`
    if (!isObj(r)) return errors.push(`${at}: not an object`)
    const bad = onlyKeys(r, ['id', 'type', 'label', 'x', 'y', 'w', 'h', 'unsure'], at)
    if (bad.length) return errors.push(...bad)
    const { id, type, label, x, y, w, h, unsure } = r
    if (typeof id !== 'string' || !ID.test(id)) return errors.push(`${at}: invalid id`)
    if (byId.has(id)) return errors.push(`${at}: duplicate id "${id}"`)
    if (typeof type !== 'string' || !types.has(type))
      return errors.push(`${at}: unsupported type "${String(type).slice(0, 20)}"`)
    if (typeof label !== 'string') return errors.push(`${at}: label must be text`)
    const text = cleanLabel(label)
    if (!text || text.length > SETUP_LIMITS.label)
      return errors.push(`${at}: label too long or empty`)
    if (![x, y, w, h].every(isNum)) return errors.push(`${at}: position must be numbers`)
    const [bx, by, bw, bh] = [x, y, w, h].map((n) => round1(n as number))
    if (
      bx < 0 ||
      by < 0 ||
      bw < SETUP_LIMITS.minSide ||
      bh < SETUP_LIMITS.minSide ||
      bx + bw > SHEET_MM.w ||
      by + bh > SHEET_MM.h
    )
      return errors.push(`${at}: position outside the sheet`)
    if (unsure !== undefined && typeof unsure !== 'boolean')
      return errors.push(`${at}: unsure must be true or false`)
    const n = (perType.get(type) ?? 0) + 1
    perType.set(type, n)
    if (n > types.get(type)!.max) return errors.push(`${at}: too many of type "${type}"`)
    const item: ApparatusItem = {
      id,
      type,
      label: text,
      x: bx,
      y: by,
      w: bw,
      h: bh,
      unsure: !!unsure,
    }
    items.push(item)
    byId.set(id, item)
  })

  const relations: SetupRelation[] = []
  const seen = new Set<string>()
  const holderOf = new Map<string, string>()
  rawRels.forEach((r, i) => {
    const at = `relations[${i}]`
    if (!isObj(r)) return errors.push(`${at}: not an object`)
    if (r.unsure !== undefined && typeof r.unsure !== 'boolean')
      return errors.push(`${at}: unsure must be true or false`)
    const unsure = !!r.unsure
    if (r.type === 'in') {
      const bad = onlyKeys(r, ['type', 'item', 'holder', 'unsure'], at)
      if (bad.length) return errors.push(...bad)
      const item = typeof r.item === 'string' ? byId.get(r.item) : undefined
      const holder = typeof r.holder === 'string' ? byId.get(r.holder) : undefined
      if (!item || !holder) return errors.push(`${at}: refers to missing apparatus`)
      if (item.id === holder.id) return errors.push(`${at}: an item cannot rest in itself`)
      if (!(spec.inside[item.type] ?? []).includes(holder.type))
        return errors.push(`${at}: a ${item.type} cannot rest in a ${holder.type}`)
      if (holderOf.has(item.id))
        return errors.push(`${at}: "${item.id}" already rests in something`)
      holderOf.set(item.id, holder.id)
      relations.push({ type: 'in', item: item.id, holder: holder.id, unsure })
    } else if (r.type === 'flow') {
      const bad = onlyKeys(r, ['type', 'from', 'to', 'unsure'], at)
      if (bad.length) return errors.push(...bad)
      const from = typeof r.from === 'string' ? byId.get(r.from) : undefined
      const to = typeof r.to === 'string' ? byId.get(r.to) : undefined
      if (!from || !to) return errors.push(`${at}: refers to missing apparatus`)
      if (from.id === to.id) return errors.push(`${at}: liquid cannot flow into the same item`)
      if (!spec.flowFrom.includes(from.type) || !spec.flowTo.includes(to.type))
        return errors.push(`${at}: liquid cannot flow from a ${from.type} into a ${to.type}`)
      const key = `${from.id}>${to.id}`
      if (seen.has(key)) return errors.push(`${at}: duplicate flow`)
      seen.add(key)
      relations.push({ type: 'flow', from: from.id, to: to.id, unsure })
    } else {
      errors.push(`${at}: unsupported relation`)
    }
  })

  return errors.length
    ? { ok: false, errors }
    : { ok: true, setup: { apparatus: items, relations, heatSource: raw.heatSource as boolean } }
}

/**
 * Leave out drawn apparatus that belongs to the lesson but not to this step (for example a
 * dish in a filtering drawing), with any relation that refers to it (P7-23). Types the
 * lesson does not know are kept, so strict validation still rejects them. Untrusted input:
 * anything that is not the expected shape is passed on unchanged for validation to refuse.
 */
export function withoutOtherSteps(
  raw: unknown,
  lesson: PaperSetupSpec,
  step: PaperSetupSpec,
): { raw: unknown; ignored: number } {
  if (!isObj(raw) || !Array.isArray(raw.apparatus)) return { raw, ignored: 0 }
  const lessonTypes = new Set(lesson.apparatus.map((a) => a.type))
  const stepTypes = new Set(step.apparatus.map((a) => a.type))
  const other = (r: unknown) =>
    isObj(r) && typeof r.type === 'string' && lessonTypes.has(r.type) && !stepTypes.has(r.type)
  const kept = raw.apparatus.filter((r) => !other(r))
  const ignored = raw.apparatus.length - kept.length
  if (!ignored) return { raw, ignored: 0 }
  const keptIds = new Set(kept.flatMap((r) => (isObj(r) && typeof r.id === 'string' ? [r.id] : [])))
  const gone = new Set(
    raw.apparatus.flatMap((r) =>
      other(r) && typeof (r as { id?: unknown }).id === 'string'
        ? [(r as { id: string }).id].filter((id) => !keptIds.has(id))
        : [],
    ),
  )
  const refersToGone = (r: unknown) =>
    isObj(r) && ['item', 'holder', 'from', 'to'].some((k) => gone.has(r[k] as string))
  const relations = Array.isArray(raw.relations)
    ? raw.relations.filter((r) => !refersToGone(r))
    : raw.relations
  return { raw: { ...raw, apparatus: kept, relations }, ignored }
}

/**
 * Validate a recognized setup for one lesson step (P7-23): other steps' apparatus is left
 * out, then the rest must pass strict validation against the step's own model.
 */
export function validateStepSetup(
  raw: unknown,
  lessonId: unknown,
  stepId: unknown,
): (SetupValidation & { ignored: number }) | { ok: false; errors: string[]; ignored: 0 } {
  const step = stepSpec(lessonId, stepId)
  if (!step) return { ok: false, errors: ['unsupported step'], ignored: 0 }
  const scoped = withoutOtherSteps(raw, PAPER_SETUPS[lessonId as string], step)
  return { ...validateSetup(scoped.raw, step), ignored: scoped.ignored }
}

/** The JSON object in a model reply (possibly wrapped in a code fence), or why there is none. */
function replyObject(text: string): { ok: true; obj: unknown } | { ok: false; errors: string[] } {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, errors: ['empty reply'] }
  if (text.length > SETUP_LIMITS.replyChars) return { ok: false, errors: ['reply too long'] }
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { ok: false, errors: ['no JSON object'] }
  try {
    return { ok: true, obj: JSON.parse(text.slice(start, end + 1)) }
  } catch {
    return { ok: false, errors: ['malformed JSON'] }
  }
}

/** Parse a model reply (JSON, possibly wrapped in a code fence) and validate it strictly. */
export function parseSetupReply(text: string, spec: PaperSetupSpec): SetupValidation {
  const r = replyObject(text)
  return r.ok ? validateSetup(r.obj, spec) : r
}

/** Parse a model reply for one lesson step: other steps' apparatus is left out (P7-23). */
export function parseStepReply(
  text: string,
  lessonId: string,
  stepId: string,
): ReturnType<typeof validateStepSetup> {
  const r = replyObject(text)
  return r.ok ? validateStepSetup(r.obj, lessonId, stepId) : { ...r, ignored: 0 }
}
