import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MarksApproval, MarksEntry } from '../pages/examinations/marks-management/MarksManagement'
import { showError } from '../utils/toast'
const fixture=vi.hoisted(()=>({edit:true,resultsEdit:true,marks:[],exams:[],scope:{academicYears:[],courses:[],branches:[],semesters:[],sections:[]}}))
const approval = vi.hoisted(() => ({ enabled: false, role: 'COLLEGE_ADMIN', pending: [], update: vi.fn(), workflow: vi.fn() }))
vi.mock('../layouts/DashboardLayout',()=>({default:({children})=>children}))
vi.mock('../auth/ScreenAccess',()=>({useScreenAccess:()=>({canAction:path=>path==='/results'?fixture.resultsEdit:fixture.edit})}))
vi.mock('../context/AcademicContext',()=>({useAcademic:()=>fixture.scope}))
vi.mock('../components/ExportMenu',()=>({default:()=>null}))
vi.mock('../services/facultyService',()=>({default:{list:async()=>[]}}))
vi.mock('../services/studentService',()=>({default:{getAllProfiles:async()=>[]}}))
vi.mock('../services/subjectService',()=>({default:{getSubjects:async()=>[]}}))
vi.mock('../auth/collegeApi',()=>({fetchExams:async()=>({items:[]}),fetchExamTypes:async()=>({items:[]})}))
vi.mock('../auth/auth', async original => ({
  ...await original(),
  getAccessToken: () => approval.enabled ? `test.${btoa(JSON.stringify({ role: approval.role }))}.test` : '',
  getUserRole: () => approval.enabled ? (approval.role === 'COLLEGE_ADMIN' ? 'admin' : 'staff') : null,
}))
vi.mock('../utils/toast', async original => ({ ...await original(), showError: vi.fn(), showSuccess: vi.fn() }))
vi.mock('../api/apiEndpoints', async original => ({
  ...await original(),
  marksApi: {
    list: async () => fixture.marks,
    get: async id => fixture.marks.find(mark => String(mark.markId) === String(id)),
    approvalHistory: async () => [],
    pendingApprovals: async () => approval.pending,
    updateApproval: approval.update,
    workflow: approval.workflow,
    summaryReport: async () => ({}),
  },
  subjectApi: { list: async () => [] },
  facultySubjectAllocationApi: { getAll: async () => [] },
  facultyApi: { getAll: async () => [] },
  sectionAssignmentApi: { listBySection: async () => [] },
}))
vi.mock('../services/scopedModulesService', async original => ({ ...await original(), list: async path => path === 'exams' ? fixture.exams : [] }))
afterEach(() => { cleanup(); window.sessionStorage.removeItem('btech-user-id') })
beforeEach(()=>{fixture.edit=true;fixture.resultsEdit=true;fixture.marks=[];fixture.exams=[];fixture.scope.sections=[];delete fixture.scope.selectedCollegeId;delete fixture.scope.selectedAcademicYearId;approval.enabled=false;approval.role='COLLEGE_ADMIN';approval.pending=[];approval.update.mockReset();approval.workflow.mockReset();vi.mocked(showError).mockClear()})
test('marks assessment opens a shared native dialog and cancellation returns to directory',async()=>{render(<MemoryRouter><MarksEntry/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'Add Marks'}));const dialog=screen.getByRole('dialog',{name:'Add Marks Assessment'});expect(within(dialog).getByRole('button',{name:'Confirm'})).toBeTruthy();fireEvent(dialog,new Event('cancel',{cancelable:true}));expect(screen.queryByRole('dialog')).toBeNull();expect(screen.getByRole('heading',{name:'Marks Records'})).toBeTruthy()})
test('readonly marks access hides create control',async()=>{fixture.edit=false;render(<MemoryRouter><MarksEntry/></MemoryRouter>);await screen.findByRole('heading',{name:'Marks Records'});expect(screen.queryByRole('button',{name:'Add Marks'})).toBeNull()})
test('switching working academic year closes the previous marks draft', async () => {
  const view = render(<MemoryRouter><MarksEntry /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Add Marks' }))
  expect(screen.getByRole('dialog', { name: 'Add Marks Assessment' })).toBeTruthy()
  fixture.scope.selectedAcademicYearId = 12
  view.rerender(<MemoryRouter><MarksEntry /></MemoryRouter>)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByRole('heading', { name: 'Marks Records' })).toBeTruthy()
})
test('marks submission requires a working academic scope', async () => {
  render(<MemoryRouter><MarksEntry /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Add Marks' }))
  const dialog = screen.getByRole('dialog', { name: 'Add Marks Assessment' })
  fireEvent.submit(dialog.querySelector('form'))
  expect(await within(dialog).findByText('Select a working college and academic year before saving marks.')).toBeTruthy()
})

test('fills Class & Academic from the scoped examination and the saved section', async () => {
  fixture.scope.selectedCollegeId = 8
  fixture.scope.selectedAcademicYearId = 12
  fixture.scope.sections = [{ id: 31, name: 'Section A' }]
  fixture.exams = [{
    examId: 20, collegeId: 8, academicYearId: 12, academicYear: '2026–27',
    courseId: 3, courseName: 'B.Tech', branchId: 4, branchName: 'Computer Science',
    semesterId: 6, semesterNumber: 1,
  }]
  fixture.marks = [{
    markId: 90, examId: 20, collegeId: 8, studentId: 7, studentName: 'Asha Rao', studentCode: '26CSE001',
    examName: 'Mid-I', subjectName: 'Programming', sectionId: 31, marksObtained: 38, maxMarks: 40, workflowStatus: 'SUBMITTED',
  }]

  render(<MemoryRouter initialEntries={['/marks-management/marks-entry']}><MarksEntry /></MemoryRouter>)
  const row = await screen.findByRole('row', { name: /Asha Rao/ })
  const academicCell = within(row).getByTitle(/Course: B.Tech/)
  expect(academicCell.title).toBe('Course: B.Tech\nBranch: Computer Science\nSemester: Semester 1\nSection: Section A\nAcademic Year: 2026–27')
  expect(within(academicCell).getByText('Semester 1 · Section A · 2026–27')).toBeTruthy()
})

test('marks workflow exposes four views and opens upload from the entry toolbar', async () => {
  render(<MemoryRouter initialEntries={['/marks-management/marks-entry']}><MarksEntry /></MemoryRouter>)
  const navigation = screen.getByRole('navigation', { name: 'Marks management workflows' })
  expect(within(navigation).getAllByRole('link').map(link => link.textContent)).toEqual([
    'Marks Entry', 'Submitted Marks', 'Marks Approval', 'Publish Results',
  ])
  fireEvent.click(screen.getByRole('button', { name: 'Upload Marks' }))
  const dialog = screen.getByRole('dialog', { name: 'Upload Marks' })
  expect(within(dialog).getByRole('button', { name: 'Download CSV template' })).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test.each([
  ['submitted', '/marks-management/submitted-marks'],
  ['approval', '/marks-management/marks-approval'],
])('%s renders the populated marks batch for the linked examination', async (mode, path) => {
  fixture.scope.selectedCollegeId = 8
  fixture.scope.selectedAcademicYearId = 12
  fixture.exams = [20, 21].map(examId => ({ examId, collegeId: 8, academicYearId: 12 }))
  const submittedMark = { collegeId: 8, subjectId: 5, subjectName: 'Programming', maxMarks: 40, marksObtained: 38, workflowStatus: 'SUBMITTED' }
  fixture.marks = [
    { ...submittedMark, markId: 90, examId: 20, examName: 'Mid-I', studentId: 7, studentName: 'Asha Rao' },
    { ...submittedMark, markId: 91, examId: 21, examName: 'Mid-II', studentId: 8, studentName: 'Arjun Rao' },
  ]

  render(<MemoryRouter initialEntries={[`${path}?examId=20`]}><MarksApproval mode={mode} /></MemoryRouter>)
  const row = await screen.findByRole('row', { name: /\bMid-I\b/ })
  expect(screen.queryByRole('row', { name: /Mid-II/ })).toBeNull()
  const viewSubmission = within(row).getByRole('button', { name: /View Submission/ })
  if (mode === 'submitted') {
    const toolbar = screen.getByRole('heading', { name: 'Submitted Marks' }).closest('.filter-disclosure__bar')
    expect(within(toolbar).getByRole('searchbox', { name: 'Search marks submissions' })).toBeTruthy()
    expect(screen.queryByText('Rows per page')).toBeNull()
    expect(viewSubmission.textContent.trim()).toBe('View')
  }
  fireEvent.click(viewSubmission)
  expect(await screen.findByText('Asha Rao')).toBeTruthy()
})

test.each([true, false])('single-mark approval updates Publish Results only after confirmation (%s)', async confirmed => {
  fixture.resultsEdit = false
  fixture.scope.selectedCollegeId = 8
  fixture.scope.selectedAcademicYearId = 12
  fixture.exams = [{ examId: 20, collegeId: 8, academicYearId: 12 }]
  const submitted = { collegeId: 8, examId: 20, examName: 'Mid-I', maxMarks: 40, marksObtained: 38, workflowStatus: 'SUBMITTED' }
  fixture.marks = [
    { ...submitted, subjectId: 5, subjectName: 'Programming', markId: 90, studentId: 7, studentName: 'Asha Rao', versionNo: 2, enteredBy: 42 },
    { ...submitted, subjectId: 6, subjectName: 'Physics', markId: 91, studentId: 8, studentName: 'Arjun Rao' },
  ]
  approval.enabled = true
  window.sessionStorage.setItem('btech-user-id', '42')
  approval.pending = [{ approvalId: 100, markId: 90 }]
  approval.update.mockImplementation(async (_id, payload) => {
    if (payload.status !== 'APPROVED') throw new Error('Invalid approval status')
    if (!confirmed) return { processedCount: 0, processedMarkIds: [] }
    fixture.marks = fixture.marks.map(mark => mark.markId === 90 ? { ...mark, workflowStatus: 'APPROVED' } : mark)
    approval.pending = []
    return { processedCount: 1, processedMarkIds: [90] }
  })

  render(<MemoryRouter initialEntries={['/marks-management/marks-approval']}><Routes>
    <Route path="/marks-management/marks-approval" element={<MarksApproval />} />
    <Route path="/marks-management/publish-results" element={<MarksApproval mode="publish" />} />
  </Routes></MemoryRouter>)
  const row = await screen.findByRole('row', { name: /Programming/ })
  const approve = within(row).getByRole('button', { name: 'Approve', exact: true })
  await waitFor(() => expect(approve.disabled).toBe(false))
  fireEvent.click(approve)
  expect(approval.update).not.toHaveBeenCalled()
  const confirmation = screen.getByRole('alertdialog', { name: 'Approve Marks' })
  expect(confirmation.tagName).toBe('DIALOG')
  const confirm = within(confirmation).getByRole('button', { name: 'Approve Marks' })
  expect(confirm.closest('footer')).toBeTruthy()
  fireEvent.click(confirm)
  await waitFor(() => expect(approval.update).toHaveBeenCalledWith(100, { status: 'APPROVED', remarks: null, expectedVersion: 2 }))
  if (confirmed) {
    await screen.findByText('Marks approved successfully.')
  } else {
    await waitFor(() => expect(showError).toHaveBeenCalledWith(expect.stringContaining('processed 0 of 1 marks')))
    expect(screen.queryByText('Marks approved successfully.')).toBeNull()
    expect(await screen.findByRole('row', { name: /Programming/ })).toBeTruthy()
  }

  fireEvent.click(screen.getByRole('link', { name: confirmed ? 'View in Publish Results' : 'Publish Results' }))
  if (confirmed) {
    expect(await screen.findByRole('row', { name: /Programming.*Approved/i })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Results by assessment' })).toBeTruthy()
    expect(screen.queryByText('Rows per page')).toBeNull()
  } else {
    expect(await screen.findByText('No approved results available for publication.')).toBeTruthy()
  }
  expect(screen.queryByRole('row', { name: /Physics/ })).toBeNull()
})

test.each([false, true])('rejects marks with a reason and refreshes the queue (batch: %s)', async batch => {
  fixture.scope.selectedCollegeId = 8
  fixture.scope.selectedAcademicYearId = 12
  fixture.exams = [{ examId: 20, collegeId: 8, academicYearId: 12 }]
  const markIds = batch ? [90, 91] : [90]
  fixture.marks = markIds.map(markId => ({
    markId, collegeId: 8, examId: 20, examName: 'Mid-I', subjectId: 5, subjectName: 'Programming',
    studentId: markId, studentName: `Student ${markId}`, maxMarks: 40, marksObtained: 38,
    workflowStatus: 'SUBMITTED', versionNo: 2, enteredBy: 42,
  }))
  approval.enabled = true
  window.sessionStorage.setItem('btech-user-id', '42')
  approval.pending = markIds.map(markId => ({ approvalId: markId + 10, markId }))
  const commitRejection = async () => {
    fixture.marks = fixture.marks.map(mark => ({ ...mark, workflowStatus: 'REJECTED' }))
    approval.pending = []
    return { processedMarkIds: markIds }
  }
  approval.update.mockImplementation(commitRejection)
  approval.workflow.mockImplementation(commitRejection)

  render(<MemoryRouter initialEntries={['/marks-management/marks-approval']}><MarksApproval /></MemoryRouter>)
  const reject = await screen.findByRole('button', { name: 'Reject', exact: true })
  await waitFor(() => expect(reject.disabled).toBe(false))
  fireEvent.click(reject)
  const dialog = within(screen.getByRole('alertdialog', { name: 'Reject Marks' }))
  const submit = dialog.getByRole('button', { name: 'Reject Marks' })
  expect(submit.disabled).toBe(true)
  fireEvent.change(dialog.getByRole('textbox', { name: /Rejection reason/i }), { target: { value: '  Verify the score.  ' } })
  fireEvent.click(submit)

  await screen.findByText('No submissions awaiting approval.')
  if (batch) {
    expect(approval.workflow).toHaveBeenCalledExactlyOnceWith('reject', {
      examId: 20, subjectId: 5, markIds, remarks: 'Verify the score.',
    })
    expect(approval.update).not.toHaveBeenCalled()
  } else {
    expect(approval.update).toHaveBeenCalledExactlyOnceWith(100, {
      status: 'REJECTED', remarks: 'Verify the score.', expectedVersion: 2,
    })
    expect(approval.workflow).not.toHaveBeenCalled()
  }
})

test.each([true, false])('review buttons stay visible when a decision is unavailable (own marks: %s)', async ownMarks => {
  fixture.scope.selectedCollegeId = 8
  fixture.scope.selectedAcademicYearId = 12
  fixture.exams = [{ examId: 20, collegeId: 8, academicYearId: 12 }]
  fixture.marks = [{
    markId: 90, collegeId: 8, examId: 20, examName: 'Mid-I', subjectId: 5, subjectName: 'Programming',
    studentId: 7, studentName: 'Asha Rao', maxMarks: 40, marksObtained: 38, workflowStatus: 'SUBMITTED', enteredBy: ownMarks ? 42 : 10,
  }]
  approval.enabled = true
  if (ownMarks) approval.role = 'HOD'
  fixture.edit = ownMarks
  window.sessionStorage.setItem('btech-user-id', '42')
  try {
    render(<MemoryRouter initialEntries={['/marks-management/marks-approval']}><MarksApproval /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /View Submission/ }))
    const details = within(screen.getByRole('dialog', { name: 'Submission Details' }))
    expect(await details.findByText(ownMarks ? /Another authorized reviewer/ : /needs Marks Management edit access/)).toBeTruthy()
    for (const name of ['Approve', 'Reject']) {
      const button = details.getByRole('button', { name, exact: true })
      expect(button.disabled).toBe(true)
      expect(button.closest('footer')).toBeTruthy()
    }
  } finally {
    window.sessionStorage.removeItem('btech-user-id')
  }
})

test('section entry waits for the roster and scheduled marks maximum', async () => {
  render(<MemoryRouter><MarksEntry /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Add Marks' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Add Marks Assessment' }))
  fireEvent.click(dialog.getByRole('checkbox', { name: 'Enter marks for a section' }))
  expect(dialog.getByText(/select a section, examination and scheduled subject/i)).toBeTruthy()
  expect(dialog.getByRole('button', { name: 'Save Drafts' }).disabled).toBe(true)
  expect(dialog.getByRole('button', { name: 'Submit Section Marks' }).disabled).toBe(true)
})
