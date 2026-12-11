/**
 * What a label card on a bench object says (P8-289, docs/plans/camera-ar-layout.md §3):
 * its name and kind ("Vinegar · bottle"), one short line about it, and, when it is part of
 * this step, what to do with it ("Pour 10 mL into Cup B"). Pure: the bench, the camera
 * views and the 2D text fallback all ask it.
 */
import { almanac, labBook, tr } from '@/content'
import type { Lesson, Locale } from '@/content/types'
import type { TFunction } from 'i18next'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { cupName, type BenchSource, type BenchVessel } from '@/features/virtual/bench-shared'

export interface LabelCard {
  /** The object's id on the bench (a source or a vessel id). */
  id: string
  name: string
  /** The kind of thing it is ("bottle", "cup"), when known. */
  kind: string | null
  /** One short line about it, when there is one. */
  about: string | null
  /** What to do with it on this step, when it is part of the step. */
  todo: string | null
  /** This step's source or its target. */
  active: boolean
}

type T = TFunction

/** The first sentence, so a card stays one line long. */
export function firstSentence(text: string, max = 110): string {
  const m = /^(.+?[.!?])(\s|$)/.exec(text.trim())
  const s = (m ? m[1] : text.trim()).trim()
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s
}

function kindOf(item: string | undefined, locale: Locale): string | null {
  const spec = item ? CATALOG[item as ItemId] : undefined
  return spec ? tr(spec.name, locale).toLocaleLowerCase(locale) : null
}

function aboutItem(item: string | undefined, locale: Locale): string | null {
  const tool = item ? labBook.tools.find((x) => x.id === item) : undefined
  return tool ? firstSentence(tr(tool.about, locale)) : null
}

/** A lesson material's line: its almanac fact, else its tool's `about`. */
function aboutMaterial(lesson: Lesson, id: string, locale: Locale): string | null {
  const lm = lesson.materials.find((m) => m.id === id)
  for (const mid of lm?.materialIds ?? []) {
    const fact = almanac.facts[mid]
    if (fact) return firstSentence(tr(fact, locale))
  }
  return null
}

const VERB: Record<string, string> = {
  pour: 'labels.todoPour',
  spoon: 'labels.todoSpoon',
  drop: 'labels.todoDrop',
  attach: 'labels.todoAttach',
  sun: 'labels.todoSun',
  stir: 'labels.todoStir',
}

/** The card for a source (a bottle, a jar, a spoon of something) on this step. */
export function sourceCard(
  src: BenchSource,
  ctx: {
    lesson: Lesson
    vessels: readonly BenchVessel[]
    locale: Locale
    t: T
    /** Sources that already went into every cup this step asks for. */
    done?: ReadonlySet<string>
  },
): LabelCard {
  const { lesson, vessels, locale, t } = ctx
  const finished = !!ctx.done?.has(src.id)
  // "Cup A" for a bare letter, as on the pour buttons.
  const targets = (src.into ?? []).map((id) =>
    cupName(t, vessels.find((v) => v.id === id)?.label ?? id),
  )
  const verb = VERB[src.action ?? 'pour'] ?? VERB.pour
  const todo = t(verb, {
    ml: src.pourMl ?? '',
    into: targets.length ? targets.join(', ') : t('labels.aCup'),
    name: src.label,
  })
  return {
    id: src.id,
    name: src.label,
    kind: kindOf(src.item, locale),
    about: aboutMaterial(lesson, src.id, locale) ?? aboutItem(src.item, locale),
    // Done: the card stops asking for it, and the bench stops pointing at it.
    todo: finished ? null : todo,
    active: !finished,
  }
}

/** The card for a vessel: what it holds, and which of this step's sources go into it. */
export function vesselCard(
  v: BenchVessel,
  ctx: { sources: readonly BenchSource[]; locale: Locale; t: T; done?: ReadonlySet<string> },
): LabelCard {
  const { sources, locale, t } = ctx
  const incoming = sources.filter(
    (s) => s.into?.includes(v.id) && s.from !== v.id && !ctx.done?.has(s.id),
  )
  const holds = v.stateName
    ? t('labels.holds', { what: v.stateName.toLocaleLowerCase(locale) })
    : t('labels.empty')
  return {
    id: v.id,
    name: cupName(t, v.label),
    kind: kindOf(v.item, locale),
    about: holds,
    todo: incoming.length
      ? t('labels.todoInto', { names: incoming.map((s) => s.label).join(', ') })
      : null,
    active: incoming.length > 0,
  }
}

/** Every card on the bench for this step: sources first, then vessels. */
export function benchCards(ctx: {
  lesson: Lesson
  sources: readonly BenchSource[]
  vessels: readonly BenchVessel[]
  locale: Locale
  t: T
  done?: ReadonlySet<string>
}): LabelCard[] {
  return [
    ...ctx.sources.filter((s) => !s.from).map((s) => sourceCard(s, ctx)),
    ...ctx.vessels.map((v) => vesselCard(v, ctx)),
  ]
}

/** One line for a card, for screen readers, speech and the 2D bench's text. */
export function cardLine(c: LabelCard): string {
  return [c.kind ? `${c.name} (${c.kind})` : c.name, c.about, c.todo].filter(Boolean).join('. ')
}
