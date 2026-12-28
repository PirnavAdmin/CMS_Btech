import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import AccountantAttendanceHub from './AccountantAttendanceHub.jsx'
import { accountantApi } from './accountantApi.js'
import { facultyPayrollApi, profileApi } from '../../api/apiEndpoints.js'
import { printSingleRecord } from '../../utils/exportUtils.js'

vi.mock('./StaffAttendance.jsx', () => ({ default: () => null }))
vi.mock('./StaffLeave.jsx', () => ({ default: () => null }))
vi.mock('./accountantApi.js', () => ({ accountantApi: {
  attendanceSelf: vi.fn(), leaveRequests: vi.fn(), leaveBalances: vi.fn(), leaveTypes: vi.fn(),
  createLeaveRequest: vi.fn(), attendanceCheckIn: vi.fn(), attendanceCheckOut: vi.fn(), cancelLeaveRequest: vi.fn(),
} }))
vi.mock('../../api/apiEndpoints.js', () => ({
  profileApi: { getProfile: vi.fn() }, facultyPayrollApi: { getPayslips: vi.fn() },
}))
vi.mock('../../utils/exportUtils.js', () => ({ printSingleRecord: vi.fn() }))

const renderHub = () => render(<AccountantAttendanceHub />)

beforeEach(() => {
  vi.resetAllMocks()
  accountantApi.attendanceSelf.mockResolvedValue({ employee: { fullName: 'Manisha', facultyId: 44 }, records: [] })
  accountantApi.leaveRequests.mockResolvedValue([])
  accountantApi.leaveBalances.mockResolvedValue([])
  accountantApi.leaveTypes.mockResolvedValue([])
  profileApi.getProfile.mockResolvedValue({ id: 88, facultyId: 44, identifier: 'EMP-44', fullName: 'Manisha', designation: 'Accountant', department: 'Finance', collegeName: 'Pirnav Engineering College' })
  facultyPayrollApi.getPayslips.mockImplementation(async ({ month }) => [{
    facultyId: 44, employeeId: 'EMP-44', fullName: 'Manisha', designation: 'Accountant', department: 'Finance',
    collegeName: 'Pirnav Engineering College', payrollMonth: month, status: 'Paid', payDate: `${month}-01`,
    basicSalary: 35000, hra: 14000, da: 5000, otherAllowances: 6000, grossSalary: 60000,
    pfDeduction: 4200, professionalTax: 200, otherDeductions: 0, deductions: 4400, netSalary: 55600,
  }])
})
afterEach(cleanup)

test('attendance and leave tabs remain available alongside the new payslip tab', async () => {
  renderHub()
  expect(screen.getByRole('tab', { name: 'Attendance' })).toBeTruthy()
  expect(screen.getByRole('tab', { name: 'Leave' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Attendance' }))
  expect(await screen.findByText('Attendance history')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Leave' }))
  expect(await screen.findByText('Leave balances')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Payslip' }))
  expect(await screen.findByRole('heading', { name: 'My Payslip' })).toBeTruthy()
})

test('month and financial year selection update the loaded payslip period', async () => {
  renderHub()
  fireEvent.click(screen.getByRole('tab', { name: 'Payslip' }))
  const monthInput = screen.getByLabelText('Salary month')
  fireEvent.change(monthInput, { target: { value: '2026-11' } })
  await waitFor(() => expect(facultyPayrollApi.getPayslips).toHaveBeenLastCalledWith({ month: '2026-11' }))
  const financialYear = screen.getByLabelText('Financial year')
  fireEvent.change(financialYear, { target: { value: financialYear.options[1].value } })
  await waitFor(() => expect(monthInput.value.slice(0, 4)).toBe(financialYear.value.split('-')[0]))
})

test('view shows employee and salary details; download and print use the PDF print flow', async () => {
  renderHub()
  fireEvent.click(screen.getByRole('tab', { name: 'Payslip' }))
  const viewButton = await screen.findByRole('button', { name: 'View Payslip' })
  await waitFor(() => expect(viewButton.disabled).toBe(false))
  fireEvent.click(viewButton)
  expect((await screen.findAllByText('Pirnav Engineering College')).length).toBeGreaterThan(0)
  expect(screen.getByText('Provident Fund (PF)')).toBeTruthy()
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    expect(download).toHaveBeenCalledOnce()
  } finally {
    download.mockRestore()
    vi.unstubAllGlobals()
  }
  fireEvent.click(screen.getByRole('button', { name: 'Print Payslip' }))
  expect(printSingleRecord).toHaveBeenCalledTimes(1)
})

test('uses the college day for the punch card and limits history to the selected month', async () => {
  accountantApi.attendanceSelf.mockResolvedValue({
    today: '2026-01-01T00:00:00', canPunchToday: true, employee: { facultyId: 44 },
    records: [
      { attendanceDate: '2026-01-01', status: 'PRESENT', checkIn: '2026-01-01T09:15:00' },
      { attendanceDate: '2025-12-31', status: 'LATE' },
    ],
  })
  render(<AccountantAttendanceHub rights={{ checkIn: true, checkOut: true }} />)
  expect(await screen.findByText('Today \u2014 Present')).toBeTruthy()
  expect(screen.getByLabelText('Attendance month').value).toBe('2026-01')
  expect(screen.getByRole('button', { name: 'Check in' }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Check out' }).disabled).toBe(false)
  fireEvent.change(screen.getByLabelText('Attendance month'), { target: { value: '2025-12' } })
  expect(await screen.findByText('LATE')).toBeTruthy()
  expect(screen.queryByText('PRESENT')).toBeNull()
  expect(screen.getByText('Today \u2014 Present')).toBeTruthy()
})

test('distinguishes no attendance from a failed employee lookup', async () => {
  renderHub()
  expect(await screen.findByText('Today \u2014 No attendance record')).toBeTruthy()
  cleanup()
  accountantApi.attendanceSelf.mockRejectedValue(new Error('Employee mapping missing'))
  accountantApi.leaveBalances.mockResolvedValue([{ policyId: 'P1', leaveTypeId: 'AL' }])
  renderHub()
  expect(await screen.findByText('Today \u2014 Attendance unavailable')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Leave' }))
  expect(screen.getByRole('button', { name: 'Apply for leave' }).disabled).toBe(true)
})

test('uses the authenticated attendance link when normalized profile faculty ID is empty', async () => {
  profileApi.getProfile.mockResolvedValue({ id: 88, facultyId: '', identifier: 'E88' })
  renderHub()
  await screen.findByText(/Today .* No attendance record/)
  fireEvent.click(screen.getByRole('tab', { name: 'Payslip' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'View Payslip' }).disabled).toBe(false))
  facultyPayrollApi.getPayslips.mockResolvedValue([])
  fireEvent.click(screen.getByRole('button', { name: 'Previous Month' }))
  await screen.findByText(/No payslip is available/)
  expect(screen.getByRole('button', { name: 'Download PDF' }).disabled).toBe(true)
})
