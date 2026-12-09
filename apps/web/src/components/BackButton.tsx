import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'

/**
 * Goes back to whatever the person was doing before this page: one step back in the
 * history, so a lesson they came from is still where they left it. Opened straight from
 * a link or a reload there is no earlier page in this app, so it goes Home instead.
 * It follows the browser's own Back button, which does the same.
 */
export function BackButton({ fallback = '/' }: { fallback?: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { key } = useLocation()
  return (
    <Button
      variant="ghost"
      size="sm"
      className="min-h-11 -ml-2"
      onClick={() => (key !== 'default' ? navigate(-1) : navigate(fallback))}
    >
      <ArrowLeft className="size-4" aria-hidden />
      {t('common.back')}
    </Button>
  )
}
