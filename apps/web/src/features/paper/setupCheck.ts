/**
 * Deterministic setup check for a confirmed Paper Mode drawing (P7-05, P7-24).
 *
 * The lesson step the session is on decides the rules (P7-21): the students never pick a
 * stage, and the AI's reply is only a draft they have reviewed. Every rule comes from the
 * separating-mixtures steps:
 * - do-filter: "Place the cloth over the mouth of Cup B (inside a funnel if you have one)
 *   ... Slowly pour the water from Cup A through the cloth".
 * - do-evaporate: "Pour about 3 spoonfuls of the clear filtrate into a shallow dish ... Put
 *   it in a sunny spot", with the lesson's no-flame note ("Use only the sun").
 * A check passes only when every required rule of the step passes and nothing fails.
 * Optional apparatus (the funnel) only gives tips. No AI is involved.
 */
import {
  stageForStep,
  type ApparatusItem,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'

/** fail: must be fixed; tip: worth improving; pass: done right; info: a reminder. */
export type CheckStatus = 'pass' | 'fail' | 'tip' | 'info'

export interface SetupCheck {
  /** Rule id; the message is `paper.check.<id>_<status>`. */
  id: string
  status: CheckStatus
}

export interface SetupResult {
  checks: SetupCheck[]
  /** Every required rule of the step passed and nothing failed. */
  passed: boolean
}

type Rule = (s: PaperSetup) => SetupCheck[]

const centreY = (a: ApparatusItem) => a.y + a.h / 2

function helpers(s: PaperSetup) {
  const byId = new Map(s.apparatus.map((a) => [a.id, a]))
  const holder = (id: string) => {
    const r = s.relations.find((x) => x.type === 'in' && x.item === id)
    return r && r.type === 'in' ? byId.get(r.holder) : undefined
  }
  const flows = s.relations.flatMap((r) => (r.type === 'flow' ? [r] : []))
  const first = (type: string) => s.apparatus.find((a) => a.type === type)
  const typeOf = (id: string) => byId.get(id)?.type
  return { byId, holder, flows, first, typeOf }
}

/** "Decant through the cloth" (do-filter): cloth over Cup B, or lining a funnel in Cup B. */
const filterRules: Rule = (s) => {
  const { byId, holder, flows, first, typeOf } = helpers(s)
  const out: SetupCheck[] = []
  const cloth = first('cloth')
  if (!cloth) return [{ id: 'cloth_present', status: 'fail' }]

  // Where the cloth sits decides the receiving cup: over a cup's mouth, or lining a
  // funnel that rests in a cup.
  const sitsIn = holder(cloth.id)
  let receiver: ApparatusItem | undefined
  if (!sitsIn) out.push({ id: 'cloth_held', status: 'fail' })
  else if (sitsIn.type === 'cup') receiver = sitsIn
  else {
    const cup = holder(sitsIn.id)
    if (cup?.type === 'cup') receiver = cup
    else out.push({ id: 'funnel_in_cup', status: 'fail' })
  }
  if (!receiver) {
    if (!first('funnel')) out.push({ id: 'funnel_optional', status: 'tip' })
    return out
  }
  out.push({ id: 'cloth_held', status: 'pass' })

  // The cloth, and the funnel it lines, are the way in to the receiving cup.
  const entry = new Set([cloth.id, ...(sitsIn?.type === 'funnel' ? [sitsIn.id] : [])])
  const isSource = (id: string) => typeOf(id) === 'cup' && id !== receiver.id
  // Liquid from the other cup (Cup A) is poured into the cloth or its funnel.
  const pour = flows.some((f) => entry.has(f.to) && isSource(f.from))
  out.push({ id: 'pour_into_cloth', status: pour ? 'pass' : 'fail' })
  // Nothing goes from a cup straight into the receiving cup, skipping the cloth.
  if (flows.some((f) => f.to === receiver.id && isSource(f.from)))
    out.push({ id: 'no_bypass', status: 'fail' })
  // Nothing flows backwards: out of the receiving cup, or out of the cloth or funnel into
  // anything but the receiving cup (or from the funnel into the cloth it holds).
  const backwards = flows.some(
    (f) =>
      f.from === receiver.id || (entry.has(f.from) && f.to !== receiver.id && !entry.has(f.to)),
  )
  if (backwards) out.push({ id: 'reversed_flow', status: 'fail' })
  // The cloth (and funnel) catch the sand above the liquid they let through.
  const above = [...entry].every((id) => centreY(byId.get(id)!) < centreY(receiver))
  out.push({ id: 'cloth_above', status: above ? 'pass' : 'fail' })
  if (!first('funnel')) out.push({ id: 'funnel_optional', status: 'tip' })
  return out
}

/** "Evaporate the water in the sun" (do-evaporate): filtrate poured into a shallow dish. */
const evaporateRules: Rule = (s) => {
  const { flows, first, typeOf } = helpers(s)
  const out: SetupCheck[] = []
  const dish = first('shallow_dish')
  if (!dish) out.push({ id: 'dish_present', status: 'fail' })
  else {
    out.push({ id: 'dish_present', status: 'pass' })
    const filled = flows.some((f) => f.to === dish.id && typeOf(f.from) === 'cup')
    out.push({ id: 'dish_filled', status: filled ? 'pass' : 'fail' })
    if (flows.some((f) => f.from === dish.id)) out.push({ id: 'reversed_flow', status: 'fail' })
  }
  // The lesson's sun-only safety note is always shown for this step.
  out.push({ id: 'sun_only', status: 'info' })
  return out
}

const RULES: Readonly<Record<string, Readonly<Record<string, Rule>>>> = {
  'separating-mixtures': { filter: filterRules, evaporate: evaporateRules },
}

/** Rules that must be present and pass for the step to pass. */
const REQUIRED: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  'separating-mixtures': {
    filter: ['cloth_held', 'pour_into_cloth', 'cloth_above'],
    evaporate: ['dish_present', 'dish_filled'],
  },
}

/**
 * Check a confirmed drawing against the lesson step the session is on. Steps without a
 * drawable setup have no rules and never pass.
 */
export function checkSetup(lessonId: string, stepId: string, s: PaperSetup): SetupResult {
  const stage = stageForStep(lessonId, stepId)
  const rule = stage ? RULES[lessonId]?.[stage.id] : undefined
  if (!stage || !rule) return { checks: [], passed: false }
  const checks: SetupCheck[] = []
  // Unreviewed AI items never count: the students confirm or fix each one first.
  if (s.apparatus.some((a) => a.unsure) || s.relations.some((r) => r.unsure))
    checks.push({ id: 'review', status: 'fail' })
  // Apparatus from another step of the lesson is not part of this setup.
  if (s.apparatus.some((a) => !stage.apparatus.includes(a.type)))
    checks.push({ id: 'other_step', status: 'fail' })
  // The lesson never heats anything: a drawn flame, candle or stove always fails.
  if (s.heatSource) checks.push({ id: 'flame', status: 'fail' })
  checks.push(...rule(s))
  const required = REQUIRED[lessonId]?.[stage.id] ?? []
  const passed =
    required.length > 0 &&
    !checks.some((c) => c.status === 'fail') &&
    required.every((id) => checks.some((c) => c.id === id && c.status === 'pass'))
  return { checks, passed }
}
