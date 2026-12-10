/**
 * How the bench is worked (P8-22, P8-174): Hand (behind a flag), Touch & mouse (drag and
 * gestures, plus tap-to-pour), Buttons (the source radio, "Pour into" buttons and keys) or
 * View only (for demos).
 * Shown in Settings, on the bench and inside the AR overlay; all save the same setting.
 */
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/ui/segmented'
import { flags } from '@/lib/flags'
import { useSettings, type ArInteraction } from '@/lib/settings'

/** Hand shows only when its flag is on (P8-174). */
export const INTERACTION_MODES: ArInteraction[] = [
  ...(flags.handTracking ? (['hand'] as const) : []),
  'touch',
  'buttons',
  'view',
]

export function InteractionPicker({ className }: { className?: string }) {
  const { t } = useTranslation()
  const mode = useSettings((s) => s.arInteraction)
  const update = useSettings((s) => s.update)
  return (
    <Segmented
      className={className}
      aria-label={t('settings.interaction')}
      // Four options with long labels ("Touch & mouse", more in Filipino): two per row on a phone.
      wrap
      options={INTERACTION_MODES.map((m) => ({ value: m, label: t(`settings.interaction_${m}`) }))}
      value={mode === 'hand' && !flags.handTracking ? 'touch' : mode}
      onChange={(arInteraction) => update({ arInteraction })}
    />
  )
}
