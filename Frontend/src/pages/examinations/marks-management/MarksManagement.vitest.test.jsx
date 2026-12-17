import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { marksApi } from '../../../api/apiEndpoints'
import { call, list } from '../../../services/scopedModulesService'
import { MarksApproval } from './MarksManagement'

vi.mock('../../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))
vi.mock('../../../auth/auth', async original => ({
  ...await original(),
  getUserRole: () => 'college_admin',
  getAccessToken: () => `header.${btoa(JSON.stringify({ role: 'COLLEGE_ADMIN' }))}.signature`,
}))
vi.mock('../../../context/AcademicContext', () => ({
  useAcademic: () => ({ selectedCollegeId: 8, selectedAcademicYearId: 1 }),
}))
vi.mock('../../../api/apiEndpoints', async original => ({
  ...await original(),
  marksApi: { list: vi.fn() },
  facultyApi: { getAll: async () => [] },
  facultySubjectAllocationApi: { getAll: async () => [] },
  subjectApi: { list: async () => [] },
}))
vi.mock('../../../services/scopedModulesService', async original => ({
  ...await original(), call: vi.fn(), list: vi.fn(),
}))

beforeEach(() => {
  marksApi.list.mockResolvedValue([
    { examId: 11, examName: 'Midterm', workflowStatus: 'APPROVED' },
    { examId: 12, examName: 'Lab exam', workflowStatus: 'APPROVED' },
    { examId: 13, examName: 'Published exam', workflowStatus: 'PUBLISHED' },
  ].map(row => ({ collegeId: 8, academicYearId: 1, markId: row.examId, submittedAt: '2026-12-16', ...row })))
  list.mockImplementation(async path => path === 'exams'
    ? [11, 12, 13].map(examId => ({ examId, collegeId: 8, academicYearId: 1 })) : [])
  call.mockClear().mockResolvedValue({ success: true })
})
afterEach(cleanup)

test('Publish Results offers only related options as filters are selected', async () => {
  marksApi.list.mockResolvedValue([
    { examId: 11, examName: 'Chemistry exam', courseId: 2, courseName: 'Science', branchId: 4, branchName: 'Chemistry', subjectId: 6, subjectName: 'Organic Chemistry' },
    { examId: 12, examName: 'Programming exam', courseId: 3, courseName: 'Engineering', branchId: 5, branchName: 'Computer Science', subjectId: 7, subjectName: 'Programming' },
    { examId: 13, examName: 'Pending physics exam', courseId: 2, courseName: 'Science', branchId: 8, branchName: 'Physics', workflowStatus: 'SUBMITTED' },
  ].map(row => ({ collegeId: 8, academicYearId: 1, academicYearName: '2026-27', markId: row.examId, submittedAt: '2026-12-16', workflowStatus: 'APPROVED', ...row })))
  render(<MemoryRouter><MarksApproval mode="publish" /></MemoryRouter>)
  await screen.findByRole('row', { name: /Organic Chemistry/ })

  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  for (const label of ['Academic Year', 'Course', 'Branch', 'Semester', 'Section', 'Subject', 'Exam']) {
    expect(screen.getByRole('button', { name: label, exact: true })).toBeTruthy()
  }
  expect(screen.queryByRole('button', { name: 'Faculty', exact: true })).toBeNull()
  expect(screen.queryByText('Approval Status')).toBeNull()

  const menu = label => {
    fireEvent.click(screen.getByRole('button', { name: label, exact: true }))
    return within(screen.getByRole('listbox', { name: label }))
  }
  fireEvent.click(menu('Academic Year').getByRole('option', { name: '2026-27' }))
  fireEvent.click(menu('Course').getByRole('option', { name: 'Science' }))
  const branches = menu('Branch')
  expect(branches.getAllByRole('option').map(option => option.textContent)).toEqual(['All branches', 'Chemistry'])
  fireEvent.click(branches.getByRole('option', { name: 'Chemistry' }))
  fireEvent.click(menu('Subject').getByRole('option', { name: 'Organic Chemistry' }))
  const exams = menu('Exam')
  expect(exams.getAllByRole('option').map(option => option.textContent)).toEqual(['All exams', 'Chemistry exam'])
  fireEvent.click(exams.getByRole('option', { name: 'Chemistry exam' }))

  fireEvent.click(menu('Course').getByRole('option', { name: 'Engineering' }))
  expect(screen.getByRole('button', { name: 'Branch' }).textContent).toContain('All branches')
  expect(screen.getByRole('button', { name: 'Subject' }).textContent).toContain('All subjects')
  expect(screen.getByRole('button', { name: 'Exam' }).textContent).toContain('All exams')
  expect(screen.getByRole('row', { name: /Programming exam/ })).toBeTruthy()
  expect(screen.queryByRole('row', { name: /Chemistry exam/ })).toBeNull()
})

test.each([
  { search: '', initialExam: '' },
  { search: '?examId=12', initialExam: '12' },
])('publication opens without requiring an exam filter ($search)', async ({ search, initialExam }) => {
  render(<MemoryRouter initialEntries={[`/marks-management/publish-results${search}`]}>
    <MarksApproval mode="publish" />
  </MemoryRouter>)

  const open = screen.getByRole('button', { name: 'Publish Exam Results' })
  await waitFor(() => expect(open.disabled).toBe(false))
  fireEvent.click(open)
  const dialog = within(screen.getByRole('dialog', { name: 'Publish Exam Results' }))
  const select = dialog.getByRole('combobox', { name: 'Examination' })
  const confirm = dialog.getByRole('button', { name: 'Confirm Publish' })
  expect(select.value).toBe(initialExam)
  expect(confirm.disabled).toBe(!initialExam)
  expect(dialog.queryByRole('option', { name: 'Published exam' })).toBeNull()
  expect(call).not.toHaveBeenCalled()

  fireEvent.change(select, { target: { value: '11' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(call).toHaveBeenCalledExactlyOnceWith('results/publish', {
    method: 'POST', query: { collegeId: 8 }, body: { collegeId: 8, examId: 11 },
  }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('publishes all examinations with approved results and retries only failed examinations', async () => {
  call.mockResolvedValueOnce({ success: true })
    .mockRejectedValueOnce(new Error('Approve all recorded marks before publishing.'))

  render(<MemoryRouter><MarksApproval mode="publish" /></MemoryRouter>)

  const open = screen.getByRole('button', { name: 'Publish Exam Results' })
  await waitFor(() => expect(open.disabled).toBe(false))
  fireEvent.click(open)
  const dialog = within(screen.getByRole('dialog', { name: 'Publish Exam Results' }))
  const select = dialog.getByRole('combobox', { name: 'Examination' })
  fireEvent.change(select, { target: { value: dialog.getByRole('option', { name: 'All examinations' }).value } })
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm Publish' }))

  expect((await dialog.findByRole('alert')).textContent).toContain('Midterm — Approve all recorded marks before publishing.')
  expect(call.mock.calls.map(([, options]) => options.body.examId)).toEqual([12, 11])
  fireEvent.click(dialog.getByRole('button', { name: 'Retry Failed Examinations' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(call.mock.calls.map(([, options]) => options.body.examId)).toEqual([12, 11, 11])
  expect(call.mock.calls.every(([path, options]) => path === 'results/publish' && options.body.collegeId === 8)).toBe(true)
})
