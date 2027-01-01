// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import StaffAttendance from './StaffAttendance.jsx'

const request = vi.hoisted(() => vi.fn())
vi.mock('../../api/apiEndpoints.js', async importOriginal => ({
  ...await importOriginal(),
  API_BASE_URL: '',
  authenticatedRequest: request,
}))

afterEach(() => { cleanup(); request.mockReset() })

it('loads the signed-in employee, saves punches on the server, and refreshes today’s status', async () => {
  let checkIn = null
  let checkOut = null
  request.mockImplementation(async (path, options) => {
    if (options.method === 'POST') checkIn = '2026-12-04T09:00:00'
    if (options.method === 'PUT') checkOut = '2026-12-04T17:00:00'
    return { data: {
      employee: { facultyId: 50, employeeId: 'EMP000050', joiningDate: '2025-01-01' },
      today: '2026-12-04T00:00:00',
      canPunchToday: true,
      records: checkIn ? [{ attendanceId: 2, facultyId: 50, attendanceDate: '2026-12-04', status: 'PRESENT', checkIn, checkOut }] : [],
    } }
  })
  render(<StaffAttendance />)
  await screen.findByText('College local time')
  await vi.waitFor(() => expect(screen.getByRole('button', { name: /^Check in$/ }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: /^Check in$/ }))
  const checkInNotice = await screen.findByText('✓ Checked in successfully! Your attendance has been recorded.')
  expect(checkInNotice.parentElement.previousElementSibling.classList.contains('sa-heading')).toBe(true)
  expect(checkInNotice.parentElement.getAttribute('role')).toBe('status')
  await screen.findByText(/Checked in.*9:00 AM/i)
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
  expect(screen.queryByText('✓ Checked in successfully! Your attendance has been recorded.')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Check out$/ }))
  expect(await screen.findByText('✓ Checked out successfully! Your attendance has been recorded.')).toBeTruthy()
  await screen.findByText(/Checked out.*5:00 PM/i)
  expect(screen.getByText('Worked 8h 00m')).toBeTruthy()
  expect(screen.getByText('Present days').parentElement.querySelector('strong').textContent).toBe('1')
  expect(request.mock.calls.filter(([path, options]) => path.startsWith('/api/v1/faculty-attendance/self?month=') && !options.method)).toHaveLength(3)
  expect(request).toHaveBeenCalledWith('/api/v1/faculty-attendance/self/check-in', expect.objectContaining({ method: 'POST' }))
  expect(request).toHaveBeenCalledWith('/api/v1/faculty-attendance/self/check-out', expect.objectContaining({ method: 'PUT' }))
})

it('shows meaningful check-in and check-out errors without showing success', async () => {
  let hasCheckedIn = false
  request.mockImplementation(async (path, options = {}) => {
    if (options.method === 'POST') {
      throw Object.assign(new Error('Request failed'), { backendMessage: 'Check-in is not allowed for this shift.' })
    }
    if (options.method === 'PUT') {
      throw Object.assign(new Error('Request failed'), { backendMessage: 'Check-out is not allowed yet.' })
    }
    return { data: {
      employee: { facultyId: 50, employeeId: 'EMP000050', joiningDate: '2025-01-01' },
      today: '2026-12-04T00:00:00',
      canPunchToday: true,
      records: hasCheckedIn ? [{
        attendanceId: 2,
        facultyId: 50,
        attendanceDate: '2026-12-04',
        status: 'PRESENT',
        checkIn: '2026-12-04T09:00:00',
      }] : [],
    } }
  })

  const { unmount } = render(<StaffAttendance />)
  await vi.waitFor(() => expect(screen.getByRole('button', { name: /^Check in$/ }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: /^Check in$/ }))
  expect(await screen.findByText('Check-in is not allowed for this shift.')).toBeTruthy()
  expect(screen.queryByText(/Checked in successfully/)).toBeNull()

  unmount()
  hasCheckedIn = true
  render(<StaffAttendance />)
  await vi.waitFor(() => expect(screen.getByRole('button', { name: /^Check out$/ }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: /^Check out$/ }))
  expect(await screen.findByText('Check-out is not allowed yet.')).toBeTruthy()
  expect(screen.queryByText(/Checked out successfully/)).toBeNull()
})

it('disables check-in during the request and ignores duplicate submissions', async () => {
  let resolvePunch
  let checkIn = null
  request.mockImplementation((path, options = {}) => {
    if (options.method === 'POST') {
      checkIn = '2026-12-04T09:00:00'
      return new Promise(resolve => { resolvePunch = resolve })
    }
    return Promise.resolve({ data: {
      employee: { facultyId: 50, employeeId: 'EMP000050', joiningDate: '2025-01-01' },
      today: '2026-12-04T00:00:00',
      canPunchToday: true,
      records: checkIn ? [{
        attendanceId: 2,
        facultyId: 50,
        attendanceDate: '2026-12-04',
        status: 'PRESENT',
        checkIn,
      }] : [],
    } })
  })

  render(<StaffAttendance />)
  await vi.waitFor(() => expect(screen.getByRole('button', { name: /^Check in$/ }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: /^Check in$/ }))

  const pendingButton = screen.getByRole('button', { name: /Checking in/ })
  expect(pendingButton.disabled).toBe(true)
  fireEvent.click(pendingButton)
  expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)

  resolvePunch({ data: { success: true } })
  expect(await screen.findByText('✓ Checked in successfully! Your attendance has been recorded.')).toBeTruthy()
})
