/**
 * Pure edits for the recognized setup (P7-05). Every function returns a new setup and
 * keeps it within the lesson's spec: positions stay on the sheet, per-type counts stay
 * within the lesson's quantities, and relationships that stop making sense are dropped.
 * Any item or relationship the student edits or confirms is no longer marked unsure.
 */
import {
  SETUP_LIMITS,
  SHEET_MM,
  type ApparatusItem,
  type PaperSetup,
  type PaperSetupSpec,
  type SetupRelation,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'

export const emptySetup = (): PaperSetup => ({ apparatus: [], relations: [], heatSource: false })

const count = (s: PaperSetup, type: string) => s.apparatus.filter((a) => a.type === type).length

export function canAdd(s: PaperSetup, spec: PaperSetupSpec, type: string): boolean {
  const a = spec.apparatus.find((x) => x.type === type)
  return !!a && count(s, type) < a.max && s.apparatus.length < SETUP_LIMITS.apparatus
}

function nextId(s: PaperSetup): string {
  const used = new Set(s.apparatus.map((a) => a.id))
  for (let n = 1; ; n++) if (!used.has(`n${n}`)) return `n${n}`
}

/** Keep a box on the sheet and at least the minimum size, rounded to 0.1 mm. */
export function clampBox(b: Pick<ApparatusItem, 'x' | 'y' | 'w' | 'h'>) {
  const r = (n: number) => Math.round(n * 10) / 10
  const min = SETUP_LIMITS.minSide
  const w = r(Math.min(Math.max(b.w, min), SHEET_MM.w))
  const h = r(Math.min(Math.max(b.h, min), SHEET_MM.h))
  const x = r(Math.min(Math.max(b.x, 0), SHEET_MM.w - w))
  const y = r(Math.min(Math.max(b.y, 0), SHEET_MM.h - h))
  return { x, y, w, h }
}

/** Is this relationship allowed between these item types? */
function allowed(spec: PaperSetupSpec, items: ApparatusItem[], r: SetupRelation): boolean {
  const get = (id: string) => items.find((a) => a.id === id)
  if (r.type === 'in') {
    const item = get(r.item)
    const holder = get(r.holder)
    return (
      !!item &&
      !!holder &&
      item.id !== holder.id &&
      (spec.inside[item.type] ?? []).includes(holder.type)
    )
  }
  const from = get(r.from)
  const to = get(r.to)
  return (
    !!from &&
    !!to &&
    from.id !== to.id &&
    spec.flowFrom.includes(from.type) &&
    spec.flowTo.includes(to.type)
  )
}

function prune(s: PaperSetup, spec: PaperSetupSpec): PaperSetup {
  return { ...s, relations: s.relations.filter((r) => allowed(spec, s.apparatus, r)) }
}

/** Add a missed item, placed in the middle of the drawing area. */
export function addItem(
  s: PaperSetup,
  spec: PaperSetupSpec,
  type: string,
  label: string,
): PaperSetup {
  if (!canAdd(s, spec, type)) return s
  const shift = (s.apparatus.length % 5) * 8
  const box = clampBox({ x: 85 + shift, y: 130 + shift, w: 40, h: 40 })
  const item: ApparatusItem = { id: nextId(s), type, label, ...box, unsure: false }
  return { ...s, apparatus: [...s.apparatus, item] }
}

/** Remove a mistaken item and every relationship that mentions it. */
export function removeItem(s: PaperSetup, id: string): PaperSetup {
  return {
    ...s,
    apparatus: s.apparatus.filter((a) => a.id !== id),
    relations: s.relations.filter((r) =>
      r.type === 'in' ? r.item !== id && r.holder !== id : r.from !== id && r.to !== id,
    ),
  }
}

/** Change an item's type, label or position. */
export function updateItem(
  s: PaperSetup,
  spec: PaperSetupSpec,
  id: string,
  patch: Partial<Pick<ApparatusItem, 'type' | 'label' | 'x' | 'y' | 'w' | 'h'>>,
): PaperSetup {
  const current = s.apparatus.find((a) => a.id === id)
  if (!current) return s
  if (patch.type !== undefined && patch.type !== current.type) {
    const others = { ...s, apparatus: s.apparatus.filter((a) => a.id !== id) }
    if (!canAdd(others, spec, patch.type)) return s
  }
  if (patch.label !== undefined) {
    const label = patch.label.replace(/[<>]/g, '').slice(0, SETUP_LIMITS.label)
    patch = { ...patch, label }
  }
  const merged = { ...current, ...patch }
  const next: ApparatusItem = { ...merged, ...clampBox(merged), unsure: false }
  return prune({ ...s, apparatus: s.apparatus.map((a) => (a.id === id ? next : a)) }, spec)
}

export function confirmItem(s: PaperSetup, id: string): PaperSetup {
  return { ...s, apparatus: s.apparatus.map((a) => (a.id === id ? { ...a, unsure: false } : a)) }
}

/** Which item does this one rest in, if any? */
export const holderOf = (s: PaperSetup, id: string): string | undefined =>
  s.relations.find(
    (r): r is Extract<SetupRelation, { type: 'in' }> => r.type === 'in' && r.item === id,
  )?.holder

/** Items this one may rest in (excluding itself). */
export function holderOptions(s: PaperSetup, spec: PaperSetupSpec, id: string): ApparatusItem[] {
  const item = s.apparatus.find((a) => a.id === id)
  if (!item) return []
  const types = spec.inside[item.type] ?? []
  return s.apparatus.filter((a) => a.id !== id && types.includes(a.type))
}

/** Set (or clear, with null) where an item rests. */
export function setHolder(
  s: PaperSetup,
  spec: PaperSetupSpec,
  id: string,
  holder: string | null,
): PaperSetup {
  const rest = s.relations.filter((r) => !(r.type === 'in' && r.item === id))
  if (holder === null) return { ...s, relations: rest }
  const rel: SetupRelation = { type: 'in', item: id, holder, unsure: false }
  if (!allowed(spec, s.apparatus, rel)) return s
  return { ...s, relations: [...rest, rel] }
}

export function addFlow(s: PaperSetup, spec: PaperSetupSpec, from: string, to: string): PaperSetup {
  const rel: SetupRelation = { type: 'flow', from, to, unsure: false }
  if (!allowed(spec, s.apparatus, rel)) return s
  if (s.relations.some((r) => r.type === 'flow' && r.from === from && r.to === to)) return s
  if (s.relations.length >= SETUP_LIMITS.relations) return s
  return { ...s, relations: [...s.relations, rel] }
}

/**
 * Turn a pour arrow round (the drawing's arrow pointed the wrong way). Returns the same
 * setup when the reversed pour is not allowed in this step or already exists.
 */
export function reverseFlow(s: PaperSetup, spec: PaperSetupSpec, index: number): PaperSetup {
  const r = s.relations[index]
  if (!r || r.type !== 'flow') return s
  const rev: SetupRelation = { type: 'flow', from: r.to, to: r.from, unsure: false }
  if (!allowed(spec, s.apparatus, rev)) return s
  if (s.relations.some((x) => x.type === 'flow' && x.from === rev.from && x.to === rev.to)) return s
  return { ...s, relations: s.relations.map((x, i) => (i === index ? rev : x)) }
}

export function removeRelation(s: PaperSetup, index: number): PaperSetup {
  return { ...s, relations: s.relations.filter((_, i) => i !== index) }
}

export function confirmRelation(s: PaperSetup, index: number): PaperSetup {
  return {
    ...s,
    relations: s.relations.map((r, i) => (i === index ? { ...r, unsure: false } : r)),
  }
}

/** Items and relationships still marked unsure; the student reviews them before checking. */
export const needsReview = (s: PaperSetup): number =>
  s.apparatus.filter((a) => a.unsure).length + s.relations.filter((r) => r.unsure).length
