import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Locale } from '@/content/types'
import { speak } from '@/lib/speech'
import { shouldNoteMissingVoice } from './voice'

/**
 * Read text aloud in `locale`; when the phone has no voice for it, show a note once
 * ("This phone has no Filipino voice…") and keep the text on screen.
 */
export function useReadAloud(locale: Locale) {
  const { t } = useTranslation()
  const [note, setNote] = useState<string | null>(null)
  return {
    note,
    read(text: string) {
      const r = speak(text, locale)
      if (r === 'no_voice' && shouldNoteMissingVoice(locale)) setNote(t(`voice.noVoice_${locale}`))
    },
  }
}
