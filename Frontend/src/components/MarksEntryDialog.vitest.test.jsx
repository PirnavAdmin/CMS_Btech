import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MarksApproval, MarksEntry } from '../pages/examinations/marks-management/MarksManagement'
const fixture=vi.hoisted(()=>({edit:true,marks:[],exams:[],scope:{academicYears:[],courses:[],branches:[],semesters:[],sections:[]}}))
vi.mock('../layouts/DashboardLayout',()=>({default:({children})=>children}))
vi.mock('../auth/ScreenAccess',()=>({useScreenAccess:()=>({canAction:()=>fixture.edit})}))
vi.mock('../context/AcademicContext',()=>({useAcademic:()=>fixture.scope}))
vi.mock('../components/ExportMenu',()=>({default:()=>null}))
vi.mock('../services/facultyService',()=>({default:{list:async()=>[]}}))
vi.mock('../services/studentService',()=>({default:{getAllProfiles:async()=>[]}}))
vi.mock('../services/subjectService',()=>({default:{getSubjects:async()=>[]}}))
vi.mock('../auth/collegeApi',()=>({fetchExams:async()=>({items:[]}),fetchExamTypes:async()=>({items:[]})}))
vi.mock('../api/apiEndpoints', async original => ({
  ...await original(),
  marksApi: {
    list: async () => fixture.marks,
    get: async id => fixture.marks.find(mark => String(mark.markId) === String(id)),
    approvalHistory: async () => [],
    pendingApprovals: async () => [],
    summaryReport: async () => ({}),
  },
  subjectApi: { list: async () => [] },
  facultySubjectAllocationApi: { getAll: async () => [] },
  facultyApi: { getAll: async () => [] },
  sectionAssignmentApi: { listBySection: async () => [] },
}))
vi.mock('../services/scopedModulesService', async original => ({ ...await original(), list: async path => path === 'exams' ? fixture.exams : [] }))
afterEach(cleanup)
beforeEach(()=>{fixture.edit=true;fixture.marks=[];fixture.exams=[];fixture.scope.sections=[];delete fixture.scope.selectedCollegeId;delete fixture.scope.selectedAcademicYearId})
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
  fireEvent.click(within(row).getByRole('button', { name: 'View Submission' }))
  expect(await screen.findByText('Asha Rao')).toBeTruthy()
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
