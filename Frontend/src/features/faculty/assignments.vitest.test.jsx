import React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import FacultyAssignmentsScreen from './FacultyAssignmentsScreen.jsx'
import { facultyNavigation } from '../../components/portals/portalNavigation.js'
import { facultyRoutes } from './routeConfig.js'
import { isPersonalWorkspace } from '../../auth/screenPermissions.js'
import { students } from './mock-data/students.js'
import { subjectAllocations } from './mock-data/subjects.js'

const api = vi.hoisted(() => ({
  getAssignments: vi.fn(), getSubjects: vi.fn(), getStudents: vi.fn(), getAssignmentGrading: vi.fn(),
  getAssignment: vi.fn(), saveAssignment: vi.fn(), changeAssignmentStatus: vi.fn(), deleteAssignment: vi.fn(),
  saveAssignmentGrading: vi.fn(), saveAssignmentSubmission: vi.fn(), uploadAssignmentFile: vi.fn(),
  deleteAssignmentFile: vi.fn(), downloadAssignmentFile: vi.fn(),
}))
vi.mock('./services/liveFacultyService.js', () => ({ useLiveFacultyService: () => api }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))

let records
test('refreshes newly uploaded student PDFs when the faculty opens submissions', async () => {
  render(<FacultyAssignmentsScreen />)
  const tab = await screen.findByRole('tab', { name: 'Student submissions' })
  const assignment = records[0]
  const studentId = assignment.studentIds[0]
  assignment.submissions[studentId] = {
    status: 'Submitted', submittedAt: '2026-12-03T16:00:00', files: [{ id: 55, name: 'new-submission.pdf' }],
  }
  fireEvent.click(tab)
  await screen.findByTitle('Download new-submission.pdf')
  expect(api.getAssignments).toHaveBeenCalledTimes(2)
})

const thresholds = { 'A+': 90, A: 80, 'B+': 70, B: 60, C: 50 }
const seed = (id, index, title, status, type, dueDate) => {
  const allocation = subjectAllocations[index]
  const roster = students.filter(student => student.sectionId === allocation.sectionId).slice(0, 8)
  return {
    id, allocationId: allocation.id, title, status, type, dueDate, submissionDeadline: dueDate,
    startDate: '2026-11-20', maxMarks: 20, academicYear: allocation.academicYear,
    priority: 'Medium', difficulty: 'Intermediate', allowResubmission: true, referenceFiles: [],
    studentIds: roster.map(student => student.id),
    submissions: Object.fromEntries(roster.map((student, index) => [student.id, { status: index === 1 ? 'Late' : 'Submitted', files: [] }])),
  }
}
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', '') } })
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open') } })
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  records = [
    seed('assignment-btech-1', 0, 'Data Structures Problem Set', 'Published', 'Programming', '2026-12-10'),
    seed('assignment-btech-2', 1, 'Relational Database Design', 'Published', 'Practical', '2026-11-30'),
    seed('assignment-btech-3', 3, 'Cloud Architecture Mini Project', 'Draft', 'Mini Project', '2026-12-15'),
    seed('assignment-btech-4', 2, 'ER Modelling Case Study', 'Closed', 'Case Study', '2026-11-25'),
  ]
  records[0].referenceFiles.push({ id: 1, name: 'Stack_Queue_Reference.txt' })
  records[2].submissions = {}
  const get = id => records.find(row => String(row.id) === String(id))
  api.getAssignments.mockImplementation(async () => structuredClone(records))
  api.getAssignment.mockImplementation(async id => structuredClone(get(id)))
  api.getSubjects.mockResolvedValue({ allocations: subjectAllocations })
  api.getStudents.mockResolvedValue({ students })
  api.getAssignmentGrading.mockResolvedValue(thresholds)
  api.saveAssignment.mockImplementation(async (id, values) => {
    const { referenceFiles, submissions, ...details } = values
    if (id) Object.assign(get(id), details)
    else {
      id = 'new'
      records.unshift({ ...details, id, referenceFiles: [], submissions: {} })
    }
    return { id }
  })
  api.changeAssignmentStatus.mockImplementation(async (id, status) => { get(id).status = status })
  api.deleteAssignment.mockImplementation(async id => { records = records.filter(row => row.id !== id) })
  api.saveAssignmentGrading.mockImplementation(async criteria => criteria)
  api.saveAssignmentSubmission.mockImplementation(async (id, studentId, submission) => {
    Object.assign(get(id).submissions[studentId], submission)
  })
  api.uploadAssignmentFile.mockImplementation(async (id, file, studentId) => {
    const saved = { id: 22, name: file.name }
    const row = get(id)
    if (studentId) (row.submissions[studentId].files ||= []).push(saved)
    else row.referenceFiles.push(saved)
    return saved
  })
  api.downloadAssignmentFile.mockResolvedValue({ blob: new Blob(['reference']) })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
async function mount() {
  const view = render(<FacultyAssignmentsScreen />)
  await screen.findByRole('heading', { name: 'Assignments' })
  return view
}
function openCreate() { fireEvent.click(screen.getByRole('button', { name: /new assignment/i })) }
function fillRequiredAssignment(title = 'Graph Traversal Lab') {
  fireEvent.change(screen.getByLabelText('Assignment title'), { target: { value: title } })
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-12-14' } })
  fireEvent.change(screen.getByLabelText('Submission deadline'), { target: { value: '2026-12-22' } })
  const rosterFilter = screen.getByLabelText('Find students to assign')
  fireEvent.change(rosterFilter, { target: { value: '23CSE001' } })
  const studentLabel = screen.getByText('23CSE001').closest('label')
  fireEvent.click(within(studentLabel).getByRole('checkbox'))
}

test('faculty route and sidebar restore Assignments at the center of the existing navigation', () => {
  expect(facultyNavigation.findIndex(([key]) => key === 'assignments')).toBe(8)
  expect(facultyRoutes.some(route => route.path === '/faculty-portal/assignments' && route.screen === 'assignments')).toBe(true)
  expect(isPersonalWorkspace('/faculty-portal/assignments', 'faculty')).toBe(true)
  expect(isPersonalWorkspace('/student-portal/assignments', 'student')).toBe(false)
})

test('assignment CRUD, publishing, search and filters use API data', async () => {
  await mount()
  expect(screen.getByText('Data Structures Problem Set')).toBeTruthy()
  expect(screen.getByText('4', { selector: '.fw-assignment-stat strong' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  fireEvent.change(screen.getByLabelText('Search assignments'), { target: { value: 'Relational Database' } })
  expect(screen.getByText('Relational Database Design')).toBeTruthy()
  expect(screen.queryByText('Data Structures Problem Set')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

  openCreate()
  expect(within(screen.getByRole('dialog')).queryByLabelText('Due date')).toBeNull()
  fillRequiredAssignment()
  fireEvent.change(screen.getByLabelText(/Reference files/), { target: { files: [new File(['brief'], 'lab-brief.pdf', { type: 'application/pdf' })] } })
  await waitFor(() => expect(screen.getByText('lab-brief.pdf')).toBeTruthy())
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Status'), { target: { value: 'Published' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create & publish' }))
  await waitFor(() => expect(screen.getByText('Graph Traversal Lab')).toBeTruthy())
  expect(screen.getByRole('status').textContent).toMatch(/published/i)
  const savedNew = records
  expect(savedNew).toHaveLength(5)
  expect(savedNew[0].referenceFiles[0].name).toBe('lab-brief.pdf')
  expect(api.saveAssignment).toHaveBeenCalledWith(null, expect.objectContaining({
    status: 'Draft', dueDate: '2026-12-22', submissionDeadline: '2026-12-22',
  }))
  expect(api.changeAssignmentStatus).toHaveBeenCalledWith('new', 'Published')
  expect(api.uploadAssignmentFile.mock.invocationCallOrder[0]).toBeLessThan(api.changeAssignmentStatus.mock.invocationCallOrder[0])

  fireEvent.click(screen.getByRole('button', { name: 'Edit Graph Traversal Lab' }))
  fireEvent.change(screen.getByLabelText('Assignment title'), { target: { value: 'Graph Traversal Lab Updated' } })
  fireEvent.change(screen.getByLabelText('Submission deadline'), { target: { value: '2026-12-23' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText('Graph Traversal Lab Updated')
  expect(api.saveAssignment).toHaveBeenCalledWith('new', expect.objectContaining({
    dueDate: '2026-12-23', submissionDeadline: '2026-12-23',
  }))

  fireEvent.click(screen.getByRole('button', { name: 'Delete Graph Traversal Lab Updated' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete assignment' }))
  await waitFor(() => expect(screen.queryByText('Graph Traversal Lab Updated')).toBeNull())
  expect(records).toHaveLength(4)
})

test('assignment filters work when the inline toolbar is expanded', async () => {
  await mount()
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  const expectVisible = title => expect(screen.getByText(title)).toBeTruthy()
  const expectHidden = title => expect(screen.queryByText(title)).toBeNull()
  const clear = () => { const button = screen.queryByRole('button', { name: 'Clear filters' }); if (button) fireEvent.click(button) }
  fireEvent.change(screen.getByLabelText('Filter subject'), { target: { value: 'sub-cs302' } }); expectVisible('ER Modelling Case Study'); expectHidden('Cloud Architecture Mini Project'); clear()
  fireEvent.change(screen.getByLabelText('Filter semester'), { target: { value: '5' } }); expectVisible('Cloud Architecture Mini Project'); expectHidden('Relational Database Design'); clear()
  fireEvent.change(screen.getByLabelText('Filter section'), { target: { value: 'cse-3b' } }); expectVisible('Relational Database Design'); expectHidden('Data Structures Problem Set'); clear()
  fireEvent.change(screen.getByLabelText('Filter assignment type'), { target: { value: 'Case Study' } }); expectVisible('ER Modelling Case Study'); expectHidden('Data Structures Problem Set'); clear()
  fireEvent.change(screen.getByLabelText('Filter assignment status'), { target: { value: 'Draft' } }); expectVisible('Cloud Architecture Mini Project'); expectHidden('Relational Database Design'); clear()
  fireEvent.change(screen.getByLabelText('Filter submission status'), { target: { value: 'Late' } }); expectVisible('Data Structures Problem Set'); expectHidden('Cloud Architecture Mini Project'); clear()
})

test('assignment filters start collapsed and preserve their values when toggled', async () => {
  await mount()
  const toggle = screen.getByRole('button', { name: 'Filters' })
  expect(toggle.previousElementSibling).toBe(screen.getByRole('button', { name: 'Excel report' }))
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('textbox', { name: 'Search assignments' })).toBeNull()
  expect(screen.queryByRole('combobox', { name: 'Filter assignment status' })).toBeNull()

  fireEvent.click(toggle)
  const toolbar = within(screen.getByRole('group', { name: 'Assignment filters' }))
  expect(toolbar.queryByLabelText('Due date from')).toBeNull()
  expect(toolbar.queryByLabelText('Due date to')).toBeNull()
  fireEvent.change(toolbar.getByRole('combobox', { name: 'Filter assignment status' }), { target: { value: 'Draft' } })
  fireEvent.click(toggle)
  expect(screen.queryByRole('group', { name: 'Assignment filters' })).toBeNull()
  expect(screen.queryByText('Relational Database Design')).toBeNull()

  fireEvent.click(toggle)
  expect(toolbar.getByRole('combobox', { name: 'Filter assignment status' }).value).toBe('Draft')
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getByText('Relational Database Design')).toBeTruthy()
})

test('retrying a failed attachment resumes the saved draft before publishing', async () => {
  api.uploadAssignmentFile.mockRejectedValueOnce(new Error('Upload unavailable'))
  await mount()
  openCreate()
  fillRequiredAssignment('Retry assignment')
  const dialog = within(screen.getByRole('dialog'))
  fireEvent.change(dialog.getByLabelText(/Reference files/), {
    target: { files: [new File(['notes'], 'retry.pdf', { type: 'application/pdf' })] },
  })
  fireEvent.change(dialog.getByLabelText('Status'), { target: { value: 'Published' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Create & publish' }))
  await dialog.findByText('Upload unavailable')
  expect(api.changeAssignmentStatus).not.toHaveBeenCalled()
  await waitFor(() => expect(dialog.getByRole('button', { name: 'Create & publish' }).disabled).toBe(false))
  fireEvent.click(dialog.getByRole('button', { name: 'Create & publish' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.saveAssignment.mock.calls.map(([id, value]) => [id, value.status])).toEqual([[null, 'Draft'], ['new', 'Draft']])
  expect(api.changeAssignmentStatus).toHaveBeenCalledOnce()
  expect(records.filter(row => row.title === 'Retry assignment')).toHaveLength(1)
})

test('submission dates, files, status, evaluation, grades, and student history update together', async () => {
  await mount()
  fireEvent.click(screen.getByRole('tab', { name: 'Student submissions' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh submissions' }).disabled).toBe(false))
  const reviewButton = screen.getByRole('button', { name: `Review ${students[0].name} Data Structures Problem Set` })
  fireEvent.click(reviewButton)
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Submission date'), { target: { value: '2026-12-02T10:30' } })
  fireEvent.change(within(dialog).getByLabelText('Marks / 20'), { target: { value: '18' } })
  fireEvent.change(within(dialog).getByLabelText('Faculty feedback'), { target: { value: 'Clear analysis and correct implementation.' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save evaluation' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByRole('status').textContent).toMatch(/evaluation saved/i)
  const updated = records
  const first = updated.find(row => row.id === 'assignment-btech-1')
  const evaluated = first.submissions['std-1']
  expect(evaluated.marks).toBe(18)
  expect(evaluated.grade).toBe('A+')
  expect(evaluated.feedback).toContain('Clear analysis')
  expect(evaluated.evaluatedAt).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: `Review ${students[0].name} Data Structures Problem Set` }))
  const reevaluation = screen.getByRole('dialog')
  fireEvent.change(within(reevaluation).getByLabelText('Marks / 20'), { target: { value: '16' } })
  fireEvent.click(within(reevaluation).getByRole('button', { name: 'Save evaluation' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const reevaluated = records.find(row => row.id === 'assignment-btech-1').submissions['std-1']
  expect(reevaluated.marks).toBe(16)
  expect(reevaluated.evaluatedAt).toBeTruthy()

  fireEvent.click(screen.getByRole('tab', { name: 'Student performance' }))
  fireEvent.click(screen.getByText(/Grade thresholds/))
  fireEvent.change(screen.getByLabelText('A+ minimum %'), { target: { value: '95' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save grade thresholds' }))
  await waitFor(() => expect(api.saveAssignmentGrading).toHaveBeenCalledWith({ ...thresholds, 'A+': 95 }))
  fireEvent.change(screen.getByLabelText('Search students'), { target: { value: '23CSE001' } })
  fireEvent.click(screen.getByRole('button', { name: /23CSE001/ }))
  expect(screen.getAllByText('16 / 20')).toHaveLength(2)
  expect(screen.getByText('Clear analysis and correct implementation.')).toBeTruthy()
})

test('reference and submission files upload and download, and CSV/Excel exports produce files', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:assignment-report')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  await mount()
  fireEvent.click(screen.getByRole('button', { name: /csv report/i }))
  fireEvent.click(screen.getByRole('button', { name: /excel report/i }))
  expect(click).toHaveBeenCalledTimes(2)

  fireEvent.click(screen.getByRole('button', { name: 'View Data Structures Problem Set' }))
  const dialog = screen.getByRole('dialog')
  const fileDownload = within(dialog).getByRole('button', { name: /Stack_Queue_Reference.txt/ })
  fireEvent.click(fileDownload)
  await waitFor(() => expect(click).toHaveBeenCalledTimes(3))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }))

  fireEvent.click(screen.getByRole('tab', { name: 'Student submissions' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh submissions' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: `Review ${students[2].name} Data Structures Problem Set` }))
  const submissionDialog = screen.getByRole('dialog')
  const input = within(submissionDialog).getByLabelText('Submission file(s)')
  const file = new File(['solution'], 'solution.pdf', { type: 'application/pdf' })
  fireEvent.change(input, { target: { files: [file] } })
  await waitFor(() => expect(within(submissionDialog).getByText(/solution.pdf/)).toBeTruthy())
  expect(within(submissionDialog).getByLabelText('Submission status').value).toBe('Submitted')
  fireEvent.click(within(submissionDialog).getByRole('button', { name: 'Save submission' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const updated = records.find(row => row.id === 'assignment-btech-1')
  expect(updated.submissions['std-3'].files.at(-1).name).toBe('solution.pdf')
  expect(updated.submissions['std-3'].status).toBe('Submitted')
})
