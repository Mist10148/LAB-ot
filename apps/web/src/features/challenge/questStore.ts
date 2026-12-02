/**
 * The quests each group chose, per week (the only quest state that is stored; progress
 * is computed from events). Kept on this device.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { MAX_ACCEPTED, type QuestId } from './quests'

interface QuestStore {
  /** group key -> week key -> accepted quest ids */
  accepted: Record<string, Record<string, QuestId[]>>
  toggle: (group: string, week: string, id: QuestId) => void
}

export const groupKey = (name?: string) => (name ?? '').trim().toLowerCase() || '_device'

export const useQuestStore = create<QuestStore>()(
  persist(
    (set) => ({
      accepted: {},
      toggle: (group, week, id) =>
        set((s) => {
          const g = s.accepted[group] ?? {}
          const cur = g[week] ?? []
          const next = cur.includes(id)
            ? cur.filter((x) => x !== id)
            : cur.length >= MAX_ACCEPTED
              ? cur
              : [...cur, id]
          return { accepted: { ...s.accepted, [group]: { ...g, [week]: next } } }
        }),
    }),
    { name: 'sinag-quests', storage: createJSONStorage(() => localStorage) },
  ),
)
