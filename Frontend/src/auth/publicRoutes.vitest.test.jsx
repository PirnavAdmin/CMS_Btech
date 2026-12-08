import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.jsx'
import { AcademicProvider } from '../context/AcademicContext.jsx'
import { signIn } from './auth.js'

beforeEach(() => { vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false }))) })

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear() })

test.each(['/', '/login'])('%s stays accessible with a saved session and unavailable backend', async path => {
  localStorage.setItem('btech-authenticated', 'true')
  localStorage.setItem('btech-user-role', 'admin')
  localStorage.setItem('btech-access-token', 'offline-test-token')
  const fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
  vi.stubGlobal('fetch', fetch)
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  expect(screen.getAllByRole('heading').length).toBeGreaterThan(0)
  expect(screen.queryByText(/Account access could not be loaded/)).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

test('an unavailable workspace preserves navigation and hides protected page data', async () => {
  localStorage.setItem('btech-authenticated', 'true')
  localStorage.setItem('btech-user-role', 'admin')
  localStorage.setItem('btech-access-token', 'offline-test-token')
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  render(<MemoryRouter initialEntries={['/dashboard']}><App /></MemoryRouter>)
  await screen.findByText('Data is temporarily unavailable. Please try again.')
  expect(await screen.findByRole('button', { name: 'Global Settings' })).toBeTruthy()
  expect(screen.getByRole('complementary', { name: 'Primary navigation' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: /Welcome back, / })).toBeNull()
  expect(screen.queryByText('Unable to connect to your workspace')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Academic Configuration' }))
  await userEvent.click(screen.getByRole('link', { name: 'Departments' }))
  expect(await screen.findByRole('heading', { name: 'Departments' })).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
})

test('College Admin can sign out and switch to Super Admin in the same tab', async () => {
  signIn('COLLEGE_ADMIN', 'college-test-token', 'college-refresh-token', false, { collegeId: 7 })
  const fetch = vi.fn(async (url, options) => new Response(JSON.stringify({
    success: true,
    data: String(url).endsWith('/api/v1/auth/login')
      ? { accessToken: 'platform-test-token', refreshToken: 'refresh-test-token', roles: ['COLLEGE_ADMIN', 'SUPER_ADMIN'], profileCompleted: true }
      : String(url).includes('/api/auth/me/access')
        ? options.headers.Authorization === 'Bearer college-test-token'
          ? { isCollegeAdmin: true, isSuperAdmin: false, collegeId: 7, permissions: { colleges: { view: true } } }
          : { isSuperAdmin: true }
        : String(url).includes('/api/v1/colleges/7') ? { collegeId: 7, collegeName: 'Test College', status: 'Active' } : [],
  }), { headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetch)

  const { unmount } = render(<MemoryRouter initialEntries={['/dashboard']}><AcademicProvider><App /></AcademicProvider></MemoryRouter>)
  const user = userEvent.setup()
  await user.click(await screen.findByLabelText('Open account menu'))
  await user.click(screen.getByRole('button', { name: 'Sign Out' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' }))
  await user.type(screen.getByLabelText('College Email / Mobile / ID'), 'admin@example.test')
  await user.type(screen.getByLabelText(/^Password/), 'Test-password')
  await user.click(screen.getByRole('button', { name: 'Login to Digital Campus' }))

  expect(await screen.findByRole('heading', { name: 'Platform Dashboard' })).toBeTruthy()
  expect(fetch).toHaveBeenCalledWith('/api/auth/me/access', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer platform-test-token' }) }))
  expect(screen.queryByRole('heading', { name: /Welcome back, / })).toBeNull()
  const sidebar = within(await screen.findByRole('complementary', { name: 'Primary navigation' }))
  for (const name of ['Dashboard', 'Organizations', 'Demo Requests', 'Subscriptions', 'Accounts & Billing', 'Permissions', 'Platform Settings']) {
    expect(await sidebar.findByRole('link', { name })).toBeTruthy()
  }
  await user.click(sidebar.getByRole('link', { name: 'Platform Settings' }))
  expect(await screen.findByRole('heading', { name: 'Upload Logo' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'User Access Management' })).toBeNull()
  unmount()
  for (const path of ['/user-access', '/client-onboarding']) {
    const direct = render(<MemoryRouter initialEntries={[path]}><AcademicProvider><App /></AcademicProvider></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'You cannot open this page' })).toBeTruthy()
    direct.unmount()
  }
})
