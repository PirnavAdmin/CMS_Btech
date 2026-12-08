import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PortalRoute, { RoleDashboard } from '../components/portals/PortalRoute.jsx'
import { signIn, signOut } from './auth.js'
import { ROLES } from './roles.js'

afterEach(cleanup)
beforeEach(() => signOut())

function mount(path) {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/dashboard" element={<RoleDashboard />} />
    <Route element={<PortalRoute roles={[ROLES.ADMIN]} permissionCheckedByChild />}><Route path="/admin/dashboard" element={<h1>Admin Dashboard</h1>} /></Route>
    <Route element={<PortalRoute roles={[ROLES.SUPER_ADMIN]} permissionCheckedByChild />}><Route path="/superadmin/dashboard" element={<h1>Super Admin Dashboard</h1>} /></Route>
    <Route path="/unauthorized" element={<h1>Unauthorized</h1>} />
    <Route path="/login" element={<h1>Login</h1>} />
  </Routes></MemoryRouter>)
}

test('Admin login and stored session resolve to the Admin Dashboard', async () => {
  signIn('COLLEGE_ADMIN', 'access', 'refresh')
  const first = mount('/dashboard')
  expect(await screen.findByRole('heading', { name: 'Admin Dashboard' })).toBeTruthy()
  first.unmount()
  mount('/admin/dashboard')
  expect(await screen.findByRole('heading', { name: 'Admin Dashboard' })).toBeTruthy()
})

test('Super Admin login and stored session resolve to the Super Admin Dashboard', async () => {
  signIn('SUPER_ADMIN', 'access', 'refresh')
  const first = mount('/dashboard')
  expect(await screen.findByRole('heading', { name: 'Super Admin Dashboard' })).toBeTruthy()
  first.unmount()
  mount('/superadmin/dashboard')
  expect(await screen.findByRole('heading', { name: 'Super Admin Dashboard' })).toBeTruthy()
})

test('a legacy College Admin label cannot misroute a Super Admin session', async () => {
  const claims = { 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': ['SUPER_ADMIN', 'SuperAdmin'] }
  const token = `header.${btoa(JSON.stringify(claims))}.signature`
  signIn('admin', token, 'refresh')

  mount('/dashboard')
  expect(await screen.findByRole('heading', { name: 'Super Admin Dashboard' })).toBeTruthy()
  expect(sessionStorage.getItem('btech-user-role')).toBe('super_admin')
})

test.each([
  ['ADMIN', '/superadmin/dashboard'],
  ['SUPER_ADMIN', '/admin/dashboard'],
])('%s cannot open the other dashboard directly', async (role, path) => {
  signIn(role, 'access', 'refresh')
  mount(path)
  expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeTruthy()
})

test('missing role is unauthorized, logged-out and expired sessions return to login', async () => {
  signIn('', 'access', 'refresh')
  mount('/dashboard')
  expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeTruthy()
  cleanup()

  signOut()
  mount('/admin/dashboard')
  expect(await screen.findByRole('heading', { name: 'Login' })).toBeTruthy()
  cleanup()

  const expired = `header.${btoa(JSON.stringify({ exp: 1, role: 'ADMIN' }))}.signature`
  signIn('ADMIN', expired, 'refresh')
  mount('/admin/dashboard')
  expect(await screen.findByRole('heading', { name: 'Login' })).toBeTruthy()
})
