import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.jsx'
import { AcademicProvider } from '../context/AcademicContext.jsx'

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

test('a Super Admin with multiple roles can sign in to the platform dashboard', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => new Response(JSON.stringify({
    success: true,
    data: String(url).endsWith('/api/v1/auth/login')
      ? { accessToken: 'platform-test-token', refreshToken: 'refresh-test-token', roles: ['COLLEGE_ADMIN', 'SUPER_ADMIN'], profileCompleted: true }
      : String(url).includes('/api/auth/me/access') ? { isSuperAdmin: true } : [],
  }), { headers: { 'Content-Type': 'application/json' } })))

  const { unmount } = render(<MemoryRouter initialEntries={['/login']}><AcademicProvider><App /></AcademicProvider></MemoryRouter>)
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('College Email / Mobile / ID'), 'admin@example.test')
  await user.type(screen.getByLabelText(/^Password/), 'Test-password')
  await user.click(screen.getByRole('button', { name: 'Login to Digital Campus' }))

  expect(await screen.findByRole('heading', { name: 'Platform Dashboard' })).toBeTruthy()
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
