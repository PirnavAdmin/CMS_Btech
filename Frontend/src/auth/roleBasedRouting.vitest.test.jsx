import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { feeCollectionApi, profileApi } from '../api/apiEndpoints.js'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import StaffPortal from '../pages/staff-portal/StaffPortal.jsx'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PortalRoute, { RoleDashboard } from '../components/portals/PortalRoute.jsx'
import { getAccessToken, getUserRole, saveRefreshedSession, signIn, signOut } from './auth.js'
import { normalizeLoginSession } from './loginSession.js'
import { ROLES } from './roles.js'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
beforeEach(() => signOut())

function mount(path) {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/dashboard" element={<RoleDashboard />} />
    <Route element={<PortalRoute roles={[ROLES.STAFF]} />}><Route path="/staff-portal/dashboard" element={<StaffPortal />} /></Route>
    <Route element={<PortalRoute roles={[ROLES.ADMIN]} permissionCheckedByChild />}><Route path="/admin/dashboard" element={<h1>Admin Dashboard</h1>} /></Route>
    <Route element={<PortalRoute roles={[ROLES.SUPER_ADMIN]} permissionCheckedByChild />}><Route path="/superadmin/dashboard" element={<h1>Super Admin Dashboard</h1>} /></Route>
    <Route path="/unauthorized" element={<h1>Unauthorized</h1>} />
    <Route path="/login" element={<h1>Login</h1>} />
  </Routes></MemoryRouter>)
}

test('Accountant claims resolve to staff after refresh, logout and repeat login', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(profileApi, 'getProfile').mockResolvedValue({ collegeId: 118 })
  vi.spyOn(feeCollectionApi, 'dashboard').mockResolvedValue({ totalPayable: 100, totalCollected: 80, totalPending: 20, totalOverdue: 0 })
  const roles = ['NON_TEACHING', 'COLLEGE_118_FINANCE_OFFICER', 'ACCOUNTANT_FEE_COLLECTOR']
  const token = role => `header.${btoa(JSON.stringify({ role, collegeId: 118 }))}.signature`
  for (const remember of [false, true]) {
    const session = normalizeLoginSession({ data: { accessToken: token(roles), user: { designation: 'Accountant' } } })
    expect(session.primaryRole).toBe('staff')
    signIn(session.primaryRole, session.accessToken, 'refresh', remember, session.user)
    mount('/dashboard')
    expect(await screen.findByText('Fee collection overview')).toBeTruthy()
    cleanup()
    saveRefreshedSession(token([...roles].reverse()), 'rotated')
    mount('/admin/dashboard')
    expect(await screen.findByText('Unauthorized')).toBeTruthy()
    cleanup()
    mount('/staff-portal/dashboard')
    expect(await screen.findByText('Fee collection overview')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Open staff account menu'))
    fireEvent.click(screen.getByText('Logout'))
    fireEvent.click(screen.getByText('Confirm Sign Out'))
    expect(await screen.findByText('Login')).toBeTruthy()
    cleanup()
    expect(getAccessToken()).toBeFalsy()
    expect(getUserRole()).toBeNull()
  }
})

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
