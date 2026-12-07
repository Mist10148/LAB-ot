import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface FinderState {
  added: string[]
  removed: string[]
  add: (id: string) => void
  remove: (id: string) => void
  toggle: (id: string, have: boolean) => void
  clear: () => void
  /** A new scan trusts the camera again: forget items hidden in an earlier scan. */
  clearRemoved: () => void
  /** Counts the group fixed by hand ("Cups × 3", P8-94), material id -> count. */
  counts: Record<string, number>
  setCount: (id: string, n: number) => void
  /** Hazardous products the group said are near the work area (lessons/hazards.json ids). */
  nearby: string[]
  toggleNearby: (id: string) => void
  /** Material id -> first time the group had it on the table (Lab Almanac). */
  seen: Record<string, number>
  markSeen: (ids: readonly string[]) => void
}

/** Manual inventory edits (persisted per device so the table can be re-scanned). */
export const useFinderStore = create<FinderState>()(
  persist(
    (set) => ({
      added: [],
      removed: [],
      add: (id) =>
        set((s) => ({
          added: [...new Set([...s.added, id])],
          removed: s.removed.filter((x) => x !== id),
        })),
      remove: (id) =>
        set((s) => ({
          removed: [...new Set([...s.removed, id])],
          added: s.added.filter((x) => x !== id),
        })),
      toggle: (id, have) =>
        set((s) =>
          have
            ? { added: [...new Set([...s.added, id])], removed: s.removed.filter((x) => x !== id) }
            : { added: s.added.filter((x) => x !== id), removed: [...new Set([...s.removed, id])] },
        ),
      clear: () => set({ added: [], removed: [], counts: {} }),
      clearRemoved: () => set({ removed: [], counts: {} }),
      counts: {},
      setCount: (id, n) =>
        set((s) => ({ counts: { ...s.counts, [id]: Math.max(0, Math.round(n)) } })),
      nearby: [],
      toggleNearby: (id) =>
        set((s) => ({
          nearby: s.nearby.includes(id) ? s.nearby.filter((x) => x !== id) : [...s.nearby, id],
        })),
      seen: {},
      markSeen: (ids) =>
        set((s) => {
          const fresh = ids.filter((id) => s.seen[id] === undefined)
          if (!fresh.length) return s
          const now = Date.now()
          return { seen: { ...s.seen, ...Object.fromEntries(fresh.map((id) => [id, now])) } }
        }),
    }),
    { name: 'sinag-finder', storage: createJSONStorage(() => localStorage) },
  ),
)
