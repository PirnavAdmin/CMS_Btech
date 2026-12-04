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
