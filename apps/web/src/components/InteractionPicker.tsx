/**
 * Touch controls for the bench (P8-22): Direct (drag and gestures, plus tap-to-pour),
 * Buttons only (the source radio and "Pour into" buttons) or View only (for demos).
 * Shown in Settings, on the bench and inside the AR overlay; all save the same setting.
 */
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/ui/segmented'
import { useSettings, type ArInteraction } from '@/lib/settings'

const MODES: ArInteraction[] = ['direct', 'buttons', 'view']

export function InteractionPicker({ className }: { className?: string }) {
  const { t } = useTranslation()
  const mode = useSettings((s) => s.arInteraction)
  const update = useSettings((s) => s.update)
  return (
    <Segmented
      className={className}
      aria-label={t('settings.interaction')}
      options={MODES.map((m) => ({ value: m, label: t(`settings.interaction_${m}`) }))}
      value={mode}
      onChange={(arInteraction) => update({ arInteraction })}
    />
  )
}
