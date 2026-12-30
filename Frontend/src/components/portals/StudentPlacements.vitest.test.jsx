import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import StudentPlacements from '../../pages/portals/StudentPlacements.jsx'
import StudentPlacementTraining from '../../pages/portals/StudentPlacementTraining.jsx'

const mount = () => render(<MemoryRouter><StudentPlacements /></MemoryRouter>)
const reply = (data, status = 200) => new Response(JSON.stringify({ success: status < 400, data }), {
  status, headers: { 'Content-Type': 'application/json' }
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('denied placement data can be retried without displaying invented metrics', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reply(null, 403))
    .mockResolvedValueOnce(reply({ drives: [], applications: [] })))
  mount()
  await screen.findByRole('alert')
  expect(screen.queryByLabelText('Placement summary')).toBeNull()
  fireEvent.click(screen.getByText('Retry'))
  await screen.findByLabelText('Placement summary')
  expect(screen.queryByText('85%')).toBeNull()
})

test('eligible drive posts once and refreshes own interviews and offer', async () => {
  const drives = [{ driveId: 4, companyName: 'Open', eligible: true, canApply: true },
    { driveId: 5, companyName: 'Closed', canApply: false, applyLabel: 'Applications closed' }]
  const request = vi.fn().mockResolvedValueOnce(reply({ drives, applications: [] }))
    .mockResolvedValueOnce(reply({ applicationId: 7, driveId: 4 }, 201))
    .mockResolvedValueOnce(reply({ drives, applications: [{ driveId: 4, applicationId: 7, applicationStatus: 'SELECTED',
      interviews: [{ interviewId: 8, roundName: 'Technical review', meetingUrl: 'javascript:void(0)' }],
      selection: { selectionStatus: 'SELECTED', offerStatus: 'ISSUED' } }] }))
  vi.stubGlobal('fetch', request)
  mount()
  expect((await screen.findByText('Applications closed')).disabled).toBe(true)
  const apply = screen.getByText('Apply')
  fireEvent.click(apply)
  fireEvent.click(apply)
  await screen.findByText('Technical review')
  expect(screen.getByText('You have been selected')).toBeTruthy()
  expect(screen.queryByText('Join interview')).toBeNull()
  expect(request.mock.calls[1][0]).toContain('/student-portal/placements/drives/4/applications')
  expect(request.mock.calls[1][1].method).toBe('POST')
  expect(request).toHaveBeenCalledTimes(3)
  expect(screen.queryByText('Apply')).toBeNull()
})

test('training loads published materials once', async () => {
  const request = vi.fn().mockResolvedValueOnce(reply([{ resourceId: 3, title: 'Paper A', type: 'PREVIOUS_QUESTION_PAPER' }]))
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/?tab=materials']}><StudentPlacementTraining /></MemoryRouter>)
  expect(await screen.findAllByText('Paper A')).toHaveLength(1)
  expect(request).toHaveBeenCalledTimes(1)
})

test('all published drives appear on refresh and past drives stay closed', async () => {
  const ended = { driveId: 1, driveName: 'Previous batch', status: 'COMPLETED', isPast: true, canApply: false, applyLabel: 'Drive ended' }
  const published = { driveId: 2, driveName: 'Campus recruitment', status: 'PUBLISHED', canApply: false, applyLabel: 'Published' }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reply({ drives: [ended], applications: [] }))
    .mockResolvedValueOnce(reply({ drives: [published, ended], applications: [] })))
  mount()
  expect((await screen.findByText('Drive ended')).disabled).toBe(true)
  fireEvent.click(screen.getByText('Refresh'))
  await screen.findByText('Campus recruitment')
  expect(screen.getByText('Previous batch')).toBeTruthy()
  expect(screen.getByText('Published').disabled).toBe(true)
})
