import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.jsx'
import { AcademicProvider } from '../context/AcademicContext.jsx'
import SessionWorkspace from './SessionWorkspace.jsx'
import { platformLogoUrl } from '../api/apiEndpoints.js'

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
  render(<MemoryRouter initialEntries={['/dashboard']}><SessionWorkspace><App /></SessionWorkspace></MemoryRouter>)
  await screen.findByText('Data is temporarily unavailable. Please try again.')
  expect(screen.getByRole('complementary', { name: 'Primary navigation' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: /Welcome back, / })).toBeNull()
  expect(screen.queryByText('Unable to connect to your workspace')).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: 'Academic Configuration' }))
  expect(await screen.findByText('Data is temporarily unavailable. Please try again.')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
})

test('a server-confirmed Super Admin can open the platform screens and publish a shared logo', async () => {
  localStorage.setItem('btech-authenticated', 'true')
  localStorage.setItem('btech-user-role', 'admin')
  const claims = { 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': ['SUPER_ADMIN', 'SuperAdmin'] }
  localStorage.setItem('btech-access-token', `header.${btoa(JSON.stringify(claims))}.signature`)
  const fetch = vi.fn(async url => new Response(JSON.stringify({
    success: true,
    data: String(url).includes('/api/auth/me/access') ? { isSuperAdmin: true } : [],
  }), { headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetch)

  render(<MemoryRouter initialEntries={['/dashboard']}><AcademicProvider><App /></AcademicProvider></MemoryRouter>)

  expect(await screen.findByRole('heading', { name: 'Platform Dashboard' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: /Welcome back, / })).toBeNull()

  const sidebar = () => within(screen.getByRole('complementary', { name: 'Primary navigation' }))
  for (const [link, heading] of [
    ['Organizations', 'Organization Configuration'],
    ['Demo Requests', 'Demo Requests'],
    ['Subscriptions', 'Subscriptions'],
    ['Accounts & Billing', 'Accounts & Billing'],
    ['Permissions', 'Permissions'],
    ['Settings', 'Platform Settings'],
  ]) {
    await userEvent.click(await sidebar().findByRole('link', { name: link }))
    await screen.findByRole('heading', { name: heading, level: 1 })
    expect(await sidebar().findByRole('link', { name: link, current: 'page' })).toBeTruthy()
  }

  const logoFile = new File(['logo'], 'platform.png', { type: 'image/png' })
  await userEvent.upload(screen.getByLabelText('Platform logo'), logoFile)
  await userEvent.click(screen.getByRole('button', { name: 'Upload logo' }))
  await screen.findByText('Platform logo saved.')
  const upload = fetch.mock.calls.find(([url, options]) => url === platformLogoUrl && options?.method === 'POST')
  expect(upload?.[1].body.get('logo').name).toBe('platform.png')
  const versionedLogo = screen.getByRole('img', { name: 'Current platform logo' }).getAttribute('src')
  expect(versionedLogo).toContain(`${platformLogoUrl}?v=`)
  expect(screen.getByRole('complementary', { name: 'Primary navigation' }).querySelector('.sidebar-brand img').getAttribute('src')).toBe(versionedLogo)

  cleanup()
  const { container } = render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)
  await waitFor(() => expect(container.querySelectorAll('.lp-platform-logo')).toHaveLength(2))
  for (const logo of container.querySelectorAll('.lp-platform-logo')) expect(logo.getAttribute('src')).toBe(versionedLogo)
}, 20000)
