import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ProposalWorkspace from '../pages/elective-management/ProposalWorkspace'
import StudentPreferences from '../pages/elective-management/StudentPreferences'
import { electiveProposalApi as api } from '../api/apiEndpoints'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const proposal = { id: 8, title: 'Networks', revision: 4, academicYearId: 9, stage: 'Pending',
  opensAt: '2026-01-01T00:00:00', closesAt: '2099-01-01T00:00:00' }
const options = [{ subjectId: 7, subjectName: 'Wireless', capacity: 8 }, { subjectId: 2, subjectName: 'Routing', capacity: 8 }]
async function open(stage, props) {
  const p = { ...proposal, stage }
  vi.spyOn(api, 'list').mockResolvedValue([p])
  vi.spyOn(api, 'details').mockResolvedValue({ proposal: p, options, history: [], sections: [] })
  vi.spyOn(api, 'move').mockResolvedValue({})
  render(<ProposalWorkspace academicYearId={9} {...props} />)
  fireEvent.click(await screen.findByText('View #8'))
  await screen.findByText(/Wireless.*seats/)
  expect(api.list).toHaveBeenCalledWith({ academicYearId: 9, page: 1, size: 25 })
}

test.each(['Approve', 'Return', 'Reject'])('pending request: %s sends the displayed revision', async label => {
  await open('Pending', { canEdit: true })
  const button = screen.getByText(label)
  expect(button.disabled).toBe(label !== 'Approve')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Review capacity' } })
  fireEvent.click(button)
  await waitFor(() => expect(api.move).toHaveBeenCalledWith(8, label.toLowerCase(), 4, 'Review capacity'))
  await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
})

test.each([['submit', 'Draft', 'Submit to Admin'], ['publish', 'Approved', 'Publish electives'], ['allocate', 'Open', 'Run allocation']])('HOD %s uses the current revision', async (step, stage, label) => {
  vi.spyOn(api, 'monitor').mockResolvedValue({ proposal, counts: {}, sections: [], demand: [], students: [] })
  await open(stage, { screen: 'hod-elective-' + (step === 'allocate' ? 'allocation' : step) })
  fireEvent.click(screen.getByText(label))
  expect(api.move).toHaveBeenCalledWith(8, step, 4, undefined)
})

test('HOD draft uses catalog identifiers', async () => {
  const scope = { departmentId: 3, academicYearId: 9, branchId: 4, semesterId: 5 }
  vi.spyOn(api, 'list').mockResolvedValue([])
  vi.spyOn(api, 'catalog').mockResolvedValue({
    sections: [{ ...scope, sectionId: 10, sectionName: 'A' }],
    subjects: [{ ...scope, subjectId: 7, subjectName: 'Wireless' }],
    faculty: [{ departmentId: 3, facultyId: 6, facultyName: 'Teacher' }],
  })
  vi.spyOn(api, 'save').mockResolvedValue(proposal)
  render(<ProposalWorkspace screen="hod-elective-proposal" academicYearId={9} />)
  fireEvent.click(screen.getByText('New proposal'))
  await screen.findByText('Elective group')
  const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  change('Elective group', 'Networks')
  change(/Department /, '5')
  change('Opens', '2098-01-01T12:00')
  change('Closes', '2099-01-01T12:00')
  fireEvent.click(screen.getByLabelText('Wireless'))
  change(/Faculty/, '6')
  fireEvent.click(screen.getByLabelText('Restrict seats to A'))
  change('A seats', '8')
  fireEvent.click(screen.getByText('Save draft'))
  await waitFor(() => expect(api.save).toHaveBeenCalledWith(undefined, expect.objectContaining({
    ...scope, title: 'Networks', options: [{ subjectId: 7, facultyId: 6, capacity: 8, sections: [{sectionId: 10, capacity: 8}] }],
  })))
})

test('read-only reviewer cannot decide', async () => {
  await open('Pending', { canEdit: false })
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByText('Approve')).toBeNull()
})

test('only a matching allocation preview permits HOD publication', async () => {
  vi.spyOn(api, 'monitor').mockResolvedValue({ proposal: { ...proposal, stage: 'Preview' },
    counts: { eligible: 1, allocated: 1 }, sections: [], demand: [], students: [{ studentId: 3, studentName: 'Test', subjectId: 7 }] })
  await open('Preview', { screen: 'hod-elective-results' })
  expect(await screen.findByText('Wireless')).toBeTruthy()
  fireEvent.click(screen.getByText('Publish results'))
  expect(api.move).toHaveBeenCalledWith(8, 'finalize', 4, undefined)
})

test('student submits one ordered ballot and sees the saved rankings', async () => {
  vi.spyOn(api, 'mine').mockResolvedValue([proposal])
  const ballot = { proposal: { ...proposal, stage: 'Open' }, options, subjectIds: [] }
  vi.spyOn(api, 'ballot').mockResolvedValueOnce(ballot).mockResolvedValue({ ...ballot, submittedAt: '2026-12-29', subjectIds: [2, 7] })
  vi.spyOn(api, 'submit').mockResolvedValue({})
  render(<StudentPreferences />)
  fireEvent.click(await screen.findByLabelText(/Routing/))
  fireEvent.click(screen.getByLabelText(/Wireless/))
  fireEvent.click(screen.getByText('Submit preferences'))
  expect(await screen.findByText(/Routing → Wireless/)).toBeTruthy()
  expect(api.submit).toHaveBeenCalledWith('8', [2, 7])
})

test('proposal and student routes use the existing transport and DTOs', async () => {
  const transport = vi.fn(async () => new Response(JSON.stringify({ success: true, data: proposal }), { headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', transport)
  expect((await api.move(8, 'return', 4, 'Change seats')).revision).toBe(4)
  await api.submit(8, [2, 7])
  await api.monitor(8, { page: 2, size: 25 })
  const calls = transport.mock.calls.map(([url, init]) => [new URL(url, 'http://localhost').pathname, init.method || 'GET', init.body && JSON.parse(init.body)])
  expect(calls).toEqual([
    ['/api/v1/elective-proposals/8/return', 'PATCH', { revision: 4, note: 'Change seats' }],
    ['/api/v1/student-portal/elective-preferences/8', 'PUT', { subjectIds: [2, 7] }],
    ['/api/v1/elective-proposals/8/monitor', 'GET', undefined],
  ])
})
