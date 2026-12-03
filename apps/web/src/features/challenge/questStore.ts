/**
 * The quests each group chose, per week (the only quest state that is stored; progress
 * is computed from events). Kept on this device.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { MAX_ACCEPTED, type AcceptedAt, type QuestId } from './quests'

interface QuestStore {
  /** group key -> week key -> accepted quest ids */
  accepted: Record<string, Record<string, QuestId[]>>
  /** group key -> week key -> quest id -> when it was accepted (only later work counts) */
  acceptedAt: Record<string, Record<string, AcceptedAt>>
  toggle: (group: string, week: string, id: QuestId, now?: number) => void
}

export const groupKey = (name?: string) => (name ?? '').trim().toLowerCase() || '_device'

export const useQuestStore = create<QuestStore>()(
  persist(
    (set) => ({
      accepted: {},
      acceptedAt: {},
      toggle: (group, week, id, now = Date.now()) =>
        set((s) => {
          const g = s.accepted[group] ?? {}
          const cur = g[week] ?? []
          const removing = cur.includes(id)
          if (!removing && cur.length >= MAX_ACCEPTED) return s
          const next = removing ? cur.filter((x) => x !== id) : [...cur, id]
          const at = { ...(s.acceptedAt[group]?.[week] ?? {}) }
          // Re-accepting starts over: work done before the new choice doesn't count.
          if (removing) delete at[id]
          else at[id] = now
          return {
            accepted: { ...s.accepted, [group]: { ...g, [week]: next } },
            acceptedAt: {
              ...s.acceptedAt,
              [group]: { ...(s.acceptedAt[group] ?? {}), [week]: at },
            },
          }
        }),
    }),
    { name: 'sinag-quests', storage: createJSONStorage(() => localStorage) },
  ),
)
