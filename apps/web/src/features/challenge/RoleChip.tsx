import { useTranslation } from 'react-i18next'
import { BookOpenText, Camera, NotebookPen, ShieldCheck, type LucideIcon } from 'lucide-react'

const ROLES: { id: string; icon: LucideIcon }[] = [
  { id: 'reader', icon: BookOpenText },
  { id: 'camera', icon: Camera },
  { id: 'recorder', icon: NotebookPen },
  { id: 'safety', icon: ShieldCheck },
]

/**
 * Rotating roles on the shared phone: each step names who holds it next, so every
 * group member gets every job. Shown only; never scored.
 */
export function RoleChip({ stepIndex }: { stepIndex: number }) {
  const { t } = useTranslation()
  const role = ROLES[stepIndex % ROLES.length]
  const Icon = role.icon
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p
        className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-muted"
        title={t('challenge.roleHint')}
      >
        <Icon className="size-4 text-accent-ink" aria-hidden />
        {t('challenge.role', { role: t(`challenge.role_${role.id}`) })}
      </p>
      {/* What that person does this step (shared jobs keep everyone involved). */}
      <p className="text-xs text-ink-soft">{t(`challenge.role_${role.id}_tip`)}</p>
    </div>
  )
}
