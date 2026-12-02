import { Camera, Cpu, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useSettings } from '@/lib/settings'

/** Child-friendly privacy notice shown on first launch (P1-12, NPC child transparency). */
export function PrivacyNotice() {
  const { t } = useTranslation()
  const accepted = useSettings((s) => s.privacyAccepted)
  const update = useSettings((s) => s.update)
  return (
    <Sheet
      open={!accepted}
      onClose={() => undefined}
      title={t('privacy.title')}
      dismissable={false}
    >
      <ul className="space-y-4 text-base">
        <li className="flex gap-3">
          <Camera className="mt-0.5 size-6 shrink-0 text-accent-ink" aria-hidden />
          <span>{t('privacy.body1')}</span>
        </li>
        <li className="flex gap-3">
          <Cpu className="mt-0.5 size-6 shrink-0 text-accent-ink" aria-hidden />
          <span>{t('privacy.body2')}</span>
        </li>
        <li className="flex gap-3">
          <UserRound className="mt-0.5 size-6 shrink-0 text-accent-ink" aria-hidden />
          <span>{t('privacy.body3')}</span>
        </li>
      </ul>
      <Button className="mt-6" block size="lg" onClick={() => update({ privacyAccepted: true })}>
        {t('privacy.accept')}
      </Button>
    </Sheet>
  )
}
