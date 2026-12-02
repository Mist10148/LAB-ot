/**
 * Map server and auth errors to i18n keys so teachers never see raw English
 * PostgREST or GoTrue text in a Filipino or Hiligaynon UI.
 */
export function errorKey(e: unknown): string {
  const code =
    e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : ''
  const msg = (
    e instanceof Error
      ? e.message
      : e && typeof e === 'object' && 'message' in e
        ? String((e as { message: unknown }).message)
        : ''
  ).toLowerCase()
  if (msg === 'offline' || msg.includes('failed to fetch') || msg.includes('network'))
    return 'errors.network'
  if (msg.includes('invalid login credentials')) return 'errors.badLogin'
  if (msg.includes('already registered') || msg.includes('already exists'))
    return 'errors.emailTaken'
  if (msg.includes('password')) return 'errors.weakPassword'
  if (msg.includes('email not confirmed')) return 'errors.confirmEmail'
  if (code === '42501' || msg.includes('permission') || msg.includes('not your class'))
    return 'errors.forbidden'
  if (code === '23505') return 'errors.duplicate'
  if (code === '54000' || msg.includes('rate limit')) return 'errors.rateLimited'
  return 'errors.generic'
}
