import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Locale } from '@/content/types'
import en from './locales/en.json'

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
  // English is bundled; other languages load the first time they are chosen, so the
  // start-up bundle carries one language, not two.
  resources: { en: { translation: en } },
  partialBundledLanguages: true,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

const loaders: Record<Exclude<Locale, 'en'>, () => Promise<{ default: object }>> = {
  fil: () => import('./locales/fil.json'),
}

/** Loads a language's strings if they are not in yet. */
export async function ensureLocale(lng: Locale): Promise<void> {
  if (lng === 'en' || i18n.hasResourceBundle(lng, 'translation')) return
  const mod = await loaders[lng]()
  i18n.addResourceBundle(lng, 'translation', mod.default, true, true)
}

/** Switches the UI language, loading it first. */
export async function switchLanguage(lng: Locale): Promise<void> {
  await ensureLocale(lng).catch(() => undefined)
  await i18n.changeLanguage(lng)
}

export default i18n
