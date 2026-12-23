import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { announcementsApi, demoRequestsApi, subscriptionsApi } from '../api/apiEndpoints.js'
import HeaderNotifications from './HeaderNotifications.jsx'

const academic = vi.hoisted(() => ({ selectedCollegeId: null }))
vi.mock('../context/AcademicContext.jsx', () => ({ useAcademic: () => academic }))
vi.mock('../auth/auth.js', async original => ({
  ...await original(),
  decodeAccessClaims: () => ({ sub: 'signed-in-user' }),
  getAccessToken: () => 'session-token',
  getAuthStorage: () => sessionStorage,
}))
vi.mock('../api/apiEndpoints.js', () => ({
  announcementsApi: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
  demoRequestsApi: { list: vi.fn() },
  subscriptionsApi: { list: vi.fn() },
}))

const pendingDemo = requestId => ({ requestId, institutionName: `College ${requestId}`, status: 'PENDING' })
const daysFromToday = days => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function Location() {
  return <output aria-label="Current location">{useLocation().pathname}</output>
}

function mount(props) {
  return render(<MemoryRouter><HeaderNotifications {...props} /><Location /></MemoryRouter>)
}

const platform = { platformMode: true, platformUserId: 12, showDemoAlerts: true, renewalPath: '/accounts-billing' }
const openBell = () => fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }))

beforeEach(() => {
  localStorage.clear()
  academic.selectedCollegeId = null
  announcementsApi.list.mockReset().mockResolvedValue([])
  announcementsApi.markRead.mockReset().mockResolvedValue({})
  announcementsApi.markAllRead.mockReset().mockResolvedValue({})
  demoRequestsApi.list.mockReset().mockResolvedValue([])
  subscriptionsApi.list.mockReset().mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('platform alerts work without a campus, update on the poll, and link to their workspaces', async () => {
  const intervals = vi.spyOn(window, 'setInterval')
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  demoRequestsApi.list.mockResolvedValue([pendingDemo(1), { ...pendingDemo(2), status: 'ACCEPTED' }])
  subscriptionsApi.list.mockResolvedValue([
    { subscriptionId: 4, organizationName: 'Renewing College', status: 'Active', endDate: daysFromToday(30) },
    { subscriptionId: 5, organizationName: 'Later College', status: 'Active', endDate: daysFromToday(31) },
  ])
  mount(platform)
  await screen.findByRole('button', { name: 'Notifications (2 unread)' })
  expect(demoRequestsApi.list).toHaveBeenCalledWith({ status: 'PENDING' })
  expect(subscriptionsApi.list).toHaveBeenCalledWith({ includeUsage: false })
  expect(announcementsApi.list).not.toHaveBeenCalled()

  await act(async () => { openBell() })
  const panel = screen.getByRole('dialog', { name: 'Notifications' })
  expect(within(panel).queryByText('Pending demo request · College 2')).toBeNull()
  expect(within(panel).queryByText('Upcoming renewal · Later College')).toBeNull()
  fireEvent.click(within(panel).getByRole('button', { name: /Upcoming renewal · Renewing College/ }))
  expect(screen.getByLabelText('Current location').textContent).toBe('/accounts-billing')
  expect(screen.getByRole('button', { name: 'Notifications (1 unread)' })).toBeTruthy()

  demoRequestsApi.list.mockResolvedValue([pendingDemo(1), pendingDemo(3)])
  const [poll] = intervals.mock.calls.find(([, waitMs]) => waitMs === 60_000)
  await act(async () => { poll() })
  expect(await screen.findByRole('button', { name: 'Notifications (2 unread)' })).toBeTruthy()
  openBell()
  fireEvent.click(screen.getByRole('tab', { name: 'History 1/10' }))
  expect(screen.getByText('Upcoming renewal · Renewing College')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Unread 2' }))
  fireEvent.click(screen.getByRole('button', { name: /Pending demo request · College 3/ }))
  expect(screen.getByLabelText('Current location').textContent).toBe('/demo-requests')
  expect(announcementsApi.markRead).not.toHaveBeenCalled()
})

test('read platform alerts stay read after history reaches its limit, per account', async () => {
  demoRequestsApi.list.mockResolvedValue(Array.from({ length: 12 }, (_, index) => pendingDemo(index + 1)))
  const first = mount(platform)
  await screen.findByRole('button', { name: 'Notifications (12 unread)' })
  openBell()
  fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
  expect(screen.getByRole('tab', { name: 'History 10/10' })).toBeTruthy()
  expect(announcementsApi.markAllRead).not.toHaveBeenCalled()
  first.unmount()

  const second = mount(platform)
  openBell()
  expect(await screen.findByText(/no unread notifications/)).toBeTruthy()
  expect(screen.getByRole('tab', { name: 'History 10/10' })).toBeTruthy()
  second.unmount()

  mount({ ...platform, platformUserId: 13 })
  expect(await screen.findByRole('button', { name: 'Notifications (12 unread)' })).toBeTruthy()
})

test('platform alerts from an available source stay visible when another source fails', async () => {
  demoRequestsApi.list.mockResolvedValue([pendingDemo(1)])
  subscriptionsApi.list.mockRejectedValue(new Error('Unavailable'))
  mount(platform)
  await screen.findByRole('button', { name: 'Notifications (1 unread)' })
  openBell()
  expect((await screen.findByRole('alert')).textContent).toContain('Could not load subscription renewals.')
  expect(screen.getByText('Pending demo request · College 1')).toBeTruthy()
})

test('platform notifications footer navigates to demo requests instead of 403 announcements', async () => {
  mount(platform)
  openBell()
  fireEvent.click(screen.getByRole('button', { name: 'View all notifications' }))
  expect(screen.getByLabelText('Current location').textContent).toBe('/demo-requests')
})

test('college notifications still use the campus announcements feed', async () => {
  academic.selectedCollegeId = '7'
  announcementsApi.list.mockResolvedValue([{ announcementId: 8, title: 'College announcement', isRead: false }])
  mount()
  await screen.findByRole('button', { name: 'Notifications (1 unread)' })
  openBell()
  fireEvent.click(screen.getByRole('button', { name: /College announcement/ }))
  expect(announcementsApi.list).toHaveBeenCalledWith({ collegeId: '7', pageSize: 25 })
  expect(announcementsApi.markRead).toHaveBeenCalledWith(8, { collegeId: '7' })
  expect(demoRequestsApi.list).not.toHaveBeenCalled()
  expect(subscriptionsApi.list).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Current location').textContent).toBe('/meetings-events')
})
