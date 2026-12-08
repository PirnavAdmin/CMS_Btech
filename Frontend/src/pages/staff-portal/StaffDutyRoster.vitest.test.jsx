import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import StaffDutyRoster from './StaffDutyRoster.jsx'

const mocks = vi.hoisted(() => ({ workspace: vi.fn() }))
vi.mock('./labAssistantApi.js', () => ({ labAssistantApi: { workspace: mocks.workspace } }))
vi.mock('./staffPortalConfig.js', () => ({ isLabStaff: () => true }))

const today = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const addDays = (value, offset) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}
const mondayOf = value => addDays(value, -(new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7)

beforeEach(() => mocks.workspace.mockResolvedValue({ timetable: [] }))
afterEach(() => { cleanup(); mocks.workspace.mockReset() })

it('Today resets a prior daily date and fetches today again on every click', async () => {
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  const date = screen.getByLabelText('Select date')
  await waitFor(() => expect(mocks.workspace).toHaveBeenCalledWith(today(), 1, expect.any(AbortSignal)))

  fireEvent.change(date, { target: { value: addDays(today(), -1) } })
  await waitFor(() => expect(mocks.workspace).toHaveBeenLastCalledWith(addDays(today(), -1), 1, expect.any(AbortSignal)))

  fireEvent.click(screen.getByRole('button', { name: /Today/ }))
  await waitFor(() => expect(date.value).toBe(today()))
  await waitFor(() => expect(mocks.workspace).toHaveBeenLastCalledWith(today(), 1, expect.any(AbortSignal)))
  const callsAfterFirstToday = mocks.workspace.mock.calls.length

  fireEvent.click(screen.getByRole('button', { name: /Today/ }))
  await waitFor(() => expect(mocks.workspace).toHaveBeenCalledTimes(callsAfterFirstToday + 1))
})

it('keeps Weekly view selected and reloads the full week containing today', async () => {
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  fireEvent.change(screen.getByLabelText('View'), { target: { value: 'week' } })
  await waitFor(() => expect(mocks.workspace).toHaveBeenLastCalledWith(mondayOf(today()), 7, expect.any(AbortSignal)))

  fireEvent.click(screen.getByRole('button', { name: /Today/ }))
  await waitFor(() => expect(screen.getByLabelText('View').value).toBe('week'))
  await waitFor(() => expect(mocks.workspace).toHaveBeenLastCalledWith(mondayOf(today()), 7, expect.any(AbortSignal)))
})

it('shows API errors and renders the empty state after an empty response', async () => {
  mocks.workspace.mockResolvedValueOnce({ timetable: [] })
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  expect(await screen.findByText('No laboratory sessions are scheduled for this date.')).toBeTruthy()

  mocks.workspace.mockRejectedValueOnce(new Error('Roster unavailable.'))
  fireEvent.click(screen.getByRole('button', { name: /Today/ }))
  expect((await screen.findByRole('alert')).textContent).toContain('Roster unavailable.')
})

it('shows a loading indicator while fetching the roster', async () => {
  let finishRequest
  mocks.workspace.mockImplementationOnce(() => new Promise(resolve => { finishRequest = resolve }))
  render(<StaffDutyRoster employee={{ designation: 'Lab Incharge' }} />)
  expect(screen.getByRole('status').textContent).toContain('Loading assigned laboratory sessions')
  finishRequest({ timetable: [] })
  expect(await screen.findByText('No laboratory sessions are scheduled for this date.')).toBeTruthy()
})
