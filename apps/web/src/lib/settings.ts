import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Locale, SafetyLevel } from '@/content/types'
import i18n from '@/i18n'

export type HintLevel = 'strict' | 'balanced' | 'supportive'
export type ThemePref = 'system' | 'light' | 'dark'

interface SettingsState {
  locale: Locale
  groupName: string
  grade: number | null
  classCode: string
  /** Teacher supervision on -> S2 experiments allowed. */
  teacherSupervision: boolean
  hintLevel: HintLevel
  privacyAccepted: boolean
  theme: ThemePref
  setLocale: (l: Locale) => void
  update: (patch: Partial<Omit<SettingsState, 'setLocale' | 'update'>>) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      locale: 'en',
      groupName: '',
      grade: null,
      classCode: '',
      // Lessons are teacher-directed (DepEd DO 006 s. 2026), so S2 experiments are shown by default.
      teacherSupervision: true,
      hintLevel: 'balanced',
      privacyAccepted: false,
      theme: 'system',
      setLocale: (locale) => {
        void i18n.changeLanguage(locale)
        document.documentElement.lang = locale
        set({ locale })
      },
      update: (patch) => set(patch),
    }),
    {
      name: 'sinag-settings',
      storage: createJSONStorage(() => localStorage),
      // v1 removed Hiligaynon: a saved 'hil' choice becomes Filipino.
      version: 1,
      migrate: (persisted) => {
        const s = (persisted ?? {}) as Partial<SettingsState> & { locale?: string }
        if (s.locale !== 'en' && s.locale !== 'fil') s.locale = s.locale === 'hil' ? 'fil' : 'en'
        return s as SettingsState
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          void i18n.changeLanguage(state.locale)
          document.documentElement.lang = state.locale
        }
      },
    },
  ),
)

export function maxSafetyFor(teacherSupervision: boolean): SafetyLevel {
  return teacherSupervision ? 'S2' : 'S1'
}
