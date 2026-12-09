import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** A lab assistant answer the group kept (P8-309), shown on its journal page. */
export interface LabNote {
  /** The question asked, so the note reads on its own. */
  question: string
  text: string
  at: number
}

/** Notes are kept per page; most pages keep only a few. */
export const NOTES_PER_PAGE = 10
/** The key for notes that are about no page in particular (shown on the contents page). */
export const GENERAL_NOTES = 'general'

interface NotesState {
  /** Journal page key ("materials:vinegar") or GENERAL_NOTES -> notes, oldest first. */
  notes: Record<string, LabNote[]>
  add: (page: string, note: LabNote) => void
  remove: (page: string, at: number) => void
}

/** Notes to self (on this device only, never sent anywhere). */
export const useLabNotes = create<NotesState>()(
  persist(
    (set) => ({
      notes: {},
      add: (page, note) =>
        set((s) => ({
          notes: { ...s.notes, [page]: [...(s.notes[page] ?? []), note].slice(-NOTES_PER_PAGE) },
        })),
      remove: (page, at) =>
        set((s) => ({
          notes: { ...s.notes, [page]: (s.notes[page] ?? []).filter((n) => n.at !== at) },
        })),
    }),
    { name: 'sinag-labbook-notes', storage: createJSONStorage(() => localStorage) },
  ),
)
