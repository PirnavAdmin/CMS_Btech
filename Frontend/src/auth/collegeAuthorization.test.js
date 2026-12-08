import test from 'node:test'
import assert from 'node:assert/strict'
import { authorizedCollegeIds, canSelectCollege, hasModuleAction, validateEffectiveAccess } from './collegeAuthorization.js'
import { canViewScreen, isPersonalWorkspace, requiredActionForScreen } from './screenPermissions.js'
import { getRoleEligibleModules } from '../pages/admin-management/rolePortalModules.js'
import { SYSTEM_MODULES } from '../pages/admin-management/systemPermissionModules.js'
import { MODULE_REGISTRY } from '../config/moduleRegistry.js'

test('Faculty Library appears once in the role matrix and opens as a personal workspace', () => {
 const modules = getRoleEligibleModules({ code: 'FACULTY' }, SYSTEM_MODULES)
 assert.deepEqual(modules.filter(module => module.id === 'library').map(module => module.name), ['Library'])
 const path = '/faculty-portal/library'
 assert.equal(isPersonalWorkspace(path, 'faculty'), true)
 assert.equal(canViewScreen(path, 'faculty', { library: { view: false } }), true)
 assert.equal(canViewScreen(path, 'faculty', { library: { view: true } }), true)
})

test('the role matrix picks up registered admin permission modules and deduplicates shared keys', () => {
 const modules = getRoleEligibleModules({ code: 'COLLEGE_ADMIN' })
 for (const screen of MODULE_REGISTRY.filter(entry => entry.roles.includes('admin') && entry.permission?.module)) {
  assert.equal(modules.filter(module => module.id === screen.permission.module).length, 1, screen.path)
 }
 const studentModules = getRoleEligibleModules({ code: 'STUDENT' })
 assert.equal(studentModules.filter(module => module.id === 'library').length, 1)
 assert.equal(studentModules.some(module => module.id === 'roles_permissions'), false)
})

test('only backend-confirmed Super Admin has platform college scope', () => {
 assert.deepEqual(authorizedCollegeIds({ role: 'admin', primaryCollegeId: 7 }), ['7'])
 assert.equal(authorizedCollegeIds({ isSuperAdmin: true }), null)
 assert.equal(canSelectCollege({ isSuperAdmin: true }, '99'), true)
 assert.equal(canSelectCollege({ isSuperAdmin: true }, 'invalid'), false)
 assert.equal(canSelectCollege(null, '7'), false)
})
test('college accounts remain at their authoritative primary college', () => {
 const account = { primaryCollegeId: 7, mappedCollegeIds: [8, '8', 9, 0], isCollegeAdmin: true }
 assert.deepEqual(authorizedCollegeIds(account), ['7'])
 assert.equal(canSelectCollege(account, '8'), false)
 assert.equal(canSelectCollege(account, '10'), false)
 assert.deepEqual(authorizedCollegeIds({ ...account, isCollegeAdmin: false }), ['7'])
 assert.deepEqual(authorizedCollegeIds({ primaryCollegeId: null, collegeId: null }, '7'), [])
})
test('view and action grants remain separate; false strings and absent mappings deny', () => {
 const access = { permissions: { fees: { view: true, create: false, edit: true } } }
 assert.equal(hasModuleAction(access, 'fees'), true)
 assert.equal(hasModuleAction(access, 'fees', 'create'), false)
 assert.equal(hasModuleAction(access, 'fees', 'edit'), true)
 assert.equal(hasModuleAction({ permissions: { fees: { view: 'true' } } }, 'fees'), false)
 assert.equal(hasModuleAction({ isSuperAdmin: true }, null), false)
 assert.equal(hasModuleAction({ isSuperAdmin: true }, 'fees', 'unknown'), false)
})
test('college access validation rejects mismatches and malformed effective matrices', () => {
 assert.throws(() => validateEffectiveAccess({ collegeId: 8, permissions: {} }, '7'), /another college/)
 for (const input of [null, [], {}, { permissions: [] }]) assert.throws(() => validateEffectiveAccess(input))
 assert.deepEqual(validateEffectiveAccess({ collegeId: 7, permissions: {} }, '7'), { collegeId: 7, permissions: {} })
})
test('shared screen policy uses registry ownership and never a normalized admin blanket grant', () => {
 assert.equal(canViewScreen('/fees/structures', 'admin', {}), false)
 assert.equal(canViewScreen('/fees/structures', 'admin', { fees: { view: true } }), true)
 assert.equal(canViewScreen('/fees/structures', 'admin', { fees: { view: true } }, { isSuperAdmin: true }), false)
 assert.equal(canViewScreen('/unknown', 'admin', {}, { isSuperAdmin: true }), false)
 assert.equal(canViewScreen('/user-access', 'admin', { roles_permissions: { view: true } }), true)
 assert.equal(canViewScreen('/rooms/3', 'admin', { rooms: { view: true } }), true)
 assert.equal(canViewScreen('/my-profile', 'admin', {}), true)
})
test('Admin and Super Admin dashboards require matching roles and backend access', () => {
 const adminAccess = { isSuperAdmin: false, permissions: { dashboard: { view: true } } }
 const superAccess = { isSuperAdmin: true }
 assert.equal(canViewScreen('/admin/dashboard', 'admin', adminAccess.permissions, adminAccess), true)
 assert.equal(canViewScreen('/admin/dashboard', 'admin', {}, { isSuperAdmin: false }), true)
 assert.equal(canViewScreen('/superadmin/dashboard', 'admin', adminAccess.permissions, adminAccess), false)
 assert.equal(canViewScreen('/admin/dashboard', 'super_admin', {}, superAccess), false)
 assert.equal(canViewScreen('/superadmin/dashboard', 'super_admin', {}, superAccess), true)
 assert.equal(canViewScreen('/superadmin/dashboard', 'super_admin', {}, { isSuperAdmin: false }), false)
})
test('obvious create/edit deep links use existing action permissions without changing URLs', () => {
 assert.equal(requiredActionForScreen('/courses/add'), 'create')
 assert.equal(requiredActionForScreen('/faculty/new?category=Teaching'), 'create')
 assert.equal(requiredActionForScreen('/courses/7/edit'), 'edit')
 assert.equal(requiredActionForScreen('/marks-management/edit-marks'), 'edit')
 assert.equal(requiredActionForScreen('/fees/structures/7/view'), 'view')
})

test('platform and college screens are scoped to their own administrator workspace', () => {
 const permissions = { colleges: { view: true, create: true }, roles_permissions: { view: true }, fees: { view: true } }
 const college = { isCollegeAdmin: true }
 const platform = { isSuperAdmin: true }
 for (const path of ['/demo-requests', '/subscriptions', '/accounts-billing', '/college-institution-management/add']) {
  assert.equal(canViewScreen(path, 'admin', permissions, college), false)
  assert.equal(canViewScreen(path, 'super_admin', {}, platform), true)
 }
 for (const path of ['/college-profile', '/user-access', '/fees/structures']) {
  assert.equal(canViewScreen(path, 'admin', permissions, college), true)
  assert.equal(canViewScreen(path, 'super_admin', {}, platform), false)
 }
 assert.equal(canViewScreen('/client-onboarding', 'admin', permissions, college), false)
 assert.equal(canViewScreen('/admin/dashboard/', 'admin', {}, college), true)
})
