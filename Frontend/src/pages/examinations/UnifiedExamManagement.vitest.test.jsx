import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import UnifiedExamManagement from './UnifiedExamManagement'
import { call, list } from '../../services/scopedModulesService'
import { showSuccess } from '../../utils/toast'

vi.mock('../../layouts/DashboardLayout', () => ({ default: ({ children }) => <>{children}</> }))
vi.mock('../../components/PageHeader', () => ({ default: ({ title, subtitle, primaryAction }) => <header><h1>{title}</h1><p>{subtitle}</p>{primaryAction}</header> }))
vi.mock('../../components/ViewDialog', () => ({ default: ({ title, subtitle, children, footerContent, onClose, role = 'dialog', maxWidth }) => <section role={role} aria-label={title} style={{ maxWidth }}><header><h2>{title}</h2><p>{subtitle}</p><button type="button" aria-label="Close details" onClick={onClose}>Close</button></header><div>{children}</div>{footerContent && <footer>{footerContent}</footer>}</section> }))
vi.mock('../../context/AcademicContext', () => {
  const academic = { selectedCollegeId: 8, selectedAcademicYearId: 1, currentAcademicYear: { id: 1, name: '2026–27', collegeId: 8, isCurrent: true }, academicYears: [], loading: false }
  return { useAcademic: () => academic }
})
vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))
vi.mock('../../services/examinationWorkspaceService', () => ({ predefinedExamTypes: ['Mid Term Examination', 'Others'], ensureExamTypeId: vi.fn(async () => 9) }))
vi.mock('../../utils/toast', () => ({ showSuccess: vi.fn() }))
vi.mock('../../services/scopedModulesService', async importOriginal => {
  const actual = await importOriginal()
  return { ...actual, call: vi.fn(), list: vi.fn() }
})

const lookups = {
  courses: [{ id: 2, name: 'BTech', durationYears: 4 }],
  branches: [{ id: 3, courseId: 2, name: 'Computer Science' }],
  semesters: [{ id: 4, courseId: 2, branchId: 3, semesterNumber: 1, yearNumber: 1, name: 'Semester 1' }],
  sections: [],
  subjects: [{ id: 5, courseId: 2, branchId: 3, semesterId: 4, name: 'Data Structures', code: 'CS101' }],
  classrooms: [],
  academicYears: [{ id: 1, name: '2026–27' }],
}

beforeEach(() => {
  call.mockImplementation(async (path, options = {}) => {
    if (path === 'exams/lookups') return { data: options.query?.semesterId
      ? { subjects: lookups.subjects }
      : { ...lookups, subjects: [{ id: 99, name: 'Outside this semester' }] } }
    if (path === 'faculty') return []
    if (path === 'exams' && options.method === 'POST') return { data: { examId: 100 } }
    if (path === 'exams/100/schedules' && options.method === 'POST') return { data: { examScheduleId: 501 } }
    return { data: [] }
  })
  list.mockImplementation(async path => {
    if (path === 'exam-types') return []
    if (path === 'exams') return []
    if (path === 'exam-schedules/hall-allocations') return []
    if (path.endsWith('/schedules')) return []
    return []
  })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

test('confirms examination deletion, supports retry, and returns to the last valid page', async () => {
  const exam = { examId: 9, examName: 'English Examination', examCode: 'ENG-9', branchName: 'Chemistry', semesterName: 'Semester 1', status: true }
  let examinations = [
    ...Array.from({ length: 8 }, (_, index) => ({ examId: index + 1, examName: `Examination ${index + 1}` })),
    exam,
  ]
  list.mockImplementation(async path => path === 'exams' ? examinations : [])
  let rejectDeletion
  let finishDeletion
  call.mockImplementation(async (path, options) => {
    if (path !== 'exams/9' || options?.method !== 'DELETE') return { data: [] }
    if (!rejectDeletion) return new Promise((_, reject) => { rejectDeletion = reject })
    return new Promise(resolve => {
      finishDeletion = () => {
        examinations = examinations.filter(row => row.examId !== exam.examId)
        resolve({ success: true })
      }
    })
  })
  const deleteCalls = () => call.mock.calls.filter(([path, options]) => path === 'exams/9' && options?.method === 'DELETE')
  render(<UnifiedExamManagement />)
  await screen.findByText('Examination 1')
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  const openDelete = () => fireEvent.click(screen.getByRole('button', { name: 'Delete examination English Examination' }))
  const confirmation = () => within(screen.getByRole('alertdialog', { name: 'Delete examination?' }))
  openDelete()
  expect(confirmation().getByText('ENG-9')).toBeTruthy()
  expect(confirmation().getByText('Chemistry')).toBeTruthy()
  fireEvent.click(confirmation().getByRole('button', { name: 'Keep examination' }))
  expect(deleteCalls()).toHaveLength(0)

  openDelete()
  fireEvent.click(confirmation().getByRole('button', { name: 'Delete examination' }))
  const busyButton = confirmation().getByRole('button', { name: 'Deleting…' })
  expect(busyButton.disabled).toBe(true)
  expect(confirmation().getByRole('button', { name: 'Keep examination' }).disabled).toBe(true)
  fireEvent.click(busyButton)
  expect(deleteCalls()).toEqual([['exams/9', { method: 'DELETE', query: { collegeId: 8 } }]])
  rejectDeletion(new Error('The server could not delete this examination.'))
  expect((await confirmation().findByRole('alert')).textContent).toContain('The server could not delete this examination.')
  expect(screen.getByText('English Examination', { selector: 'td strong' })).toBeTruthy()

  fireEvent.click(confirmation().getByRole('button', { name: 'Delete examination' }))
  finishDeletion()
  await screen.findByText('English Examination was deleted.')
  await screen.findByText('Showing 1–8 of 8 examinations')
  await waitFor(() => expect(screen.queryByRole('alertdialog', { name: 'Delete examination?' })).toBeNull())
  expect(screen.queryByRole('button', { name: 'Delete examination English Examination' })).toBeNull()
  expect(deleteCalls()).toHaveLength(2)
})

test('offers only the current year of the selected college', async () => {
  call.mockImplementation(async (path, options = {}) => {
    if (path === 'exams/lookups') return { data: { ...lookups, academicYears: [{ id: 1, name: '2026–27' }, { id: 2, name: '2027–28' }, { id: 3, name: 'Other college year' }] } }
    return { data: [] }
  })
  render(<UnifiedExamManagement />)
  await screen.findByRole('heading', { name: 'All Examinations' })
  fireEvent.click(screen.getByRole('button', { name: 'Create Examination' }))
  const year = within(screen.getByRole('dialog', { name: 'Create Examination' })).getByLabelText(/Academic Year/)
  expect(year.value).toBe('1')
  expect(within(year).getAllByRole('option')).toHaveLength(1)
  expect(within(year).getByRole('option', { name: '2026–27' }).value).toBe('1')
})

test('shows only the allocation status in the table cell', async () => {
  const exams = [
    { examId: 10, examName: 'Lab External', sessions: [{ examScheduleId: 50, enrolledStudentCount: 2 }] },
    { examId: 11, examName: 'Lab Exam', sessions: [{ examScheduleId: 51, enrolledStudentCount: 3 }] },
    { examId: 12, examName: 'Midterm', sessions: [
      { examScheduleId: 52, enrolledStudentCount: 2 },
      { examScheduleId: 53, enrolledStudentCount: 2 },
      { examScheduleId: 54, enrolledStudentCount: 4, statusValue: 0 },
    ] },
    { examId: 13, examName: 'Organic Chemistry', sessions: [{ examScheduleId: 55 }] },
    { examId: 14, examName: 'Empty Cohort', sessions: [{ examScheduleId: 56, enrolledStudentCount: 0 }] },
  ]
  const allocations = [
    { examScheduleId: 50, allocatedStudents: 2 },
    { examScheduleId: 51, allocatedStudents: 2 },
    { examScheduleId: 51, allocatedStudents: 1, status: '0' },
    { examScheduleId: 52, allocatedStudents: 4 },
    { examScheduleId: 53, allocatedStudents: 1 },
    { examScheduleId: 55, allocatedStudents: 2 },
    { examScheduleId: 56, allocatedStudents: 1, status: '0' },
  ].map(row => ({ classroomCapacity: 60, ...row }))
  list.mockImplementation(async path => {
    if (path === 'exams') return exams
    if (path === 'exam-schedules/hall-allocations') return allocations
    return exams.find(exam => path === `exams/${exam.examId}/schedules`)?.sessions ?? []
  })

  render(<UnifiedExamManagement />)

  await screen.findByRole('row', { name: /Lab External/ })
  for (const exam of exams) {
    const row = screen.getByRole('row', { name: new RegExp(exam.examName) })
    expect(row.querySelector('[data-label="Room Allocation"]').textContent)
      .toBe(exam.examId === 14 ? 'Not Allocated' : 'Room Allocated')
  }
})

test('allocates, edits, and removes a room from the compact allocation dialog', async () => {
  const session = { examScheduleId: 50, subjectName: 'English', examDate: '2026-12-15', startTime: '10:00:00', endTime: '12:00:00', enrolledStudentCount: 30 }
  const blocked = { ...session, examScheduleId: 59, examHallAllocationId: 99, classroomId: 91, status: true }
  let saved = []
  call.mockImplementation(async (path, options = {}) => {
    if (path === 'exams/lookups') return { data: { ...lookups, classrooms: [
      { id: 90, name: 'Science Hall', buildingBlock: 'Science Block', capacity: 60 },
      { id: 91, name: 'Lecture Hall', buildingBlock: 'Science Block', capacity: 50 },
    ] } }
    if (path === 'exam-schedules/hall-allocations' && options.method === 'POST') {
      saved = [{ ...session, ...options.body, examHallAllocationId: 100, classroomName: 'Science Hall', classroomCapacity: 60 }]
    }
    if (path === 'exam-schedules/hall-allocations/100' && options.method === 'PUT') saved = [{ ...saved[0], ...options.body }]
    if (path === 'exam-schedules/hall-allocations/100' && options.method === 'DELETE') saved = []
    return { data: [] }
  })
  list.mockImplementation(async path => {
    if (path === 'exams') return [{ examId: 10, examName: 'English Examination', examCode: 'ENG-1' }]
    if (path === 'exams/10/schedules') return [session]
    if (path === 'exam-schedules/hall-allocations') return [blocked, ...saved]
    if (path === 'exam-schedules/examinations/10/hall-allocations') return saved
    return []
  })

  render(<UnifiedExamManagement />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Allocate rooms' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Allocate rooms' }))
  const dialog = screen.getByRole('dialog', { name: 'Allocate Examination Rooms' })
  const form = within(dialog)
  expect(dialog.style.maxWidth).toBe('720px')
  expect(form.getByLabelText('Subject session').value).toBe('50')
  expect(form.queryByLabelText('Room Capacity')).toBeNull()
  expect(form.getByText('1 unavailable')).toBeTruthy()
  expect(form.queryByRole('option', { name: /Lecture Hall/ })).toBeNull()
  await form.findByText('No rooms allocated yet.')

  const room = form.getByLabelText('Room / Hall')
  fireEvent.change(room, { target: { value: '90' } })
  const students = form.getByLabelText('Number of Students')
  expect(students.max).toBe('60')
  fireEvent.change(students, { target: { value: '30' } })
  fireEvent.click(form.getByRole('button', { name: 'Allocate Room' }))
  await screen.findByText('Room Allocated', { exact: true })
  fireEvent.click(await form.findByRole('button', { name: 'Edit Science Hall allocation' }))
  expect(students.value).toBe('30')
  expect(room.value).toBe('90')
  expect(document.activeElement).toBe(room)
  fireEvent.change(students, { target: { value: '28' } })
  fireEvent.click(form.getByRole('button', { name: 'Update Allocation' }))
  await form.findByText('28 of 30 seats assigned')

  fireEvent.click(await form.findByRole('button', { name: 'Remove Science Hall allocation' }))
  const warning = within(screen.getByRole('alertdialog', { name: 'Remove room allocation?' }))
  fireEvent.click(warning.getByRole('button', { name: 'Keep allocation' }))
  expect(call).not.toHaveBeenCalledWith('exam-schedules/hall-allocations/100', expect.objectContaining({ method: 'DELETE' }))
  fireEvent.click(form.getByRole('button', { name: 'Remove Science Hall allocation' }))
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove allocation' }))
  expect(await form.findByText('No rooms allocated yet.')).toBeTruthy()
  await screen.findByText('Not Allocated', { exact: true })
})

test('shows all and only the years in the saved course duration, even with sparse semester setup', async () => {
  call.mockImplementation(async path => {
    if (path === 'courses/20') return { data: { courseId: 20, durationYears: 4 } }
    if (path !== 'exams/lookups') return { data: [] }
    return { data: {
      ...lookups,
      courses: [{ id: 2, name: 'BSc', durationYears: 3 }, { id: 20, name: 'Engineering' }],
      branches: [...lookups.branches, { id: 30, courseId: 2, name: 'Electronics' }, { id: 31, courseId: 20, name: 'Mechanical' }],
      semesters: [
        ...lookups.semesters,
        { id: 7, courseId: 2, branchId: 3, semesterNumber: 3, yearNumber: 3, name: 'Semester 3' },
        { id: 8, courseId: 2, branchId: 3, semesterNumber: 7, yearNumber: 4, name: 'Outdated semester' },
        { id: 9, courseId: 20, branchId: 31, semesterNumber: 3, name: 'Mechanical semester' },
      ],
    } }
  })
  render(<UnifiedExamManagement />)
  await screen.findByRole('heading', { name: 'All Examinations' })
  fireEvent.click(screen.getByRole('button', { name: 'Create Examination' }))
  const form = within(screen.getByRole('dialog', { name: 'Create Examination' }))
  const course = form.getByLabelText(/Course/)
  const department = form.getByLabelText(/Department/)
  const year = form.getByLabelText('Year')
  const semester = form.getByLabelText(/Semester/)
  const change = (field, value) => fireEvent.change(field, { target: { value } })
  const options = field => [...field.options].slice(1).map(option => option.textContent)

  expect(year.disabled).toBe(true)
  change(course, '2')
  expect(year.disabled).toBe(true)
  change(department, '3')
  expect(options(year)).toEqual(['1st Year', '2nd Year', '3rd Year'])
  change(semester, '4')
  change(year, '3')
  expect(semester.value).toBe('')
  expect(options(semester)).toEqual(['Semester 3'])

  change(department, '30')
  expect(year.value).toBe('')
  expect(options(year)).toEqual(['1st Year', '2nd Year', '3rd Year'])
  expect(options(semester)).toEqual([])
  change(course, '20')
  expect(year.disabled).toBe(true)
  change(department, '31')
  await waitFor(() => expect(options(year)).toEqual(['1st Year', '2nd Year', '3rd Year', '4th Year']))
  expect(year.value).toBe('')
})

test('shows each section once from the selected academic scope', async () => {
  call.mockImplementation(async (path, options = {}) => {
    if (path === 'exams/lookups' && options.query?.semesterId && options.query?.includeSubjects === false) return { data: { sections: [{ id: 10, name: 'Section A' }, { id: 11, name: ' A ' }, { id: 12, name: 'Section B' }] } }
    if (path === 'exams/lookups') return { data: lookups }
    return { data: [] }
  })
  render(<UnifiedExamManagement />)
  await screen.findByRole('heading', { name: 'All Examinations' })
  fireEvent.click(screen.getByRole('button', { name: 'Create Examination' }))
  const form = screen.getByRole('dialog', { name: 'Create Examination' })
  fireEvent.change(within(form).getByLabelText(/Course/), { target: { value: '2' } })
  fireEvent.change(within(form).getByLabelText(/Department/), { target: { value: '3' } })
  fireEvent.change(within(form).getByLabelText(/Semester/), { target: { value: '4' } })
  const section = within(form).getByLabelText('Section')
  await within(section).findByRole('option', { name: 'Section A' })
  expect(within(section).getAllByRole('option', { name: 'Section A' })).toHaveLength(1)
  expect(within(section).getAllByRole('option', { name: 'Section B' })).toHaveLength(1)
  expect(call).toHaveBeenCalledWith('exams/lookups', expect.objectContaining({ query: { collegeId: 8, academicYearId: '1', courseId: '2', branchId: '3', semesterId: '4', includeSubjects: false } }))
})

test('shows the form in a modal and only creates after confirmation', async () => {
  render(<UnifiedExamManagement />)
  await screen.findByRole('heading', { name: 'All Examinations' })
  expect(screen.queryByLabelText('Examination Name')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Create Examination' }))
  const formDialog = screen.getByRole('dialog', { name: 'Create Examination' })
  expect(within(formDialog).getByText('Examination Information')).toBeTruthy()
  expect(within(formDialog).getByText('Academic Information')).toBeTruthy()
  const course = within(formDialog).getByLabelText(/Course/)
  const department = within(formDialog).getByLabelText(/Department/)
  expect(course.compareDocumentPosition(department) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(department.disabled).toBe(true)
  expect(within(formDialog).getByText('Examination Schedule')).toBeTruthy()
  expect(within(formDialog).getByText('Allocate Subjects & Set Timetable')).toBeTruthy()

  fireEvent.click(within(formDialog).getByRole('button', { name: 'Create Examination' }))
  expect(await within(formDialog).findByText('Enter an examination name.')).toBeTruthy()
  expect(call).not.toHaveBeenCalledWith('exams', expect.objectContaining({ method: 'POST' }))

  fireEvent.change(within(formDialog).getByLabelText(/Examination Name/), { target: { value: 'Mid Term 2026' } })
  fireEvent.change(within(formDialog).getByLabelText(/Academic Year/), { target: { value: '1' } })
  fireEvent.change(within(formDialog).getByLabelText(/Examination Type/), { target: { value: '__predefined__:Mid Term Examination' } })
  fireEvent.change(within(formDialog).getByLabelText(/Course/), { target: { value: '2' } })
  expect(department.disabled).toBe(false)
  fireEvent.change(within(formDialog).getByLabelText(/Department/), { target: { value: '3' } })
  fireEvent.change(within(formDialog).getByLabelText(/Semester/), { target: { value: '4' } })
  fireEvent.change(within(formDialog).getByLabelText(/Examination Start Date/), { target: { value: '2026-12-01' } })
  fireEvent.change(within(formDialog).getByLabelText(/Examination End Date/), { target: { value: '2026-12-10' } })
  fireEvent.click(within(formDialog).getByRole('button', { name: 'Add Subject' }))

  const subjectDialog = screen.getByRole('dialog', { name: 'Subject & Timetable' })
  await within(subjectDialog).findByRole('option', { name: 'Data Structures' })
  expect(within(subjectDialog).queryByRole('option', { name: 'Outside this semester' })).toBeNull()
  expect(call).toHaveBeenCalledWith('exams/lookups', expect.objectContaining({
    query: { collegeId: 8, academicYearId: '1', courseId: '2', branchId: '3', semesterId: '4' },
  }))
  fireEvent.change(within(subjectDialog).getByLabelText(/Subject Name/), { target: { value: '5' } })
  fireEvent.change(within(subjectDialog).getByLabelText(/Exam Date/), { target: { value: '2026-12-03' } })
  fireEvent.change(within(subjectDialog).getByLabelText(/Start Time/), { target: { value: '09:00' } })
  fireEvent.change(within(subjectDialog).getByLabelText(/End Time/), { target: { value: '12:00' } })
  fireEvent.click(within(subjectDialog).getByRole('button', { name: 'Save Subject' }))

  fireEvent.click(within(formDialog).getByRole('button', { name: 'Create Examination' }))
  const confirmation = await screen.findByRole('dialog', { name: 'Confirm Examination Creation' })
  expect(within(confirmation).getByText('Mid Term 2026')).toBeTruthy()
  expect(within(confirmation).getByText('2026–27')).toBeTruthy()
  expect(within(confirmation).getByText('1', { selector: 'dd' })).toBeTruthy()
  expect(call).not.toHaveBeenCalledWith('exams', expect.objectContaining({ method: 'POST' }))

  fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm & Create' }))
  await waitFor(() => expect(call).toHaveBeenCalledWith('exams', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ examName: 'Mid Term 2026', academicYearId: 1, examTypeId: 9 }) })))
  expect(call.mock.calls.filter(([path, options]) => path === 'exams' && options.method === 'POST')).toHaveLength(1)
  expect(call).toHaveBeenCalledWith('exams/100/schedules', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ subjectId: 5, examDate: '2026-12-03', startTime: '09:00', endTime: '12:00' }) }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Create Examination' })).toBeNull())
  expect(screen.getByRole('heading', { name: 'All Examinations' })).toBeTruthy()
  expect(showSuccess).toHaveBeenCalledWith('Examination created successfully')
})

test('searches, applies and clears directory filters, exports, and paginates real rows', async () => {
  const exams = Array.from({ length: 9 }, (_, index) => ({
    examId: index + 1,
    examName: `Engineering Exam ${index + 1}`,
    examCode: `ENG-${index + 1}`,
    academicYearId: 1,
    examTypeId: index === 0 ? 51 : 50,
    branchName: 'Computer Science',
    semesterName: 'Semester 1',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    status: 'Scheduled',
  }))
  list.mockImplementation(async path => {
    if (path === 'exam-types') return [{ examTypeId: 50, name: 'Mid Term Examination' }]
    if (path === 'exams') return exams
    return []
  })

  render(<UnifiedExamManagement />)
  await screen.findByText('Engineering Exam 1')
  expect(screen.queryByText('Engineering Exam 9')).toBeNull()
  fireEvent.change(screen.getByLabelText('Search examinations'), { target: { value: 'Engineering Exam 2' } })
  expect(screen.getByText('Engineering Exam 2')).toBeTruthy()
  expect(screen.queryByText('Engineering Exam 3')).toBeNull()
  fireEvent.change(screen.getByLabelText('Search examinations'), { target: { value: '' } })

  fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
  fireEvent.change(screen.getByLabelText('Examination Type'), { target: { value: '50' } })
  fireEvent.change(screen.getByLabelText('Academic Year'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'scheduled' } })
  fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
  expect(screen.getByRole('button', { name: /Filters3 filters applied/ })).toBeTruthy()
  expect(screen.getByText('8 records')).toBeTruthy()
  expect(screen.queryByText('Engineering Exam 1')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
  expect(screen.getByLabelText('Search examinations').value).toBe('')
  fireEvent.click(screen.getByRole('button', { name: 'Export Examinations' }))
  expect(screen.getByRole('button', { name: 'Download CSV' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByText('Engineering Exam 9')).toBeTruthy()
})

test('shows the failed endpoint and a retry action instead of an empty list', async () => {
  const requestError = Object.assign(new Error('The examination service is unavailable.'), { requestPath: '/api/v1/exams', status: 503, backendMessage: 'The examination service is unavailable.' })
  let examRequestCount = 0
  list.mockImplementation(async path => {
    if (path === 'exams') {
      examRequestCount += 1
      if (examRequestCount === 1) throw requestError
      await new Promise(resolve => setTimeout(resolve, 40))
    }
    return []
  })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})

  render(<UnifiedExamManagement />)
  expect(await screen.findByText('Unable to load examinations')).toBeTruthy()
  expect(screen.getByText("We couldn't fetch examination records. Please try again.")).toBeTruthy()
  expect(screen.queryByText(/\/api\/v1\/exams|service is unavailable|database|SQL/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  expect(screen.queryByText('No matching examinations')).toBeNull()
  expect(log).toHaveBeenCalledWith('[Exam Management] Data request failed', expect.objectContaining({ requestPath: '/api/v1/exams', collegeId: 8, academicYearId: 1 }))
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  const retryingButton = await screen.findByRole('button', { name: 'Retrying…' })
  expect(retryingButton.disabled).toBe(true)
  expect(await screen.findByText('No matching examinations')).toBeTruthy()
  log.mockRestore()
})


test('a denied faculty lookup does not discard fetched examinations', async () => {
  list.mockImplementation(async path => path === 'exams' ? [{examId:7,examName:'Saved examination',academicYearId:1,status:true}] : []);
  const original = call.getMockImplementation();
  call.mockImplementation(async (path, options) => { if (path === 'faculty') throw Object.assign(new Error('Forbidden'),{status:403,requestPath:'/api/v1/faculty'}); return original(path,options) });
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  render(<UnifiedExamManagement/>);
  expect(await screen.findByText('Saved examination')).toBeTruthy();
  expect(await screen.findByText(/Faculty directory. Saved examinations remain available/)).toBeTruthy();
  expect(screen.queryByText('Unable to load examinations')).toBeNull();
  expect(screen.getByRole('button',{name:'Retry related information'})).toBeTruthy();
  log.mockRestore();
});
