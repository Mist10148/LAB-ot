import { Wifi, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { useOnline } from '@/lib/useOnline'

export function OnlineBadge() {
  const online = useOnline()
  const { t } = useTranslation()
  return online ? (
    <Badge tone="ok" aria-live="polite">
      <Wifi className="size-3.5" /> {t('app.online')}
    </Badge>
  ) : (
    <Badge tone="warn" aria-live="polite">
      <WifiOff className="size-3.5" /> {t('app.offline')}
    </Badge>
  )
}
