import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { demoRequestsApi, subscriptionsApi } from '../../api/apiEndpoints.js'
import { getColleges } from '../../auth/collegeApi.js'
import PlatformDashboard from './PlatformDashboard.jsx'

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../api/apiEndpoints.js', () => ({ demoRequestsApi: { list: vi.fn() }, subscriptionsApi: { list: vi.fn() } }))
vi.mock('../../auth/collegeApi.js', () => ({ getColleges: vi.fn() }))

function day(offset) {
  const value = new Date()
  value.setDate(value.getDate() + offset)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

function timestamp(daysAgo) {
  const value = new Date()
  value.setDate(value.getDate() - daysAgo)
  return value.toISOString()
}

const mount = (canView = () => true) => render(<MemoryRouter><PlatformDashboard canView={canView} /></MemoryRouter>)
beforeEach(() => {
  getColleges.mockReset()
  subscriptionsApi.list.mockReset().mockResolvedValue([
    { subscriptionId: 1, status: 'Active', organizationName: 'Due today', endDate: day(0) },
    { subscriptionId: 2, status: 'Trial', organizationName: 'Due at the boundary', endDate: day(30) },
    { subscriptionId: 3, status: 'Active', organizationName: 'Due later', endDate: day(31) },
    { subscriptionId: 4, status: 'Cancelled', organizationName: 'Cancelled plan', endDate: day(5) },
  ])
  demoRequestsApi.list.mockReset().mockResolvedValue([
    { requestId: 1, institutionName: 'College A', createdAt: timestamp(2), status: 'PENDING' },
    { requestId: 2, institutionName: 'College B', createdAt: timestamp(20), status: 'SCHEDULED' },
  ])
})

afterEach(cleanup)

test('shows renewal boundaries and the selected demand period without summary cards', async () => {
  mount()
  const demand = within(screen.getByRole('region', { name: 'Demo demand' }))
  const renewals = within(screen.getByRole('region', { name: 'Upcoming renewals' }))
  expect(screen.queryByRole('region', { name: 'Platform metrics' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Manage organizations' })).toBeTruthy()
  expect(getColleges).not.toHaveBeenCalled()
  expect(await renewals.findByText('Due today')).toBeTruthy()
  expect(renewals.getByText('Due at the boundary')).toBeTruthy()
  expect(renewals.queryByText('Due later')).toBeNull()
  expect(renewals.queryByText('Cancelled plan')).toBeNull()
  expect(await demand.findAllByRole('listitem')).toHaveLength(6)
  expect(demand.getAllByText(/: 1 request$/)).toHaveLength(2)
  fireEvent.change(demand.getByRole('combobox'), { target: { value: '7' } })
  expect(demand.getAllByRole('listitem')).toHaveLength(7)
  expect(demand.getAllByText(/: 1 request$/)).toHaveLength(1)
})

test('keeps successful data visible when a source fails and refreshes on retry', async () => {
  demoRequestsApi.list.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce([])
  mount()
  expect((await screen.findByRole('alert')).textContent).toContain('Could not load demo requests')
  expect(within(screen.getByRole('region', { name: 'Demo demand' })).getByText('Data unavailable.')).toBeTruthy()
  expect(await screen.findByText('Due today')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh dashboard' }))
  expect(await screen.findByText('No requests in this period')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(demoRequestsApi.list).toHaveBeenCalledTimes(2)
})

test('only requests data for permitted workspaces', async () => {
  mount(path => path === '/subscriptions')
  expect(await screen.findByText('Due today')).toBeTruthy()
  expect(subscriptionsApi.list).toHaveBeenCalledOnce()
  expect(getColleges).not.toHaveBeenCalled()
  expect(demoRequestsApi.list).not.toHaveBeenCalled()
  expect(screen.queryByRole('heading', { name: 'Demo demand' })).toBeNull()
})
