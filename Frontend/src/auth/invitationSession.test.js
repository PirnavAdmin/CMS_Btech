import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeLoginSession, resolvePrimaryRole } from './loginSession.js'
test('administrator login preserves the server profile completion gate', () => {
 const result = normalizeLoginSession({ data: { accessToken: 'test', roles: ['COLLEGE_ADMIN'], userId: 1, profileCompleted: false, mustChangePassword: false } })
 assert.equal(result.user.profileCompleted, false)
 assert.equal(result.user.mustChangePassword, false)
})
test('nested profile completion flags retain precedence over outer flags', () => {
 const result = normalizeLoginSession({ accessToken: 'test', roles: ['COLLEGE_ADMIN'], profileCompleted: true, user: { profileCompleted: false } })
 assert.equal(result.user.profileCompleted, false)
})
test('backend primaryRole wins over the generic user role and role-list ordering', () => {
 const result = normalizeLoginSession({ accessToken: 'test', primaryRole: 'SUPER_ADMIN', roles: ['ADMIN', 'SUPER_ADMIN'], user: { role: 'ADMIN' } })
 assert.equal(result.primaryRole, 'super_admin')
 assert.equal(result.user.role, 'super_admin')
})
test('an ambiguous role list without a primary role stays unresolved', () => {
 assert.equal(resolvePrimaryRole({ roles: ['FACULTY', 'STAFF'] }, ['FACULTY', 'STAFF']), '')
 const token = `header.${Buffer.from(JSON.stringify({ role: 'SUPER_ADMIN' })).toString('base64url')}.signature`
 assert.equal(resolvePrimaryRole({ accessToken: token, roles: ['ADMIN', 'SUPER_ADMIN'] }, ['ADMIN', 'SUPER_ADMIN']), 'super_admin')
})
