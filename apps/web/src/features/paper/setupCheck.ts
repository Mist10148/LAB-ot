/**
 * Deterministic setup check for a confirmed Paper Mode drawing (P7-05).
 *
 * Rules are grounded in the lesson's own steps and are chosen by the setup the students
 * say they drew, so a filtering drawing is never asked for the evaporating dish and the
 * other way round. No AI is involved. Separating-mixtures is the only lesson so far;
 * another lesson adds its stages to PAPER_SETUPS and its rules to RULES below.
 */
import type {
  ApparatusItem,
  PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'

/** fail: must be fixed; tip: worth improving; pass: done right; info: a reminder. */
export type CheckStatus = 'pass' | 'fail' | 'tip' | 'info'

export interface SetupCheck {
  /** Rule id; the message is `paper.check.<id>_<status>`. */
  id: string
  status: CheckStatus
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
  return { byId, holder, flows, first }
}

/** "Decant through the cloth" (do-filter): cloth with or without a funnel. */
const filterRules: Rule = (s) => {
  const { byId, holder, flows, first } = helpers(s)
  const out: SetupCheck[] = []
  if (s.heatSource) out.push({ id: 'flame', status: 'fail' })
  const cloth = first('cloth')
  if (!cloth) return [...out, { id: 'cloth_present', status: 'fail' }]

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

  if (receiver) {
    out.push({ id: 'cloth_held', status: 'pass' })
    // Pouring into the cloth, or into the funnel it lines, passes through the cloth.
    const entry = new Set([cloth.id, ...(sitsIn?.type === 'funnel' ? [sitsIn.id] : [])])
    const pour = flows.some(
      (f) => entry.has(f.to) && f.from !== receiver.id && byId.get(f.from)?.type === 'cup',
    )
    out.push({ id: 'pour_into_cloth', status: pour ? 'pass' : 'fail' })
    const bypass = flows.some(
      (f) => f.to === receiver.id && !entry.has(f.from) && byId.get(f.from)?.type === 'cup',
    )
    if (bypass) out.push({ id: 'no_bypass', status: 'fail' })
    // The cloth (and funnel) catch the sand above the liquid they let through.
    const above = [...entry].every((id) => centreY(byId.get(id)!) < centreY(receiver))
    out.push({ id: 'cloth_above', status: above ? 'pass' : 'fail' })
  }
  if (!first('funnel')) out.push({ id: 'funnel_optional', status: 'tip' })
  return out
}

/** "Evaporate the water in the sun" (do-evaporate). */
const evaporateRules: Rule = (s) => {
  const { byId, flows, first } = helpers(s)
  const out: SetupCheck[] = []
  if (s.heatSource) out.push({ id: 'flame', status: 'fail' })
  const dish = first('shallow_dish')
  if (!dish) out.push({ id: 'dish_present', status: 'fail' })
  else {
    const filled = flows.some((f) => f.to === dish.id && byId.get(f.from)?.type === 'cup')
    out.push({ id: 'dish_filled', status: filled ? 'pass' : 'tip' })
  }
  // The lesson's sun-only safety note is always shown for this step.
  out.push({ id: 'sun_only', status: 'info' })
  return out
}

const RULES: Readonly<Record<string, Readonly<Record<string, Rule>>>> = {
  'separating-mixtures': { filter: filterRules, evaporate: evaporateRules },
}

export function checkSetup(lessonId: string, stageId: string, s: PaperSetup): SetupCheck[] {
  const rule = RULES[lessonId]?.[stageId]
  return rule ? rule(s) : []
}

export const setupPasses = (checks: SetupCheck[]) =>
  checks.length > 0 && !checks.some((c) => c.status === 'fail')

/** Best first guess for the stage picker; the students can change it. */
export function guessStage(s: PaperSetup): 'filter' | 'evaporate' {
  const has = (t: string) => s.apparatus.some((a) => a.type === t)
  return has('shallow_dish') && !has('cloth') ? 'evaporate' : 'filter'
}
