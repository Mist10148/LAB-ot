/**
 * Buttons that jump to a part of the bench and show its label (P8-292), and the narration
 * toggle (P8-293): muted by default, and only offered when reading aloud is allowed (the
 * teacher's assignment or the device's voice setting).
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { speak, stopSpeaking } from '@/lib/speech'
import { useSettings } from '@/lib/settings'
import { cardLine, type LabelCard } from './labelContent'

export function PartsBar({
  cards,
  picked,
  onPick,
  readAloud,
}: {
  cards: readonly LabelCard[]
  picked: string | null
  onPick: (id: string | null) => void
  readAloud: boolean
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const show = useSettings((s) => s.showLabels)
  const [narrate, setNarrate] = useState(false)
  if (show === 'off' || !cards.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('labels.parts')}>
      {cards.map((c) => (
        <Button
          key={c.id}
          variant={picked === c.id ? 'secondary' : 'outline'}
          size="sm"
          className="min-h-11"
          aria-pressed={picked === c.id}
          aria-label={t('labels.jump', { name: c.name })}
          onClick={() => {
            const next = picked === c.id ? null : c.id
            onPick(next)
            if (next && narrate && readAloud) speak(cardLine(c), locale)
          }}
        >
          {c.name}
        </Button>
      ))}
      {readAloud && (
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11"
          aria-pressed={narrate}
          aria-label={t('labels.narrate')}
          title={t(narrate ? 'labels.narrate' : 'labels.narrateOff')}
          onClick={() => {
            if (narrate) stopSpeaking()
            setNarrate((v) => !v)
          }}
        >
          {narrate ? (
            <Volume2 className="size-5" aria-hidden />
          ) : (
            <VolumeX className="size-5" aria-hidden />
          )}
        </Button>
      )}
    </div>
  )
}
