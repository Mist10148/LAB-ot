/**
 * What the bench stands on (P8-173): Auto (the tray, except on the printed mat), a virtual
 * tray always, or no tray (the group's real table or tray). Shown in the Bench tools sheet
 * and in Settings; both save the same setting.
 */
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/ui/segmented'
import { useSettings, type BenchTray } from '@/lib/settings'

const TRAYS: BenchTray[] = ['auto', 'virtual', 'none']

export function TrayPicker({ className }: { className?: string }) {
  const { t } = useTranslation()
  const tray = useSettings((s) => s.benchTray)
  const update = useSettings((s) => s.update)
  return (
    <Segmented
      className={className}
      aria-label={t('settings.tray')}
      options={TRAYS.map((v) => ({ value: v, label: t(`settings.tray_${v}`) }))}
      value={tray}
      onChange={(benchTray) => update({ benchTray })}
    />
  )
}
