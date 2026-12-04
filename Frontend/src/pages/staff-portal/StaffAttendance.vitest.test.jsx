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
  await screen.findByText(/Checked in.*9:00 AM/i)
  fireEvent.click(screen.getByRole('button', { name: /^Check out$/ }))
  await screen.findByText(/Checked out.*5:00 PM/i)
  expect(request).toHaveBeenCalledWith('/api/v1/faculty-attendance/self/check-in', expect.objectContaining({ method: 'POST' }))
  expect(request).toHaveBeenCalledWith('/api/v1/faculty-attendance/self/check-out', expect.objectContaining({ method: 'PUT' }))
})
