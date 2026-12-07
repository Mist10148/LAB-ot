/**
 * The quests each group chose, per week (the only quest state that is stored; progress
 * is computed from events). Kept on this device; each choice is also logged as a
 * `quest_chosen` event, so a learner's account can bring it back on another phone (P8-106).
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { makeEvent, type LabEvent } from '@/features/assessment/events'
import { recordEvent } from '@/lib/db'
import { MAX_ACCEPTED, type AcceptedAt, type QuestId } from './quests'

interface QuestStore {
  /** group key -> week key -> accepted quest ids */
  accepted: Record<string, Record<string, QuestId[]>>
  /** group key -> week key -> quest id -> when it was accepted (only later work counts) */
  acceptedAt: Record<string, Record<string, AcceptedAt>>
  toggle: (group: string, week: string, id: QuestId, now?: number) => void
  /** Sets one choice as logged (a restore replays `quest_chosen` events). */
  apply: (group: string, week: string, id: QuestId, accepted: boolean, at: number | null) => void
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
      apply: (group, week, id, accepted, at) =>
        set((s) => {
          const cur = s.accepted[group]?.[week] ?? []
          const next = accepted ? [...new Set([...cur, id])] : cur.filter((x) => x !== id)
          const times = { ...(s.acceptedAt[group]?.[week] ?? {}) }
          if (accepted && at !== null) times[id] = at
          else delete times[id]
          return {
            accepted: { ...s.accepted, [group]: { ...(s.accepted[group] ?? {}), [week]: next } },
            acceptedAt: {
              ...s.acceptedAt,
              [group]: { ...(s.acceptedAt[group] ?? {}), [week]: times },
            },
          }
        }),
    }),
    { name: 'sinag-quests', storage: createJSONStorage(() => localStorage) },
  ),
)

/** Toggle a quest and log the choice (`quest_chosen`, local session id `quest:<week>`). */
export function toggleQuest(group: string, week: string, id: QuestId) {
  useQuestStore.getState().toggle(group, week, id)
  const s = useQuestStore.getState()
  const accepted = (s.accepted[group]?.[week] ?? []).includes(id)
  const at = s.acceptedAt[group]?.[week]?.[id] ?? null
  void recordEvent(
    makeEvent(`quest:${week}`, 'quest_chosen', { group, week, id, accepted, at }),
  ).catch((err: unknown) => console.error('Sinag: could not save the quest choice', err))
}

/** Replays logged quest choices, oldest first (restore on a new phone). */
export function applyQuestChoices(events: readonly LabEvent[]) {
  const apply = useQuestStore.getState().apply
  for (const e of [...events].sort((a, b) => a.clientTs - b.clientTs)) {
    if (e.type !== 'quest_chosen') continue
    const { group, week, id, accepted, at } = e.payload as {
      group?: unknown
      week?: unknown
      id?: unknown
      accepted?: unknown
      at?: unknown
    }
    if (typeof group !== 'string' || typeof week !== 'string' || typeof id !== 'string') continue
    apply(group, week, id as QuestId, accepted === true, typeof at === 'number' ? at : null)
  }
}
