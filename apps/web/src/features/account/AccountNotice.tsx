import { useTranslation } from 'react-i18next'

/** What an account saves, why, and the adult-help line (shown before one is made, P8-110). */
export function AccountNotice() {
  const { t } = useTranslation()
  return (
    <div className="space-y-1 rounded-2xl bg-surface-2 p-3 text-sm">
      <p>{t('account.whatSaved')}</p>
      <p>{t('account.emailUse')}</p>
      <p className="font-semibold">{t('account.under18')}</p>
    </div>
  )
}
