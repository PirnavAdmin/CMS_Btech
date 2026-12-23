// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import StaffDutyRoster from './StaffDutyRoster.jsx'
import StaffLeave from './StaffLeave.jsx'

const mocks = vi.hoisted(() => ({
  getRequests: vi.fn(), getBalances: vi.fn(), createOwnRequest: vi.fn(), cancelOwnRequest: vi.fn(), workspace: vi.fn(),
}))
vi.mock('../../api/apiEndpoints.js', () => ({ facultyLeaveApi: mocks }))
vi.mock('./labAssistantApi.js', () => ({ labAssistantApi: { workspace: mocks.workspace } }))

const collegeToday = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const displayedDate = value => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${value}T00:00:00Z`))
const addDate = (value, amount) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}
const monday = value => addDate(value, -((new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7))
const scheduleFixture = () => {
  const today = collegeToday()
  return {
    laboratories: [{ id: 12, name: 'Chemistry Lab' }, { id: 13, name: 'Physics Lab' }],
    timetable: [
      { id: 21, date: today, startTime: '23:59:00', endTime: '23:59:59', subject: 'Chemistry Practical', batch: 'CHEM-A', classroomId: 12, lab: 'Chemistry Lab', faculty: 'Dr. Rao', status: 'Scheduled' },
      { id: 22, date: today, startTime: '10:00:00', endTime: '11:00:00', subject: 'Physics Practical', batch: 'PHY-B', classroomId: 13, lab: 'Physics Lab', faculty: 'Dr. Sen', status: 'Completed' },
      { id: 23, date: addDate(today, 1), startTime: '09:00:00', endTime: '10:00:00', subject: 'Future Chemistry Practical', batch: 'CHEM-B', classroomId: 12, lab: 'Chemistry Lab', faculty: 'Dr. Rao', status: 'Scheduled' },
    ],
  }
}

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
  mocks.workspace.mockResolvedValue({ laboratories: [{ id: 12, name: 'Chemistry Lab' }], timetable: [{
    id: 3, date: '2026-12-04', startTime: '09:00:00', endTime: '10:00:00', time: '09:00 - 10:00',
    subject: 'Scheduled Chemistry Practical', classroomId: 12, lab: 'Chemistry Lab', faculty: 'Dr. Rao', status: 'Scheduled',
  }] })
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  fireEvent.change(screen.getByLabelText('Select date'), { target: { value: '2026-12-04' } })
  await screen.findByText('Scheduled Chemistry Practical')
  expect(mocks.workspace).toHaveBeenCalledWith('2026-11-30', 7, expect.any(AbortSignal))
  expect(screen.queryByText('Lab setup and chemical check')).toBeNull()
})

it('shows live weekly counts and filters assignments without making extra requests', async () => {
  mocks.workspace.mockResolvedValue(scheduleFixture())

  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  await screen.findByText('Chemistry Practical')
  const summary = screen.getByLabelText('Duty roster summary')
  expect(within(summary).getByText('Total Duties').parentElement.querySelector('strong').textContent).toBe('3')
  const expectedUpcoming = 1 + (new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date()) < '23:59' ? 1 : 0)
  expect(within(summary).getByText('Upcoming Duties').parentElement.querySelector('strong').textContent).toBe(String(expectedUpcoming))
  expect(within(summary).getByText("Today's Duties").parentElement.querySelector('strong').textContent).toBe('2')
  expect(within(summary).getByText('Completed Duties').parentElement.querySelector('strong').textContent).toBe('1')

  fireEvent.change(screen.getByRole('searchbox', { name: 'Search assignments' }), { target: { value: 'chemistry' } })
  expect(screen.getByText('Chemistry Practical')).toBeTruthy()
  expect(screen.queryByText('Physics Practical')).toBeNull()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search assignments' }), { target: { value: '  DR. SEN  ' } })
  expect(screen.getByText('Physics Practical')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search assignments' }), { target: { value: 'phy-b' } })
  expect(screen.getByText('Physics Practical')).toBeTruthy()
  expect(mocks.workspace).toHaveBeenCalledTimes(1)

  const status = screen.getByRole('combobox', { name: 'Filter by status' })
  expect(within(status).getByRole('option', { name: 'Completed' }).value).toBe('Completed')
  const laboratory = screen.getByRole('combobox', { name: 'Filter by laboratory' })
  expect(within(laboratory).getByRole('option', { name: 'Chemistry Lab' }).value).toBe('12')
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search assignments' }), { target: { value: '' } })
  fireEvent.change(status, { target: { value: 'Completed' } })
  expect(screen.getByText('Physics Practical')).toBeTruthy()
  expect(screen.queryByText('Chemistry Practical')).toBeNull()
  fireEvent.change(status, { target: { value: 'Scheduled' } })
  expect(screen.getByText('Chemistry Practical')).toBeTruthy()
  expect(screen.queryByText('Physics Practical')).toBeNull()
  fireEvent.change(laboratory, { target: { value: '12' } })
  expect(screen.getByText('Chemistry Practical')).toBeTruthy()
  expect(screen.queryByText('Physics Practical')).toBeNull()
  fireEvent.change(laboratory, { target: { value: '13' } })
  expect(screen.queryByText('Chemistry Practical')).toBeNull()
  expect(screen.queryByText('Future Chemistry Practical')).toBeNull()

  fireEvent.change(status, { target: { value: 'Completed' } })
  fireEvent.change(laboratory, { target: { value: '13' } })
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search assignments' }), { target: { value: 'DR. SEN' } })
  expect(screen.getByText('Physics Practical')).toBeTruthy()
  expect(screen.queryByText('Chemistry Practical')).toBeNull()

  const tomorrow = addDate(collegeToday(), 1)
  fireEvent.change(screen.getByLabelText('Select date'), { target: { value: tomorrow } })
  expect(screen.getByRole('heading', { level: 3 }).textContent).toContain('17')
  fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
  expect(screen.getByLabelText('Select date').value).toBe(collegeToday())
  expect(status.value).toBe('')
  expect(screen.getByRole('combobox', { name: 'Filter by laboratory' }).value).toBe('')
  expect(screen.getByRole('searchbox', { name: 'Search assignments' }).value).toBe('')

  const chemistryRow = screen.getByRole('row', { name: /Chemistry Practical/ })
  fireEvent.click(within(chemistryRow).getByRole('button', { name: 'View details' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(within(screen.getByRole('dialog')).getByText('Dr. Rao')).toBeTruthy()
})

it('fetches the correct week for a selected date and keeps date labels in the college timezone', async () => {
  const initial = scheduleFixture()
  const selectedDate = addDate(monday(collegeToday()), 10)
  const selectedWeek = monday(selectedDate)
  mocks.workspace.mockImplementation(async week => ({
    laboratories: initial.laboratories,
    timetable: week === selectedWeek ? [{
      id: 51, date: selectedDate, startTime: '08:30:00', endTime: '09:30:00',
      subject: 'Selected-date Practical', batch: 'ECE-A', classroomId: 12, lab: 'Chemistry Lab',
      faculty: 'Dr. Das', status: 'Scheduled',
    }] : week === monday(collegeToday()) ? initial.timetable : [],
  }))

  render(<StaffDutyRoster employee={{ designation: 'Lab Technician' }} />)
  await screen.findByText('Chemistry Practical')
  fireEvent.change(screen.getByLabelText('Select date'), { target: { value: selectedDate } })
  expect(await screen.findByText('Selected-date Practical')).toBeTruthy()
  expect(screen.getByLabelText('Select date').value).toBe(selectedDate)
  expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(displayedDate(selectedDate))
  await waitFor(() => expect(mocks.workspace).toHaveBeenLastCalledWith(selectedWeek, 7, expect.any(AbortSignal)))
})

it('switches day/week views and navigates the selected period by day or week', async () => {
  mocks.workspace.mockResolvedValue(scheduleFixture())
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  await screen.findByText('Chemistry Practical')
  const dateInput = screen.getByLabelText('Select date')
  const today = collegeToday()

  fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
  expect(dateInput.value).toBe(addDate(today, 1))
  expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(displayedDate(addDate(today, 1)))
  fireEvent.click(screen.getByRole('button', { name: 'Previous day' }))
  expect(dateInput.value).toBe(today)

  fireEvent.click(screen.getByRole('tab', { name: 'Week view' }))
  expect(screen.getByRole('tab', { name: 'Week view' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText('Future Chemistry Practical')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
  expect(dateInput.value).toBe(addDate(today, -7))
  fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
  expect(dateInput.value).toBe(today)
  fireEvent.click(screen.getByRole('tab', { name: 'Day view' }))
  expect(screen.getByRole('tab', { name: 'Day view' }).getAttribute('aria-selected')).toBe('true')

  fireEvent.change(dateInput, { target: { value: '2000-01-03' } })
  expect(dateInput.value).toBe('2000-01-03')
  expect(screen.getByRole('button', { name: 'Previous day' }).disabled).toBe(true)
  fireEvent.change(dateInput, { target: { value: '9998-12-31' } })
  expect(dateInput.value).toBe('9998-12-31')
  expect(screen.getByRole('button', { name: 'Next day' }).disabled).toBe(true)
})

it('keeps API errors distinct from an empty roster and retries through the existing service', async () => {
  mocks.workspace.mockRejectedValueOnce(new Error('Roster service unavailable')).mockResolvedValueOnce({
    laboratories: [{ id: 12, name: 'Chemistry Lab' }], timetable: [],
  })
  render(<StaffDutyRoster employee={{ designation: 'Lab Assistant' }} />)
  expect(await screen.findByText('Schedule unavailable')).toBeTruthy()
  expect(screen.getByText('Roster service unavailable')).toBeTruthy()
  expect(screen.getByRole('columnheader', { name: 'Duty / assignment' })).toBeTruthy()
  expect(within(screen.getByLabelText('Duty roster summary')).getAllByText('—', { selector: 'strong' })).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('No duties currently available')).toBeTruthy()
  expect(mocks.workspace).toHaveBeenCalledTimes(2)
})

it('distinguishes an API-confirmed missing laboratory assignment from a roster error', async () => {
  mocks.workspace.mockResolvedValue({ laboratories: [], timetable: [] })
  render(<StaffDutyRoster employee={{ designation: 'Lab Assistant' }} />)
  expect(await screen.findByText('No laboratory assignment linked')).toBeTruthy()
  expect(screen.queryByText('Schedule unavailable')).toBeNull()
})

it('shows a loading skeleton without presenting zero counts as roster data', () => {
  mocks.workspace.mockImplementation(() => new Promise(() => {}))
  render(<StaffDutyRoster employee={{ designation: 'Lab Assistant' }} />)
  expect(screen.getByRole('status', { name: 'Loading assigned laboratory sessions' })).toBeTruthy()
  expect(within(screen.getByLabelText('Duty roster summary')).getAllByText('—', { selector: 'strong' })).toHaveLength(4)
})

it('paginates longer daily schedules using the existing five-row pattern', async () => {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  mocks.workspace.mockResolvedValue({ laboratories: [{ id: 12, name: 'Chemistry Lab' }], timetable: Array.from({ length: 6 }, (_, index) => ({
    id: index + 31, date: today, startTime: `${String(8 + index).padStart(2, '0')}:00:00`, endTime: `${String(9 + index).padStart(2, '0')}:00:00`,
    subject: `Practical ${index + 1}`, classroomId: 12, lab: 'Chemistry Lab', status: 'Scheduled',
  })) })

  render(<StaffDutyRoster employee={{ designation: 'Lab Assistant' }} />)
  await screen.findByText('Practical 1')
  expect(screen.queryByText('Practical 6')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByText('Practical 6')).toBeTruthy()
  expect(screen.getByText('Page 2 of 2')).toBeTruthy()
})

it('renders the roster shell without exposing data to other staff profiles', () => {
  render(<StaffDutyRoster employee={{ designation: 'Examination Head' }} />)
  expect(screen.getByText('Laboratory roster access unavailable')).toBeTruthy()
  expect(screen.getByLabelText('Duty roster summary')).toBeTruthy()
  expect(screen.getByText('Total Duties')).toBeTruthy()
  expect(screen.getByText('Upcoming Duties')).toBeTruthy()
  expect(screen.getByText("Today's Duties")).toBeTruthy()
  expect(screen.getByText('Completed Duties')).toBeTruthy()
  expect(screen.getByRole('columnheader', { name: 'Duty / assignment' })).toBeTruthy()
  expect(screen.getByRole('searchbox', { name: 'Search assignments' }).disabled).toBe(true)
  expect(screen.getByLabelText('Select date').disabled).toBe(false)
  fireEvent.change(screen.getByLabelText('Select date'), { target: { value: addDate(collegeToday(), 1) } })
  expect(screen.getByLabelText('Select date').value).toBe(addDate(collegeToday(), 1))
  fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
  expect(screen.getByLabelText('Select date').value).toBe(addDate(collegeToday(), 2))
  fireEvent.click(screen.getByRole('tab', { name: 'Week view' }))
  expect(screen.getByRole('tab', { name: 'Week view' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
  expect(screen.getByLabelText('Select date').value).toBe(addDate(collegeToday(), -5))
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getByLabelText('Select date').value).toBe(collegeToday())
  expect(mocks.workspace).not.toHaveBeenCalled()
})
