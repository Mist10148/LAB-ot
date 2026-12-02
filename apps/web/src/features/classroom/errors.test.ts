import { errorKey } from './errors'

describe('errorKey (B-38)', () => {
  it.each([
    [new Error('Failed to fetch'), 'errors.network'],
    [{ message: 'Invalid login credentials' }, 'errors.badLogin'],
    [{ message: 'User already registered' }, 'errors.emailTaken'],
    [{ code: '42501', message: 'new row violates row-level security policy' }, 'errors.forbidden'],
    [{ code: '23505', message: 'duplicate key' }, 'errors.duplicate'],
    [{ code: 'XX000', message: 'boom' }, 'errors.generic'],
    ['weird', 'errors.generic'],
  ])('%o → %s', (e, key) => expect(errorKey(e)).toBe(key))
})
