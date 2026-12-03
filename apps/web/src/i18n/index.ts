import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Locale } from '@/content/types'
import en from './locales/en.json'
import fil from './locales/fil.json'

export const LANGUAGE_NAMES: Record<Locale, string> = {
  en: 'English',
  fil: 'Filipino',
}

/** BCP-47 tags for speech APIs. */
export const SPEECH_LANG: Record<Locale, string> = {
  en: 'en-PH',
  fil: 'fil-PH',
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fil: { translation: fil },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
