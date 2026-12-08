/**
 * The sandbox bench as pure state (P8-67, docs/plans/sandbox-mode.md §3–§5): what the
 * student put on the bench, what the engine left in each vessel, and a short log of what
 * happened. Every pour goes through the hazard gate first, then the rules engine; the
 * page only renders this state. No steps, nothing to pass or fail.
 */
import type { LStr, VirtualVessel } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import type { Dir } from '@/features/bench/motion'
import {
  pour,
  standUp,
  type BenchContents,
  type PourRefusalReason,
  type ReactionEvent,
} from '@/features/rules/reactions'
import type { ComboWarning } from '@/features/rules/hazards'
import { capacityOf, knockOver } from '@/features/virtual/benchModel'
import { checkSandboxPour, idOfLiquid } from './hazardGate'
import { nothingVisible, sandboxSetup, type SandboxTable } from './table'

export type SandboxKind = 'virtual' | 'real' | 'mixed'

/** One thing that happened, for the guide's matcher and the teacher's summary. */
export interface SandboxAction {
  t: number
  kind: 'add' | 'remove' | 'pour' | 'blocked' | 'report' | 'reading' | 'scan'
  /** Material, hazard or item id. */
  id?: string
  liquid?: string
  vessel?: string
  /** The engine's reaction id (lesson/reaction) when one started. */
  reaction?: string
  state?: string | null
  nothing?: boolean
  /** A container added with a balloon on it. */
  balloon?: boolean
  /** A real-lab report: what the group says it saw. */
  saw?: 'same' | 'different' | 'nothing'
  /** A container put on the bench from a table scan (P8-185). */
  scan?: boolean
}

export interface SandboxState {
  kind: SandboxKind
  vessels: Record<string, VirtualVessel>
  /** Liquids on the bench, in the order they were put there. */
  sources: string[]
  contents: BenchContents
  log: SandboxAction[]
  /** Material and hazard ids touched, in order (for the summary and the medal). */
  explored: string[]
  /** Experiment ids the guide recognised. */
  found: string[]
  nextVessel: number
  /** Containers put on the bench from table scans, one entry per kind per add (P8-186). */
  scanAdds?: { item: ItemId; count: number }[]
}

export const MAX_VESSELS = 6
export const MAX_SOURCES = 6
export const MAX_LOG = 60
const LETTERS = 'ABCDEFGHIJKL'
const SHORT_NAME: Partial<Record<ItemId, LStr>> = {
  cup: { en: 'Cup', fil: 'Baso' },
  beaker: { en: 'Beaker', fil: 'Beaker' },
  jar: { en: 'Jar', fil: 'Garapon' },
  testTube: { en: 'Test tube', fil: 'Test tube' },
  flask: { en: 'Flask', fil: 'Flask' },
  bottle: { en: 'Bottle', fil: 'Bote' },
}

/** The short name a container gets on the bench ("Cup", not "Clear plastic cup"). */
export const shortName = (item: ItemId): LStr => SHORT_NAME[item] ?? CATALOG[item].name

export function emptySandbox(kind: SandboxKind): SandboxState {
  return {
    kind,
    vessels: {},
    sources: [],
    contents: {},
    log: [],
    explored: [],
    found: [],
    nextVessel: 0,
  }
}

/**
 * A new sandbox. The Real lab starts with four cups (A to D) for the group to report
 * into, since its bench is the group's own table; the others start empty.
 */
export function startSandbox(kind: SandboxKind, now = Date.now()): SandboxState {
  let s = emptySandbox(kind)
  if (kind === 'real') for (let i = 0; i < 4; i++) s = addVessel(s, 'cup', false, now) ?? s
  return { ...s, log: [] }
}

/** The group's table changed: newly seen materials count as explored (logged once). */
export function sawOnTable(s: SandboxState, ids: Iterable<string>, now = Date.now()): SandboxState {
  let next = s
  for (const id of ids)
    if (!next.explored.includes(id))
      next = {
        ...next,
        explored: [...next.explored, id],
        log: [...next.log, { t: now, kind: 'scan' as const, id }].slice(-MAX_LOG),
      }
  return next
}

const logged = (s: SandboxState, a: Omit<SandboxAction, 't'>, now: number): SandboxAction[] =>
  [...s.log, { ...a, t: now }].slice(-MAX_LOG)

const explore = (s: SandboxState, id: string | undefined) =>
  id && !s.explored.includes(id) ? [...s.explored, id] : s.explored

/** Puts a container on the bench; null when the bench holds the most it can. */
export function addVessel(
  s: SandboxState,
  item: ItemId,
  balloon: boolean,
  now = Date.now(),
  scan = false,
): SandboxState | null {
  if (Object.keys(s.vessels).length >= MAX_VESSELS) return null
  const letter = LETTERS[s.nextVessel % LETTERS.length]
  const id = `v${s.nextVessel + 1}`
  // Short names keep the bench's labels from overlapping ("Cup A", not "Clear plastic cup A").
  const name = shortName(item)
  const label: LStr = { en: `${name.en} ${letter}`, fil: `${name.fil ?? name.en} ${letter}` }
  return {
    ...s,
    vessels: { ...s.vessels, [id]: { item, label, ...(balloon ? { balloon: true } : {}) } },
    contents: { ...s.contents, [id]: { contents: {}, state: null, pours: 0 } },
    log: logged(
      s,
      { kind: 'add', id: item, ...(balloon ? { balloon: true } : {}), ...(scan ? { scan } : {}) },
      now,
    ),
    nextVessel: s.nextVessel + 1,
  }
}

/** Empty vessels nothing was ever poured into (the Real lab's starter cups, P8-184). */
export function unusedVessels(s: SandboxState): string[] {
  return Object.keys(s.vessels).filter((id) => {
    const c = s.contents[id]
    return !c || (c.pours === 0 && Object.keys(c.contents).length === 0)
  })
}

/** How many scanned containers can go on the bench: free spots plus unused empty vessels. */
export const roomForScan = (s: SandboxState) =>
  MAX_VESSELS - Object.keys(s.vessels).length + unusedVessels(s).length

/**
 * Puts the scanned containers on the bench, empty (P8-185). Unused empty vessels make
 * way first, so the bench shows the group's own table rather than four starter cups;
 * nothing that holds anything is ever taken off. Returns how many went on.
 */
export function addFromScan(
  s: SandboxState,
  items: readonly { item: ItemId; count: number }[],
  now = Date.now(),
): { state: SandboxState; added: number } {
  const want = items.reduce((n, i) => n + i.count, 0)
  const free = MAX_VESSELS - Object.keys(s.vessels).length
  let next = s
  for (const id of unusedVessels(s).slice(0, Math.max(0, want - free)))
    next = removeItem(next, id, now)
  let added = 0
  const record: { item: ItemId; count: number }[] = []
  for (const { item, count } of items) {
    let n = 0
    for (let k = 0; k < count; k++) {
      const after = addVessel(next, item, false, now, true)
      if (!after) break
      next = after
      n++
    }
    if (n) record.push({ item, count: n })
    added += n
  }
  if (record.length) next = { ...next, scanAdds: [...(next.scanAdds ?? []), ...record] }
  return { state: next, added }
}

/** Puts a liquid on the bench to pour from; null when full or already there. */
export function addSource(s: SandboxState, liquid: string, now = Date.now()): SandboxState | null {
  if (s.sources.includes(liquid) || s.sources.length >= MAX_SOURCES) return null
  const id = idOfLiquid(liquid)
  return {
    ...s,
    sources: [...s.sources, liquid],
    explored: explore(s, id),
    log: logged(s, { kind: 'add', id, liquid }, now),
  }
}

/** Takes a vessel (with what it holds) or a liquid off the bench. */
export function removeItem(s: SandboxState, id: string, now = Date.now()): SandboxState {
  if (s.vessels[id]) {
    const vessels = { ...s.vessels }
    const contents = { ...s.contents }
    delete vessels[id]
    delete contents[id]
    return { ...s, vessels, contents, log: logged(s, { kind: 'remove', vessel: id }, now) }
  }
  if (!s.sources.includes(id)) return s
  return {
    ...s,
    sources: s.sources.filter((x) => x !== id),
    log: logged(s, { kind: 'remove', liquid: id }, now),
  }
}

/** Everything off the bench; the log and what was explored stay. */
export function clearBench(s: SandboxState): SandboxState {
  return { ...s, vessels: {}, sources: [], contents: {} }
}

export type SandboxPourResult =
  | {
      ok: true
      state: SandboxState
      event: ReactionEvent
      /** No lesson reaction started although liquids mixed: "Nothing visible happens". */
      nothing: boolean
    }
  | { ok: false; state: SandboxState; reason: 'never_mix'; warning: ComboWarning }
  | { ok: false; state: SandboxState; reason: 'keep_alone' }
  | {
      ok: false
      state: SandboxState
      reason: PourRefusalReason
    }

/** One pour: hazard gate, then the rules engine. A blocked pour is logged too. */
export function pourSandbox(
  s: SandboxState,
  table: SandboxTable,
  liquid: string,
  vessel: string,
  now = Date.now(),
): SandboxPourResult {
  const before = s.contents[vessel]
  const gate = checkSandboxPour(before?.contents ?? {}, liquid)
  if (!gate.ok) {
    const state = {
      ...s,
      log: logged(s, { kind: 'blocked', id: idOfLiquid(liquid), liquid, vessel }, now),
    }
    return gate.reason === 'never_mix'
      ? { ok: false, state, reason: 'never_mix', warning: gate.warning }
      : { ok: false, state, reason: 'keep_alone' }
  }
  const setup = sandboxSetup(table, s.vessels, s.sources)
  const out = pour(setup, s.contents, { source: liquid, vessel }, capacityOf)
  if (!out.ok) return { ok: false, state: s, reason: out.reason }
  const after = out.contents[vessel]
  const nothing = nothingVisible(before, after, liquid)
  return {
    ok: true,
    nothing,
    event: out.event,
    state: {
      ...s,
      contents: out.contents,
      explored: explore(s, idOfLiquid(liquid)),
      log: logged(
        s,
        {
          kind: 'pour',
          id: idOfLiquid(liquid),
          liquid,
          vessel,
          reaction: out.event.reaction,
          state: out.event.state,
          nothing,
        },
        now,
      ),
    },
  }
}

/** A vessel knocked over on the bench (the engine spills). */
export function knockSandbox(s: SandboxState, vessel: string, dir: Dir): SandboxState {
  const out = knockOver({ vessels: s.vessels }, s.contents, vessel, dir)
  return out ? { ...s, contents: out.contents } : s
}

export function standUpSandbox(s: SandboxState, vessel: string): SandboxState {
  return { ...s, contents: standUp(s.contents, vessel) }
}
