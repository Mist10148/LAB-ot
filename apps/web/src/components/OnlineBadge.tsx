import { Wifi, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { useOnline } from '@/lib/useOnline'

/** The live region stays mounted so screen readers announce the change. */
export function OnlineBadge({ className }: { className?: string }) {
  const online = useOnline()
  const { t } = useTranslation()
  return (
    <span role="status" aria-live="polite" className={className}>
      <Badge tone={online ? 'ok' : 'warn'}>
        {online ? (
          <Wifi className="size-3.5" aria-hidden />
        ) : (
          <WifiOff className="size-3.5" aria-hidden />
        )}
        {online ? t('app.online') : t('app.offline')}
      </Badge>
    </span>
  )
}
