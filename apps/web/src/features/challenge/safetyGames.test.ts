import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { catalog, hazardsFile, materialById } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { findExperiments } from '@/features/finder/score'
import { checkCombos } from '@/features/rules/hazards'
import { db } from '@/lib/db'
import '@/i18n'
import { logGame } from './games'
import { dealKit, KIT_SIZE, KIT_SUBSTITUTE_MIN, logKit, seedOf } from './kit'
import { neverMixCards } from './neverMix'
import { computeProgress, pointsKey, POINTS } from './progress'
import { groupKey, useQuestStore } from './questStore'
import { ClassGoal } from './ui'
import { deviceStars } from './useChallenge'

const NOW = new Date(2026, 11, 3, 10).getTime() // Thu 3 Dec 2026
const DAY = 24 * 3600 * 1000
const src = { catalog, materials: materialById, hazards: hazardsFile }
let n = 0
const loose = (
  sessionId: string,
  type: LabEvent['type'],
  payload: Record<string, unknown>,
  ts = NOW,
): LabEvent => ({ id: `x${n++}`, sessionId, type, payload, clientTs: ts })

describe('Limited Kit Challenge', () => {
  const deal = dealKit(NOW, src)!

  it('deals the same kit all week and a different one next week', () => {
    expect(dealKit(NOW + DAY, src)).toEqual(deal)
    expect(dealKit(NOW + 7 * DAY, src)?.items).not.toEqual(deal.items)
    expect(seedOf('a')).not.toBe(seedOf('b'))
  })

  it('holds KIT_SIZE library materials plus exactly one hazard', () => {
    const hazards = deal.items.filter((i) => i.hazard)
    expect(hazards).toHaveLength(1)
    expect(deal.items.filter((i) => !i.hazard)).toHaveLength(KIT_SIZE)
    for (const i of deal.items.filter((x) => !x.hazard)) expect(materialById.has(i.id)).toBe(true)
  })

  it('has answers that the Finder and hazards data agree with, for many weeks', () => {
    for (let w = 0; w < 30; w++) {
      const d = dealKit(NOW + w * 7 * DAY, src)!
      const kit = d.items.filter((i) => !i.hazard).map((i) => i.id)
      const have = new Map(kit.map((id) => [id, 99]))
      const tiers = new Map(
        findExperiments(catalog, have, materialById, { maxSafety: 'S1' }).map((s) => [
          s.entry.id,
          s.tier,
        ]),
      )
      for (const q of d.questions) {
        expect(q.options.map((o) => o.id)).toContain(q.answer)
        expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length)
        if (q.id === 'experiment') {
          expect(tiers.get(q.answer)).toBe('ready')
          for (const o of q.options)
            if (o.id !== q.answer) expect(tiers.get(o.id)).not.toBe('ready')
        }
        if (q.id === 'hazard') {
          expect(hazardsFile.hazards.some((h) => h.id === q.answer)).toBe(true)
          for (const o of q.options) if (o.id !== q.answer) expect(o.hazard).toBeFalsy()
        }
        if (q.id === 'substitute') {
          const subs = materialById.get(q.missing!.id)!.substitutes
          const own = catalog.flatMap((e) => e.substitutes?.[q.missing!.id] ?? [])
          const best = [...subs, ...own].find((s) => s.id === q.answer)
          expect(best?.quality).toBeGreaterThanOrEqual(KIT_SUBSTITUTE_MIN)
        }
      }
      expect(d.questions.some((q) => q.id === 'hazard')).toBe(true)
    }
  })

  it('prefers a hazard that makes a dangerous pair with the kit when one exists', () => {
    for (let w = 0; w < 20; w++) {
      const d = dealKit(NOW + w * 7 * DAY, src)!
      const kit = d.items.filter((i) => !i.hazard).map((i) => i.id)
      const hazard = d.items.find((i) => i.hazard)!.id
      const anyPair = hazardsFile.hazards.some((h) => checkCombos([...kit, h.id]).pairs.length > 0)
      if (anyPair) expect(checkCombos([...kit, hazard]).pairs.length).toBeGreaterThan(0)
    }
  })

  it('pays points once per week, saved on the device and queued only for a learner account', async () => {
    const a = loose('kit:2026-11-30', 'kit_challenge_solved', { week: '2026-11-30' })
    const b = loose('kit:2026-11-30', 'kit_challenge_solved', { week: '2026-11-30' }, NOW + DAY)
    expect(pointsKey(a)).toBe(pointsKey(b))
    expect(computeProgress([], [a, b], { now: NOW }).points).toBe(POINTS.kit_challenge_solved)
    await logKit('2026-11-30', 3, 3, true, 'Team A')
    const saved = await db.events.where('sessionId').equals('kit:2026-11-30').toArray()
    expect(saved[0]).toMatchObject({
      type: 'kit_challenge_solved',
      payload: { hazardSpotted: true },
    })
    // Queued like any event (P8-106), with no owner: without a learner account it never
    // uploads (a group's sync sends only its class's lessons).
    const queued = await db.outbox.toArray()
    expect(queued).toHaveLength(1)
    expect(queued[0].owner ?? null).toBeNull()
  })
})

describe('Never Mix', () => {
  const cards = neverMixCards()

  it('has a card for every dangerous and every safe pair', () => {
    expect(cards.filter((c) => !c.safe)).toHaveLength(hazardsFile.pairs.length)
    expect(cards.filter((c) => c.safe)).toHaveLength(hazardsFile.safePairs.length)
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length)
  })

  it('turns a category side into a real material (bleach + an acid)', () => {
    const c = cards.find((x) => x.id === 'bleach-acid')!
    expect(['Vinegar', 'Calamansi']).toContain(
      [...materialById.values()]
        .find((m) => m.name.en === c.b.en && m.category === 'acid')
        ?.name.en.split(' ')[0],
    )
    expect(c.produces?.en).toMatch(/chlorine/)
  })

  it('never lists a safe pair that the checker calls dangerous', () => {
    for (const p of hazardsFile.safePairs) expect(checkCombos([p.a, p.b]).pairs).toHaveLength(0)
  })

  it('logs rounds on the device and a perfect round earns the Steward medal', async () => {
    await logGame('never-mix', 6, 6, 'Team A')
    const saved = await db.events.where('type').equals('minigame_played').toArray()
    expect(saved.some((e) => e.payload.game === 'never-mix')).toBe(true)
    const perfect = loose('game:never-mix', 'minigame_played', {
      game: 'never-mix',
      correct: 6,
      total: 6,
    })
    const sameDay = loose('game:never-mix', 'minigame_played', {
      game: 'never-mix',
      correct: 6,
      total: 6,
    })
    const flawed = loose(
      'game:never-mix',
      'minigame_played',
      { game: 'never-mix', correct: 5, total: 6 },
      NOW + DAY,
    )
    const kit = loose('kit:w', 'kit_challenge_solved', { week: 'w', hazardSpotted: true })
    const missed = loose('kit:v', 'kit_challenge_solved', { week: 'v', hazardSpotted: false })
    const p = computeProgress([], [perfect, sameDay, flawed, kit, missed], { now: NOW })
    expect(p.skills.steward.count).toBe(2)
    expect(p.skills.steward.tier).toBe('bronze')
  })

  it('counts loose kit events for the right group only', () => {
    const mine = loose('kit:w', 'kit_challenge_solved', {
      week: 'w',
      hazardSpotted: true,
      group: 'A',
    })
    const theirs = loose('kit:u', 'kit_challenge_solved', {
      week: 'u',
      hazardSpotted: true,
      group: 'B',
    })
    const p = computeProgress([], [mine, theirs], { now: NOW, group: { name: 'a' } })
    expect(p.skills.steward.count).toBe(1)
  })
})

describe('quest acceptance times', () => {
  it('stores when a quest was accepted and forgets it when un-chosen', () => {
    const g = groupKey(' Team A ')
    const { toggle } = useQuestStore.getState()
    toggle(g, 'w', 'predict', 1000)
    expect(useQuestStore.getState().acceptedAt[g].w['predict']).toBe(1000)
    toggle(g, 'w', 'predict', 2000)
    expect(useQuestStore.getState().acceptedAt[g].w['predict']).toBeUndefined()
    toggle(g, 'w', 'predict', 3000)
    expect(useQuestStore.getState().acceptedAt[g].w['predict']).toBe(3000)
  })
})

describe('class lantern', () => {
  it('counts stars on completed, non-demo sessions', () => {
    const s = (stars: string[], extra = {}) =>
      ({ status: 'completed', score: { stars }, ...extra }) as never
    expect(
      deviceStars([
        s(['safety', 'scientist']),
        s(['safety'], { demo: true }),
        s(['fixer'], { status: 'in_progress' }),
      ]),
    ).toBe(2)
  })

  it('shows stars against the default target when there is no teacher goal', () => {
    render(createElement(ClassGoal, { stars: 12 }))
    expect(screen.getByText(/12/)).toHaveTextContent(/30/)
  })
})
