import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import App from '../App.jsx'
import SessionWorkspace from './SessionWorkspace.jsx'
import { getAccessToken, getRefreshToken, getUserRole, signIn, signOut } from './auth.js'
import { authAccessApi, login, refreshAccessToken } from '../api/apiEndpoints.js'

const claimKey = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'
const jwt = (platform, exp = Math.floor(Date.now() / 1000) + 300) =>
  `header.${btoa(JSON.stringify({ [claimKey]: platform ? ['SUPER_ADMIN', 'SuperAdmin'] : 'COLLEGE_ADMIN', ...(platform ? {} : { collegeId: 7 }), exp })).replace(/=+$/, '')}.signature`
const response = data => Response.json({ success: true, data })
const session = platform => ({
  accessToken: jwt(platform), refreshToken: platform ? 'platform-test-refresh' : 'college-test-refresh',
  roles: [platform ? 'SUPER_ADMIN' : 'COLLEGE_ADMIN'],
  collegeId: platform ? null : 7, userId: platform ? 1 : 2, profileCompleted: true,
})
const effectiveAccess = platform => ({
  isSuperAdmin: platform, isCollegeAdmin: !platform, collegeId: platform ? null : 7,
  primaryCollegeId: platform ? null : 7, permissions: {},
})

function Location() {
  const navigate = useNavigate()
  return <><output aria-label="Current path">{useLocation().pathname}</output>
    <button type="button" onClick={() => navigate('/admin/dashboard')}>Open college dashboard</button>
    <button type="button" onClick={() => navigate('/superadmin/dashboard')}>Open platform dashboard</button></>
}
function mount(path) {
  return render(<MemoryRouter initialEntries={[path]}><Location /><SessionWorkspace><App /></SessionWorkspace></MemoryRouter>)
}
function installApi() {
  const fetch = vi.fn(async (url, options) => {
    const path = String(url).split('?')[0]
    if (path.endsWith('/auth/login')) return response(session(JSON.parse(options.body).loginId === 'platform-test'))
    if (path.endsWith('/auth/refresh')) {
      const platform = JSON.parse(options.body).refreshToken.startsWith('platform')
      return response({ accessToken: jwt(platform), refreshToken: platform ? 'platform-rotated' : 'college-rotated' })
    }
    const token = options?.headers?.Authorization?.split(' ')[1]
    const roles = token ? JSON.parse(atob(token.split('.')[1]))[claimKey] : []
    const platform = Array.isArray(roles) && roles.includes('SUPER_ADMIN')
    if (path.endsWith('/me/access')) return response(effectiveAccess(platform))
    if (path === '/api/v1/colleges/7') return response({ collegeId: 7, collegeName: 'Test College', status: 'Active' })
    return response([])
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('login eye icon reflects the current password visibility', async () => {
  installApi()
  mount('/login')
  const toggle = await screen.findByRole('button', { name: 'Show password' })
  const password = screen.getByPlaceholderText('Enter your password')
  const slash = 'svg path[d="m3 3 18 18"]'
  expect(password.type).toBe('password')
  expect(toggle.querySelector(slash)).toBeTruthy()

  fireEvent.click(toggle)
  expect(password.type).toBe('text')
  expect(toggle.getAttribute('aria-label')).toBe('Hide password')
  expect(toggle.querySelector(slash)).toBeNull()
  expect(toggle.querySelector('svg circle')).toBeTruthy()

  fireEvent.click(toggle)
  expect(password.type).toBe('password')
  expect(toggle.querySelector(slash)).toBeTruthy()
})

test.each([false, true])('actual Login form reaches the authorized dashboard (platform = %s)', async platform => {
  const fetch = installApi()
  mount('/login')
  fireEvent.change(screen.getByPlaceholderText('Enter college email, mobile number or ID'), { target: { value: platform ? 'platform-test' : 'college-test' } })
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'Fixture-password1' } })
  if (platform) fireEvent.click(screen.getByRole('checkbox', { name: 'Remember me' }))
  fireEvent.submit(screen.getByPlaceholderText('Enter your password').form)
  await waitFor(() => expect(screen.getByLabelText('Current path').textContent).toBe(platform ? '/superadmin/dashboard' : '/admin/dashboard'), { timeout: 5000 })
  await screen.findByRole('heading', { name: platform ? 'Platform Dashboard' : /Welcome back/ }, { timeout: 5000 })
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/me/access'))).toBe(true)
  expect((platform ? localStorage : sessionStorage).getItem('btech-access-token')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: platform ? 'Open college dashboard' : 'Open platform dashboard' }))
  await screen.findByText('You cannot open this page', {}, { timeout: 5000 })
  fireEvent.click(screen.getByRole('link', { name: 'Return to dashboard' }))
  await screen.findByRole('heading', { name: platform ? 'Platform Dashboard' : /Welcome back/ }, { timeout: 5000 })
}, 20000)

test('login disables submit until mandatory fields are filled and blocks submission for an invalid mobile number', async () => {
  const fetch = installApi()
  mount('/login')
  const submit = screen.getByRole('button', { name: 'Login to Digital Campus' })
  const identifier = screen.getByPlaceholderText('Enter college email, mobile number or ID')
  const password = screen.getByPlaceholderText('Enter your password')
  expect(submit.disabled).toBe(true)
  fireEvent.blur(identifier)
  fireEvent.blur(password)
  expect(await screen.findByText(/registered mobile number, email ID or student ID/)).toBeTruthy()
  expect(screen.getByText('Password is required.')).toBeTruthy()
  fireEvent.change(identifier, { target: { value: 'ADM001' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(password, { target: { value: '   ' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(password, { target: { value: 'fixture' } })
  expect(submit.disabled).toBe(false)
  fireEvent.change(identifier, { target: { value: '' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(identifier, { target: { value: '123456789' } })
  expect(submit.disabled).toBe(true)
  fireEvent.submit(password.form)
  expect(screen.getByText('Please enter a valid 10-digit Indian mobile number.')).toBeTruthy()
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/auth/login'))).toBe(false)
})

test('incorrect credentials show one dismissible sign-in dialog with a retry action', async () => {
  installApi()
  const fetch = vi.fn(async url => String(url).endsWith('/auth/login')
    ? Response.json({ success: false, message: 'Private backend detail' }, { status: 401 })
    : response(effectiveAccess(false)))
  vi.stubGlobal('fetch', fetch)
  mount('/login')
  fireEvent.change(screen.getByPlaceholderText('Enter college email, mobile number or ID'), { target: { value: 'student@example.edu' } })
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'wrong-pass' } })
  fireEvent.click(screen.getByRole('button', { name: 'Login to Digital Campus' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Sign-in unsuccessful' })
  expect(within(dialog).getByText('Invalid login credentials. Please check your details and try again.')).toBeTruthy()
  expect(within(dialog).queryByText('Private backend detail')).toBeNull()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Try Again' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(screen.getByPlaceholderText('Enter your password')).toBe(document.activeElement)
})

test('20 account switches preserve the correct role, college scope and refresh storage', async () => {
  installApi()
  for (let index = 0; index <= 20; index++) {
    const platform = index % 2 === 1
    const rememberMe = Math.floor(index / 2) % 2 === 0
    const fixture = await login({ identifier: platform ? 'platform-test' : 'college-test', password: 'Fixture-password1', rememberMe })
    signIn(fixture.primaryRole, fixture.accessToken, fixture.refreshToken, rememberMe, fixture.user)
    expect(getUserRole()).toBe(platform ? 'super_admin' : 'admin')
    expect(await authAccessApi.get()).toMatchObject({ isSuperAdmin: platform })
    await refreshAccessToken()
    expect(getUserRole()).toBe(platform ? 'super_admin' : 'admin')
    const owner = rememberMe ? localStorage : sessionStorage
    const other = rememberMe ? sessionStorage : localStorage
    expect(owner.getItem('btech-refresh-token')).toBe(getRefreshToken())
    expect(other.getItem('btech-access-token')).toBeNull()
    expect(localStorage.getItem('pirnav-selected-college-id')).toBeNull()
    localStorage.setItem('pirnav-selected-college-id', '99')
  }
  signOut()
  expect(getAccessToken()).toBe('')
  expect(getUserRole()).toBeNull()
})

test.each([[false, false], [false, true], [true, false], [true, true]])('expired session renews before route guards on reload (platform = %s, Remember Me = %s)', async (platform, rememberMe) => {
  const fetch = installApi()
  signIn('admin', jwt(platform, 1), platform ? 'platform-test-refresh' : 'college-test-refresh', rememberMe)
  mount(platform ? '/superadmin/dashboard/' : '/admin/dashboard/')
  await screen.findByRole('heading', { name: platform ? 'Platform Dashboard' : /Welcome back/ }, { timeout: 5000 })
  expect(fetch.mock.calls[0][0]).toMatch(/\/auth\/refresh$/)
  expect(screen.queryByText('You cannot open this page')).toBeNull()
}, 10000)

test('a refresh completed after account switching cannot replace the new session', async () => {
  let resolveRefresh
  vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { resolveRefresh = resolve })))
  signIn('admin', jwt(false), 'college-test-refresh', true)
  const refresh = refreshAccessToken()
  signIn('super_admin', jwt(true), 'platform-test-refresh', false)
  resolveRefresh(response({ accessToken: jwt(false), refreshToken: 'old-account-rotated' }))
  await expect(refresh).rejects.toMatchObject({ name: 'AbortError' })
  expect(getUserRole()).toBe('super_admin')
  expect(getRefreshToken()).toBe('platform-test-refresh')
})
