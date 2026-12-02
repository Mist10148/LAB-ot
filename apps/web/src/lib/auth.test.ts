import { describe, expect, it } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { claimsOf, joinErrorReason, looksLikeFullName, stateFromSession } from './auth'

const b64 = (o: object) =>
  btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const jwt = (claims: object) => `${b64({ alg: 'HS256' })}.${b64(claims)}.sig`

describe('claimsOf', () => {
  it('decodes base64url claims', () => {
    expect(claimsOf(jwt({ user_role: 'teacher', sub: 'u1' }))).toMatchObject({
      user_role: 'teacher',
      sub: 'u1',
    })
  })
  it('returns {} for junk', () => {
    expect(claimsOf('nope')).toEqual({})
    expect(claimsOf(null)).toEqual({})
  })
})

describe('stateFromSession', () => {
  it('reads role and class from the token', () => {
    const session = {
      access_token: jwt({ user_role: 'group', class_id: 'c1', is_anonymous: true }),
      user: { id: 'u1', is_anonymous: true },
    } as unknown as Session
    expect(stateFromSession(session)).toMatchObject({
      role: 'group',
      classId: 'c1',
      anonymous: true,
      userId: 'u1',
    })
  })
  it('signed out without a session', () => {
    expect(stateFromSession(null)).toMatchObject({ userId: null, role: null, ready: true })
  })
})

describe('joinErrorReason', () => {
  it('maps join_class error codes', () => {
    expect(joinErrorReason('P0002')).toBe('invalid')
    expect(joinErrorReason('54000')).toBe('rate')
    expect(joinErrorReason('22023')).toBe('name')
    expect(joinErrorReason('XX000')).toBe('error')
    expect(joinErrorReason('28000')).toBe('error') // not signed in is not "you are a teacher"
  })
})

describe('looksLikeFullName', () => {
  it.each([
    ['Juan Dela Cruz', true],
    ['Maria Santos', true],
    ['Grupo 3', false],
    ['Team Sinag', false],
    ['Mga Bituin', false],
    ['the stars', false],
    ['Lakas', false],
    ['Pangkat Araw', false],
  ])('%s → %s', (name, expected) => {
    expect(looksLikeFullName(name)).toBe(expected)
  })
})
