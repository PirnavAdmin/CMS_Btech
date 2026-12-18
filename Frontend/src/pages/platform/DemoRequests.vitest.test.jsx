import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { demoRequestsApi } from '../../api/apiEndpoints.js'
import DemoRequests from './DemoRequests.jsx'

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ access: { isSuperAdmin: true }, canView: () => true, loading: false }),
}))
vi.mock('../../api/apiEndpoints.js', () => ({
  demoRequestsApi: { list: vi.fn(), updateStatus: vi.fn() },
}))

afterEach(cleanup)

test('shows one email per college and can find older requests by email or status', async () => {
  demoRequestsApi.list.mockResolvedValue([
    ...Array.from({ length: 4 }, (_, index) => ({ requestId: index + 1, institutionName: `College ${index + 1}`, status: 'ACCEPTED' })),
    { requestId: 7, institutionName: 'City College', fullName: 'Latest Contact', email: 'latest@example.com', status: 'PENDING' },
    { requestId: 6, institutionName: 'Other College', status: 'COMPLETED', demoDate: '2026-12-16' },
    { requestId: 5, institutionName: ' city  college ', fullName: 'Earlier Contact', email: 'earlier@example.com', status: 'SCHEDULED' },
  ])
  demoRequestsApi.updateStatus.mockResolvedValue({})

  render(<DemoRequests />)

  await screen.findByText('City College', { exact: true })
  const summary = screen.getByLabelText('Summary')
  expect(summary.textContent).toBe('6Total requests1Pending4Accepted1Completed')
  expect(screen.getByText('latest@example.com')).toBeTruthy()
  expect(screen.queryByText('earlier@example.com')).toBeNull()
  expect(screen.queryByText('Other College')).toBeNull()
  const latestRow = screen.getByRole('row', { name: /Latest Contact/ })
  fireEvent.click(within(latestRow).getByRole('button', { name: 'Accept' }))
  await waitFor(() => expect(demoRequestsApi.updateStatus).toHaveBeenCalledExactlyOnceWith(7, { status: 'ACCEPTED' }))

  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(summary.textContent).toBe('6Total requests1Pending4Accepted1Completed')
  expect(screen.getByText('Other College')).toBeTruthy()
  expect(screen.queryByText('City College', { exact: true })).toBeNull()

  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'SCHEDULED' } })
  expect(screen.getByText('earlier@example.com')).toBeTruthy()
  expect(summary.textContent).toBe('1Total requests0Pending0Accepted0Completed')
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'COMPLETED' } })
  expect(screen.getByText('Other College')).toBeTruthy()
  expect(summary.textContent).toBe('1Total requests0Pending0Accepted1Completed')
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'All statuses' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Search requests' }), { target: { value: 'earlier@example.com' } })
  expect(screen.getByText('city college', { exact: true })).toBeTruthy()
  expect(screen.getByText('earlier@example.com')).toBeTruthy()
  expect(screen.queryByText('latest@example.com')).toBeNull()
  expect(screen.getByText('Showing 1-1 of 1')).toBeTruthy()
  expect(summary.textContent).toBe('1Total requests0Pending0Accepted0Completed')
})
