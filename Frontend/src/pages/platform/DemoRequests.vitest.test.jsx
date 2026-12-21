import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { demoRequestsApi } from '../../api/apiEndpoints.js'
import DemoRequests from './DemoRequests.jsx'

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ access: { isSuperAdmin: true }, canView: () => true, loading: false }),
}))
vi.mock('../../api/apiEndpoints.js', () => ({
  demoRequestsApi: { list: vi.fn(), schedule: vi.fn(), updateStatus: vi.fn() },
}))

afterEach(cleanup)

function chooseStatus(name) {
  fireEvent.click(screen.getByRole('button', { name: 'Status' }))
  fireEvent.click(screen.getByRole('option', { name }))
}

test('status closes on page or container scroll and stays open on option scroll', async () => {
  demoRequestsApi.list.mockResolvedValue([{ requestId: 1, institutionName: 'City College', status: 'PENDING' }])
  const { container } = render(<DemoRequests />)
  await screen.findByText('City College')
  const trigger = screen.getByRole('button', { name: 'Status' })
  fireEvent.click(trigger)
  fireEvent.scroll(screen.getByRole('listbox'))
  expect(screen.getByRole('listbox')).toBeTruthy()
  fireEvent.scroll(window)
  expect(screen.queryByRole('listbox')).toBeNull()

  chooseStatus('Pending')
  fireEvent.click(trigger)
  fireEvent.scroll(container)
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(trigger.textContent).toContain('Pending')
})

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
  await waitFor(() => expect(demoRequestsApi.updateStatus).toHaveBeenCalledExactlyOnceWith(7, { status: 'ACCEPTED', remarks: undefined }))

  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(summary.textContent).toBe('6Total requests1Pending4Accepted1Completed')
  expect(screen.getByText('Other College')).toBeTruthy()
  expect(screen.queryByText('City College', { exact: true })).toBeNull()

  chooseStatus('Scheduled')
  expect(screen.getByText('earlier@example.com')).toBeTruthy()
  expect(summary.textContent).toBe('1Total requests0Pending0Accepted0Completed')
  chooseStatus('Completed')
  expect(screen.getByText('Other College')).toBeTruthy()
  expect(summary.textContent).toBe('1Total requests0Pending0Accepted1Completed')
  chooseStatus('All statuses')
  fireEvent.change(screen.getByRole('textbox', { name: 'Search requests' }), { target: { value: 'earlier@example.com' } })
  expect(screen.getByText('city college', { exact: true })).toBeTruthy()
  expect(screen.getByText('earlier@example.com')).toBeTruthy()
  expect(screen.queryByText('latest@example.com')).toBeNull()
  expect(screen.getByText('Showing 1-1 of 1')).toBeTruthy()
  expect(summary.textContent).toBe('1Total requests0Pending0Accepted0Completed')
})

test('blocks yesterday and allows today in the demo scheduling timezone', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(new Date('2026-12-20T19:00:00Z'))
    demoRequestsApi.list.mockResolvedValue([{ requestId: 1, institutionName: 'City College', status: 'PENDING' }])
    demoRequestsApi.schedule.mockResolvedValue({})
    render(<DemoRequests />)
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule' }))
    const dialog = within(screen.getByRole('dialog'))
    const date = dialog.getByLabelText(/^Demo date/)
    expect(date.min).toBe('2026-12-21')
    fireEvent.change(date, { target: { value: '2026-12-20' } })
    fireEvent.change(dialog.getByLabelText(/^Demo time/), { target: { value: '10:00' } })
    fireEvent.submit(date.form)
    expect(dialog.getByRole('alert').textContent).toContain('Past dates are not allowed')
    expect(demoRequestsApi.schedule).not.toHaveBeenCalled()
    fireEvent.change(date, { target: { value: '2026-12-21' } })
    expect(dialog.queryByRole('alert')).toBeNull()
    fireEvent.click(dialog.getByRole('button', { name: 'Schedule demo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(demoRequestsApi.schedule).toHaveBeenCalledWith(1, { demoDate: '2026-12-21', demoTime: '10:00:00', remarks: '' })
  } finally {
    vi.useRealTimers()
  }
})

test('marks demo date and time as required and blocks an empty submission', async () => {
  demoRequestsApi.list.mockResolvedValue([{ requestId: 1, institutionName: 'City College', status: 'PENDING' }])
  demoRequestsApi.schedule.mockClear()
  render(<DemoRequests />)
  fireEvent.click(await screen.findByRole('button', { name: 'Schedule' }))
  const dialog = within(screen.getByRole('dialog'))
  const date = dialog.getByLabelText('Demo date *')
  const time = dialog.getByLabelText('Demo time *')
  expect(dialog.getByLabelText('Remarks').required).toBe(false)
  fireEvent.click(dialog.getByRole('button', { name: 'Schedule demo' }))
  for (const field of [date, time]) {
    expect(field.validity.valueMissing).toBe(true)
    expect(field.validationMessage).toBeTruthy()
  }
  expect(demoRequestsApi.schedule).not.toHaveBeenCalled()
})

test('protects schedule edits until discarded and closes unchanged forms directly', async () => {
  demoRequestsApi.list.mockResolvedValue([{ requestId: 1, institutionName: 'City College', status: 'PENDING', remarks: 'Original' }])
  demoRequestsApi.schedule.mockClear()
  render(<DemoRequests />)
  const schedule = await screen.findByRole('button', { name: 'Schedule' })
  fireEvent.click(schedule)
  const modal = screen.getByRole('dialog')
  const fields = within(modal)
  const date = fields.getByLabelText(/^Demo date/)
  const time = fields.getByLabelText(/^Demo time/)
  const remarks = fields.getByLabelText('Remarks')
  fireEvent.change(date, { target: { value: '2099-01-01' } })
  fireEvent.change(time, { target: { value: '14:30' } })
  fireEvent.change(remarks, { target: { value: 'Bring slides' } })
  fireEvent.mouseDown(modal.parentElement)
  expect(screen.getByRole('alertdialog').textContent).toContain('You have unsaved changes.')
  fireEvent.click(screen.getByRole('button', { name: 'Continue Editing' }))
  expect([date.value, time.value, remarks.value]).toEqual(['2099-01-01', '14:30', 'Bring slides'])
  fireEvent.click(fields.getByRole('button', { name: 'Cancel' }))
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(demoRequestsApi.schedule).not.toHaveBeenCalled()
  fireEvent.click(schedule)
  expect(screen.getByLabelText('Remarks').value).toBe('Original')
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test.each(['PENDING', 'ACCEPTED'])('marks a %s request as contacted and keeps scheduling available', async status => {
  const row = { requestId: 8, institutionName: 'City College', status, remarks: 'Call after lunch' }
  demoRequestsApi.list.mockResolvedValueOnce([row]).mockResolvedValue([{ ...row, status: 'CONTACTED' }])
  demoRequestsApi.updateStatus.mockResolvedValue({})
  render(<DemoRequests />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as Contacted' }))
  expect(demoRequestsApi.updateStatus).toHaveBeenCalledWith(8, { status: 'CONTACTED', remarks: row.remarks })
  await screen.findByRole('cell', { name: 'Contacted' })
  chooseStatus('Contacted')
  expect(screen.getByText('City College')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Mark as Contacted' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Schedule' }).disabled).toBe(false)
})
