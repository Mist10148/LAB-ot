/**
 * Mini-challenges (ASSESSMENT §7.7): short, offline, no timers and no penalties.
 * A round is a few cards in a shuffled order; playing counts once per game per day.
 */
import { makeEvent } from '@/features/assessment/events'
import { recordEvent } from '@/lib/db'

export type GameId = 'safe-or-not' | 'colour-detective' | 'never-mix'
export const GAMES: readonly GameId[] = ['safe-or-not', 'never-mix', 'colour-detective']
export const ROUND_SIZE = 6

/** Small deterministic PRNG so a round can be reproduced in tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A shuffled round of `size` items (Fisher–Yates with a seeded PRNG). */
export function pickRound<T>(items: readonly T[], size: number, seed: number): T[] {
  const a = [...items]
  const r = rng(seed)
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, Math.min(size, a.length))
}

/** Record a finished round on this device (never uploaded). */
export async function logGame(game: GameId, correct: number, total: number, group: string) {
  try {
    // Queued like any event: a learner's account keeps it (P8-106); otherwise it stays here.
    await recordEvent(makeEvent(`game:${game}`, 'minigame_played', { game, correct, total, group }))
  } catch (err) {
    console.error('Sinag: could not save the game', err)
  }
}
