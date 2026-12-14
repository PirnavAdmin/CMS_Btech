// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import StaffDutyRoster from './StaffDutyRoster.jsx'
import StaffLeave from './StaffLeave.jsx'

const mocks = vi.hoisted(() => ({
  getRequests: vi.fn(), getBalances: vi.fn(), createOwnRequest: vi.fn(), cancelOwnRequest: vi.fn(), workspace: vi.fn(),
}))
vi.mock('../../api/apiEndpoints.js', () => ({ facultyLeaveApi: mocks }))
vi.mock('./labAssistantApi.js', () => ({ labAssistantApi: { workspace: mocks.workspace } }))

afterEach(() => { cleanup(); vi.resetAllMocks() })

it('submits a leave request against a live entitlement and cancels it through the backend', async () => {
  const today = new Date().toISOString().slice(0, 10)
  let requests = []
  mocks.getRequests.mockImplementation(async () => requests)
  mocks.getBalances.mockResolvedValue([{ facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', leaveTypeName: 'Casual Leave', policyName: 'Staff', entitlement: 12 }])
  mocks.createOwnRequest.mockImplementation(async () => {
    requests = [{ id: 9, from: today, to: today, applied: today, status: 'Pending', days: 1, reason: 'Personal' }]
  })
  mocks.cancelOwnRequest.mockImplementation(async () => { requests = [{ ...requests[0], status: 'Cancelled' }] })
  render(<StaffLeave />)
  const apply = await screen.findByRole('button', { name: 'Apply Leave' })
  expect(apply.disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Select Casual Leave'))
  await waitFor(() => expect(apply.disabled).toBe(false))
  fireEvent.click(apply)
  fireEvent.change(screen.getByLabelText('From'), { target: { value: today } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: today } })
  const option = await screen.findByRole('option', { name: 'Casual Leave · Staff' })
  fireEvent.change(screen.getByLabelText('Leave type'), { target: { value: option.value } })
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Personal' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }))
  await waitFor(() => expect(mocks.createOwnRequest).toHaveBeenCalledWith(expect.objectContaining({
    facultyId: 50, policyId: 'P1', leaveTypeId: 'L1',
  })))
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel', exact: true }))
  fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel' }))
  await waitFor(() => expect(mocks.cancelOwnRequest).toHaveBeenCalledWith(9))
})

it('keeps a selected entitlement while the start-date balance refreshes and enables submit only when valid', async () => {
  const today = new Date().toISOString().slice(0, 10)
  const nextDay = new Date(`${today}T12:00:00`)
  nextDay.setDate(nextDay.getDate() + 1)
  const tomorrow = nextDay.toISOString().slice(0, 10)
  mocks.getRequests.mockResolvedValue([])
  mocks.getBalances.mockResolvedValue([{ facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', leaveTypeName: 'Casual Leave', policyName: 'Staff', entitlement: 12, used: 2, pending: 1 }])
  mocks.createOwnRequest.mockResolvedValue({ requestId: 11 })

  render(<StaffLeave />)
  const apply = await screen.findByRole('button', { name: 'Apply Leave' })
  expect(apply.disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Select Casual Leave'))
  fireEvent.click(apply)
  const leaveType = await screen.findByLabelText('Leave type')
  const option = await screen.findByRole('option', { name: /Casual Leave.*Staff/ })
  expect(leaveType.value).toBe(option.value)
  fireEvent.change(screen.getByLabelText('From'), { target: { value: tomorrow } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: tomorrow } })
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Medical appointment' } })

  const submit = screen.getByRole('button', { name: 'Submit request' })
  await waitFor(() => expect(mocks.getBalances).toHaveBeenCalledWith({ self: true, asOf: tomorrow }, expect.any(Object)))
  await waitFor(() => expect(submit.disabled).toBe(false))
  expect(leaveType.value).toBe(option.value)
  fireEvent.click(submit)
  await waitFor(() => expect(mocks.createOwnRequest).toHaveBeenCalledWith({
    facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', fromDate: tomorrow, toDate: tomorrow, reason: 'Medical appointment',
  }))
})

it('explains missing leave type, dates, and reason while keeping submission disabled', async () => {
  mocks.getRequests.mockResolvedValue([])
  mocks.getBalances.mockResolvedValue([{ facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', leaveTypeName: 'Casual Leave', policyName: 'Staff', entitlement: 12 }])

  render(<StaffLeave />)
  const apply = await screen.findByRole('button', { name: 'Apply Leave' })
  expect(apply.disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Select Casual Leave'))
  fireEvent.click(apply)
  const submit = await screen.findByRole('button', { name: 'Submit request' })
  const leaveType = await screen.findByLabelText('Leave type')
  fireEvent.change(leaveType, { target: { value: '' } })
  fireEvent.blur(leaveType)
  fireEvent.blur(screen.getByLabelText('From'))
  fireEvent.blur(screen.getByLabelText('To'))
  fireEvent.blur(screen.getByLabelText('Reason'))

  expect(submit.disabled).toBe(true)
  expect(screen.getByText('Choose a leave type and policy.')).toBeTruthy()
  expect(screen.getByText('Choose valid start and end dates. The start date cannot be in the past.')).toBeTruthy()
  expect(screen.getByText('Add a short reason for your request.')).toBeTruthy()
  expect(mocks.createOwnRequest).not.toHaveBeenCalled()
})

it('filters leave history by reason, year, and status', async () => {
  const year = new Date().getFullYear()
  mocks.getRequests.mockResolvedValue([
    { id: 41, from: `${year}-11-03`, to: `${year}-11-03`, applied: `${year}-11-01`, status: 'Pending', days: 1, reason: 'Medical appointment' },
    { id: 42, from: `${year - 1}-05-10`, to: `${year - 1}-05-10`, applied: `${year - 1}-05-01`, status: 'Approved', days: 1, reason: 'Family event' },
  ])
  mocks.getBalances.mockResolvedValue([{ facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', leaveTypeName: 'Casual Leave', policyName: 'Staff', entitlement: 12 }])

  render(<StaffLeave />)
  await screen.findByRole('row', { name: /Pending/ })
  fireEvent.change(screen.getByLabelText('Search reason'), { target: { value: 'Family' } })
  fireEvent.change(screen.getByLabelText('Year'), { target: { value: String(year - 1) } })
  await screen.findByRole('row', { name: /Approved/ })
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Pending' } })
  await screen.findByText('No leave requests found.')
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Approved' } })
  await screen.findByRole('row', { name: /Approved/ })
})

it('renders live balance columns and allows only one available leave type to be selected', async () => {
  mocks.getRequests.mockResolvedValue([])
  mocks.getBalances.mockResolvedValue([
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', leaveTypeName: 'Casual Leave', policyName: 'Staff', entitlement: 10, used: 2, pending: 1 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L2', leaveTypeName: 'Compensatory Off', policyName: 'Staff', entitlement: 4, used: 1, pending: 0 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L3', leaveTypeName: 'Earned Leave', policyName: 'Staff', entitlement: 14, used: 3, pending: 2 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L4', leaveTypeName: 'Leave Without Pay', policyName: 'Staff', entitlement: 5, used: 0, pending: 0 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L5', leaveTypeName: 'Maternity Leave', policyName: 'Staff', entitlement: 90, used: 0, pending: 0 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L6', leaveTypeName: 'On Duty', policyName: 'Staff', entitlement: 3, used: 1, pending: 1 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L7', leaveTypeName: 'Paternity Leave', policyName: 'Staff', entitlement: 15, used: 0, pending: 0 },
    { facultyId: 50, policyId: 'P1', leaveTypeId: 'L8', leaveTypeName: 'Sick Leave', policyName: 'Staff', entitlement: 7, used: 2, pending: 0 },
  ])
  render(<StaffLeave />)
  const apply = await screen.findByRole('button', { name: 'Apply Leave' })
  const casual = await screen.findByLabelText('Select Casual Leave')
  const leaveNames = ['Casual Leave', 'Compensatory Off', 'Earned Leave', 'Leave Without Pay', 'Maternity Leave', 'On Duty', 'Paternity Leave', 'Sick Leave']
  for (const name of leaveNames) expect(screen.getByRole('row', { name: new RegExp(name) })).toBeTruthy()
  const casualRow = screen.getByRole('row', { name: /Casual Leave/ })
  expect(casualRow.textContent).toContain('2')
  expect(casualRow.textContent).toContain('1')
  expect(casualRow.textContent).toContain('10')
  expect(casualRow.textContent).toContain('7')
  expect(screen.getByRole('columnheader', { name: 'Used' })).toBeTruthy()
  expect(screen.getByRole('columnheader', { name: 'Pending' })).toBeTruthy()
  expect(screen.getByRole('columnheader', { name: 'Total' })).toBeTruthy()
  expect(screen.getByRole('columnheader', { name: 'Available' })).toBeTruthy()
  expect(screen.getByLabelText('Select Sick Leave')).toBeTruthy()
  await waitFor(() => expect(apply.disabled).toBe(false))
  fireEvent.click(casual)
  expect(casual.checked).toBe(true)
  expect(apply.disabled).toBe(false)
  const sick = screen.getByLabelText('Select Sick Leave')
  fireEvent.click(sick)
  expect(sick.checked).toBe(true)
  expect(casual.checked).toBe(false)
  fireEvent.click(apply)
  expect((await screen.findByLabelText('Leave type')).value).toContain('L8')
})

it('submits a configured multi-week maternity date range without a frontend day-count cap', async () => {
  const today = new Date().toISOString().slice(0, 10)
  const endDate = new Date(`${today}T12:00:00`)
  endDate.setDate(endDate.getDate() + 30)
  const to = endDate.toISOString().slice(0, 10)
  mocks.getRequests.mockResolvedValue([])
  const maternity = { facultyId: 50, policyId: 'P-MAT', leaveTypeId: 'MAT', leaveTypeName: 'Maternity Leave', policyName: 'Institution policy', entitlement: 120, used: 0, pending: 0 }
  mocks.getBalances.mockResolvedValue([maternity])
  mocks.createOwnRequest.mockResolvedValue({ id: 81 })

  render(<StaffLeave />)
  const apply = await screen.findByRole('button', { name: 'Apply Leave' })
  fireEvent.click(await screen.findByLabelText('Select Maternity Leave'))
  fireEvent.click(apply)
  await screen.findByLabelText('Leave type')
  fireEvent.change(screen.getByLabelText('From'), { target: { value: today } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: to } })
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Maternity leave' } })

  expect(await screen.findByText(/Requested duration: \d+ working leave day\(s\)/)).toBeTruthy()
  const submit = screen.getByRole('button', { name: 'Submit request' })
  await waitFor(() => expect(submit.disabled).toBe(false))
  fireEvent.click(submit)
  await waitFor(() => expect(mocks.createOwnRequest).toHaveBeenCalledWith(expect.objectContaining({
    leaveTypeId: 'MAT', fromDate: today, toDate: to, policyId: 'P-MAT',
  })))
})

it('blocks a date range that overlaps an existing pending request', async () => {
  const today = new Date().toISOString().slice(0, 10)
  mocks.getRequests.mockResolvedValue([{ id: 5, from: today, to: today, applied: today, status: 'Pending', days: 1, reason: 'Existing' }])
  mocks.getBalances.mockResolvedValue([{ facultyId: 50, policyId: 'P1', leaveTypeId: 'L1', leaveTypeName: 'Casual Leave', policyName: 'Staff', entitlement: 12 }])
  render(<StaffLeave />)
  const apply = await screen.findByRole('button', { name: 'Apply Leave' })
  fireEvent.click(await screen.findByLabelText('Select Casual Leave'))
  fireEvent.click(apply)
  fireEvent.change(screen.getByLabelText('From'), { target: { value: today } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: today } })
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Medical' } })
  fireEvent.blur(screen.getByLabelText('From'))
  expect(await screen.findByText('These dates overlap an existing pending or approved leave request.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Submit request' }).disabled).toBe(true)
  expect(mocks.createOwnRequest).not.toHaveBeenCalled()
})

it('loads the published laboratory week for a Lab Incharge', async () => {
  mocks.workspace.mockResolvedValue({ timetable: [{
    id: 3, date: '2026-12-04', startTime: '09:00:00', endTime: '10:00:00', time: '09:00 - 10:00',
    subject: 'Scheduled Chemistry Practical', lab: 'Chemistry Lab', faculty: 'Dr. Rao', status: 'Scheduled',
  }] })
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  fireEvent.change(screen.getByLabelText('Select date'), { target: { value: '2026-12-04' } })
  await screen.findByText('Scheduled Chemistry Practical')
  expect(mocks.workspace).toHaveBeenCalledWith('2026-11-30', 7, expect.any(AbortSignal))
  expect(screen.queryByText('Lab setup and chemical check')).toBeNull()
})
