import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import UnifiedExamManagement from './UnifiedExamManagement'
import { call, list } from '../../services/scopedModulesService'
import { sectionAssignmentApi } from '../../api/apiEndpoints'
import { showSuccess } from '../../utils/toast'

const accessMocks = vi.hoisted(() => ({
  canAction: vi.fn(() => true),
  isPortalPreview: vi.fn(() => false),
}))
const semesterMocks = vi.hoisted(() => ({ getSemesters: vi.fn(async () => []) }))

vi.mock('../../layouts/DashboardLayout', () => ({ default: ({ children }) => <>{children}</> }))
vi.mock('../../components/PageHeader', () => ({ default: ({ title, subtitle, primaryAction, compactSummary }) => <header><h1>{title}</h1><p>{subtitle}</p>{compactSummary}{primaryAction}</header> }))
vi.mock('../../components/ViewDialog', () => ({ default: ({ title, subtitle, children, footerContent, onClose, maxWidth, role = 'dialog' }) => <section role={role} aria-label={title} style={{ maxWidth }}><header><h2>{title}</h2><p>{subtitle}</p><button type="button" aria-label="Close details" onClick={onClose}>Close</button></header><div>{children}</div>{footerContent && <footer>{footerContent}</footer>}</section> }))
vi.mock('../../context/AcademicContext', () => {
  const academic = { selectedCollegeId: 8, selectedAcademicYearId: 1, currentAcademicYear: { id: 1, name: '2026–27', collegeId: 8, isCurrent: true }, academicYears: [], loading: false }
  return { useAcademic: () => academic }
})
vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: accessMocks.canAction }) }))
vi.mock('../../auth/portalPreview.js', () => ({ isPortalPreview: accessMocks.isPortalPreview }))
vi.mock('../../services/examinationWorkspaceService', () => ({ predefinedExamTypes: ['Mid Term Examination', 'Others'], ensureExamTypeId: vi.fn(async () => 9) }))
vi.mock('../../services/academicService', () => ({ default: { getSemesters: semesterMocks.getSemesters } }))
vi.mock('../../utils/toast', () => ({ showSuccess: vi.fn() }))
vi.mock('../../services/scopedModulesService', async importOriginal => {
  const actual = await importOriginal()
  return { ...actual, call: vi.fn(), list: vi.fn() }
})
vi.mock('../../api/apiEndpoints', () => ({ sectionAssignmentApi: { listBySection: vi.fn() } }))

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
  accessMocks.canAction.mockReset().mockReturnValue(true)
  accessMocks.isPortalPreview.mockReset().mockReturnValue(false)
  semesterMocks.getSemesters.mockReset().mockResolvedValue([])
  sectionAssignmentApi.listBySection.mockReset().mockResolvedValue([])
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

test('filters saved schedules and keeps day/week navigation aligned to the selected date', async () => {
  list.mockImplementation(async path => {
    if (path === 'exam-types') return []
    if (path === 'exams') return [{ examId: 10, examName: 'Spring Assessments', examCode: 'SPR-26', status: 'Active' }]
    if (path === 'exams/10/schedules') return [
      { scheduleId: 101, examId: 10, subjectName: 'Algorithms', subjectCode: 'CS201', sectionName: 'A', sectionId: 70, examDate: '2026-03-16', startTime: '09:00', endTime: '10:00', classroomId: 4, roomName: 'Hall North', status: 'Published', instructions: 'Faculty: Alice Rao' },
      { scheduleId: 102, examId: 10, subjectName: 'Computer Networks', subjectCode: 'CS302', sectionName: 'A', sectionId: 70, examDate: '2026-03-17', startTime: '11:00', endTime: '12:00', classroomId: 5, roomName: 'Hall South', status: 'Scheduled', instructions: 'Faculty: Dev Patel' },
    ]
    return []
  })

  render(<UnifiedExamManagement embedded />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Schedule & calendar' }))
  const dateInput = screen.getByLabelText('Schedule date')
  fireEvent.change(dateInput, { target: { value: '2026-03-16' } })
  expect(await screen.findByText('Algorithms')).toBeTruthy()
  expect(screen.getByText('Computer Networks')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'List' }))
  expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true')
  expect(within(screen.getByRole('table')).getByText('Hall North')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Calendar' }))

  fireEvent.change(screen.getByLabelText('Search scheduled sessions'), { target: { value: '  aLgOrItHmS  ' } })
  expect(screen.getByText('Algorithms')).toBeTruthy()
  expect(screen.queryByText('Computer Networks')).toBeNull()

  fireEvent.change(screen.getByLabelText('Search scheduled sessions'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Filter schedule by status'), { target: { value: 'Published' } })
  fireEvent.change(screen.getByLabelText('Filter schedule by hall'), { target: { value: '4' } })
  expect(screen.getByText('Algorithms')).toBeTruthy()
  expect(screen.queryByText('Computer Networks')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Day view' }))
  expect(screen.getByText('Algorithms')).toBeTruthy()
  expect(screen.queryByText('Computer Networks')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
  expect(screen.getByText(/17 Mar, 2026/)).toBeTruthy()
  expect(screen.queryByText('Algorithms')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Week view' }))
  fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
  expect(screen.getByText(/23 Mar, 2026/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getByLabelText('Search scheduled sessions').value).toBe('')
  expect(screen.getByLabelText('Filter schedule by status').value).toBe('all')
  expect(screen.getByLabelText('Filter schedule by hall').value).toBe('all')
  const now = new Date()
  expect(dateInput.value).toBe(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`)
})

test('validates roster counts from the existing section assignment API without inventing seat maps', async () => {
  list.mockImplementation(async path => {
    if (path === 'exam-types') return []
    if (path === 'exams') return [{ examId: 10, examName: 'Spring Assessments', examCode: 'SPR-26', status: 'Active' }]
    if (path === 'exams/10/schedules') return [
      { scheduleId: 101, examId: 10, subjectName: 'Algorithms', sectionName: 'Section A', sectionId: 70, examDate: '2026-03-16', startTime: '09:00', endTime: '10:00' },
    ]
    return []
  })
  sectionAssignmentApi.listBySection.mockResolvedValue([{ studentId: 1 }, { studentId: 2 }])

  render(<UnifiedExamManagement embedded />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Student seating' }))
  expect(await screen.findByText('Students assigned to section')).toBeTruthy()
  expect(screen.getByText('Students assigned to section').parentElement.querySelector('dd').textContent).toBe('2')
  expect(screen.getByText('Students counted in hall allocations').parentElement.querySelector('dd').textContent).toBe('0')
  expect(screen.getByText(/not student-to-seat assignments/)).toBeTruthy()
  expect(sectionAssignmentApi.listBySection).toHaveBeenCalledWith(70)
})

test('keeps schedule API failures distinct from an empty schedule', async () => {
  list.mockImplementation(async path => {
    if (path === 'exam-types') return []
    if (path === 'exams') return [{ examId: 10, examName: 'Spring Assessments', examCode: 'SPR-26', status: 'Active' }]
    if (path === 'exams/10/schedules') throw new Error('Schedule service unavailable')
    return []
  })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(<UnifiedExamManagement embedded />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Schedule & calendar' }))
  expect(await screen.findByText('Schedule data unavailable', { selector: 'strong' })).toBeTruthy()
  expect(screen.queryByText('No scheduled sessions in this period')).toBeNull()
  expect(screen.getByRole('button', { name: 'Retry schedule data' })).toBeTruthy()
  log.mockRestore()
})

test('shows a real empty state when the schedule API succeeds without schedule records', async () => {
  list.mockImplementation(async path => {
    if (path === 'exam-types') return []
    if (path === 'exams') return [{ examId: 10, examName: 'Spring Assessments', examCode: 'SPR-26', status: 'Active' }]
    return []
  })
  render(<UnifiedExamManagement embedded />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Schedule & calendar' }))
  expect(await screen.findByText('No scheduled sessions in this period')).toBeTruthy()
  expect(screen.queryByText('Schedule data unavailable', { selector: 'strong' })).toBeNull()
})

test('blocks hall submissions that exceed room capacity or conflict with an invigilator', async () => {
  const exams = [
    { examId: 10, examName: 'Spring Assessments', examCode: 'SPR-26', status: 'Active', sectionId: 70 },
    { examId: 11, examName: 'Other Assessment', examCode: 'OTH-26', status: 'Active', sectionId: 71 },
  ]
  const conflictingAllocation = {
    examHallAllocationId: 900,
    examScheduleId: 201,
    classroomId: 5,
    allocatedStudents: 1,
    invigilatorFacultyId: 7,
    status: true,
    examDate: '2026-03-16',
    startTime: '09:30',
    endTime: '10:30',
  }
  call.mockImplementation(async path => {
    if (path === 'exams/lookups') return { data: { ...lookups, classrooms: [
      { classroomId: 4, roomName: 'Small Hall', capacity: 1, buildingBlock: 'A' },
      { classroomId: 5, roomName: 'Other Hall', capacity: 10, buildingBlock: 'A' },
    ] } }
    if (path === 'faculty') return [{ facultyId: 7, fullName: 'Invigilator One' }]
    return { data: [] }
  })
  list.mockImplementation(async path => {
    if (path === 'exam-types') return []
    if (path === 'exams') return exams
    if (path === 'exams/10/schedules') return [
      { scheduleId: 101, examId: 10, subjectName: 'Algorithms', subjectCode: 'CS201', sectionId: 70, examDate: '2026-03-16', startTime: '09:00', endTime: '10:00' },
    ]
    if (path === 'exams/11/schedules') return [
      { scheduleId: 201, examId: 11, subjectName: 'Networks', subjectCode: 'CS302', sectionId: 71, examDate: '2026-03-16', startTime: '09:30', endTime: '10:30' },
    ]
    if (path === 'exam-schedules/hall-allocations') return [conflictingAllocation]
    return []
  })
  sectionAssignmentApi.listBySection.mockResolvedValue([{ studentId: 1 }, { studentId: 2 }])

  render(<UnifiedExamManagement embedded />)
  const allocateButtons = await screen.findAllByRole('button', { name: 'Allocate rooms' })
  fireEvent.click(allocateButtons[0])
  const dialog = await screen.findByRole('dialog', { name: 'Allocate Examination Rooms' })
  fireEvent.change(within(dialog).getByLabelText('Select Subject'), { target: { value: '101' } })
  await waitFor(() => expect(sectionAssignmentApi.listBySection).toHaveBeenCalledWith(70))
  fireEvent.change(within(dialog).getByLabelText(/Room \/ Hall/), { target: { value: '4' } })
  fireEvent.change(within(dialog).getByLabelText('Number of Students'), { target: { value: '2' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Allocate Room' }))
  expect(await within(dialog).findByText('The selected room capacity is insufficient.')).toBeTruthy()

  fireEvent.change(within(dialog).getByLabelText('Number of Students'), { target: { value: '1' } })
  fireEvent.change(within(dialog).getByLabelText('Invigilator'), { target: { value: '7' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Allocate Room' }))
  expect(await within(dialog).findByText(/invigilator has an overlapping assignment/)).toBeTruthy()
  expect(call).not.toHaveBeenCalledWith('exam-schedules/hall-allocations', expect.objectContaining({ method: 'POST' }))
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
      .toBe(exam.examId === 14 ? 'Not Allocated' : exam.examId === 12 ? 'Partially Allocated' : 'Room Allocated')
  }
})

test('allocates, edits, and removes a room from the compact allocation dialog', async () => {
  const session = { examScheduleId: 50, sectionId: 70, subjectName: 'English', examDate: '2026-12-15', startTime: '10:00:00', endTime: '12:00:00', enrolledStudentCount: 30 }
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
  sectionAssignmentApi.listBySection.mockResolvedValue(Array.from({ length: 30 }, (_, index) => ({ studentId: index + 1 })))

  render(<UnifiedExamManagement />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Allocate rooms' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Allocate rooms' }))
  const dialog = screen.getByRole('dialog', { name: 'Allocate Examination Rooms' })
  const form = within(dialog)
  expect(dialog.style.maxWidth).toBe('720px')
  expect(form.getByLabelText('Select Subject').value).toBe('50')
  expect(form.getByLabelText('Room Capacity')).toBeTruthy()
  expect(dialog.textContent).toContain('Lecture Hall')
  expect(form.queryByRole('option', { name: /Lecture Hall/ })).toBeNull()
  await form.findByText('No rooms allocated for this examination yet.')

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
  await waitFor(() => expect(form.getByText(/Allocated students for this subject:/).textContent).toContain('28'))

  fireEvent.click(await form.findByRole('button', { name: 'Remove Science Hall allocation' }))
  const warning = within(screen.getByRole('alertdialog', { name: 'Remove room allocation?' }))
  fireEvent.click(warning.getByRole('button', { name: 'Keep allocation' }))
  expect(call).not.toHaveBeenCalledWith('exam-schedules/hall-allocations/100', expect.objectContaining({ method: 'DELETE' }))
  fireEvent.click(form.getByRole('button', { name: 'Remove Science Hall allocation' }))
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove allocation' }))
  expect(await form.findByText('No rooms allocated for this examination yet.')).toBeTruthy()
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
  expect(options(semester)).toEqual(['Semester 1', 'Semester 3'])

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

test('loads all eight saved BTech semesters when examination lookups omit them', async () => {
  const savedSemesters = Array.from({ length: 8 }, (_, index) => ({
    semesterId: 101 + index,
    semesterNumber: index + 1,
    semesterName: `Semester ${index + 1}`,
    courseId: 2,
    branchId: 3,
    yearNumber: Math.floor(index / 2) + 1,
  }))
  semesterMocks.getSemesters.mockResolvedValue(savedSemesters)
  call.mockImplementation(async path => path === 'exams/lookups'
    ? { data: { ...lookups, semesters: [] } }
    : { data: [] })

  render(<UnifiedExamManagement />)
  await screen.findByRole('heading', { name: 'All Examinations' })
  fireEvent.click(screen.getByRole('button', { name: 'Create Examination' }))
  const form = within(screen.getByRole('dialog', { name: 'Create Examination' }))
  fireEvent.change(form.getByLabelText(/Course/), { target: { value: '2' } })
  fireEvent.change(form.getByLabelText(/Department/), { target: { value: '3' } })
  fireEvent.change(form.getByLabelText('Year'), { target: { value: '3' } })

  const semester = form.getByLabelText(/Semester/)
  await waitFor(() => expect(semester.options).toHaveLength(9))
  expect([...semester.options].slice(1).map(option => option.textContent)).toEqual(savedSemesters.map(row => row.semesterName))
  fireEvent.change(semester, { target: { value: '108' } })
  expect(semester.value).toBe('108')
  expect(semesterMocks.getSemesters).toHaveBeenCalledWith(null, false)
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
  fireEvent.change(within(formDialog).getByLabelText('Examination Description'), { target: { value: 'Mid-semester assessment for BTech.' } })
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
  fireEvent.change(within(subjectDialog).getByLabelText('Instructions'), { target: { value: 'Bring college ID card.' } })
  fireEvent.click(within(subjectDialog).getByRole('button', { name: 'Save Subject' }))

  fireEvent.click(within(formDialog).getByRole('button', { name: 'Create Examination' }))
  const confirmation = await screen.findByRole('dialog', { name: 'Confirm Examination Creation' })
  expect(within(confirmation).getByText('Mid Term 2026')).toBeTruthy()
  expect(within(confirmation).getByText('2026–27')).toBeTruthy()
  expect(within(confirmation).getByText('1', { selector: 'dd' })).toBeTruthy()
  expect(call).not.toHaveBeenCalledWith('exams', expect.objectContaining({ method: 'POST' }))

  fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm & Create' }))
  await waitFor(() => expect(call).toHaveBeenCalledWith('exams', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ examName: 'Mid Term 2026', academicYearId: 1, examTypeId: 9, description: 'Mid-semester assessment for BTech.' }) })))
  expect(call.mock.calls.filter(([path, options]) => path === 'exams' && options.method === 'POST')).toHaveLength(1)
  expect(call).toHaveBeenCalledWith('exams/100/schedules', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ subjectId: 5, examDate: '2026-12-03', startTime: '09:00', endTime: '12:00', instructions: 'Instructions: Bring college ID card.' }) }))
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
    courseId: 2,
    branchId: 3,
    semesterId: 4,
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
  fireEvent.change(screen.getByLabelText('Filter by course'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Filter by department'), { target: { value: '3' } })
  fireEvent.change(screen.getByLabelText('Filter by semester'), { target: { value: '4' } })
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'scheduled' } })
  fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
  expect(screen.getByRole('button', { name: /Filters6 filters applied/ })).toBeTruthy()
  expect(screen.getByText('8 records')).toBeTruthy()
  expect(screen.queryByText('Engineering Exam 1')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
  expect(screen.getByLabelText('Search examinations').value).toBe('')
  fireEvent.click(screen.getByRole('button', { name: 'Export Examinations' }))
  expect(screen.getByRole('button', { name: 'Download CSV' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByText('Engineering Exam 9')).toBeTruthy()
})

test('summarizes real exam records and keeps draft status when editing', async () => {
  const shift = offset => {
    const date = new Date()
    date.setUTCDate(date.getUTCDate() + offset)
    return date.toISOString().slice(0, 10)
  }
  list.mockImplementation(async path => {
    if (path === 'exam-types') return [{ examTypeId: 50, name: 'Mid Term Examination' }]
    if (path === 'exams') return [
      { examId: 1, examName: 'Upcoming', examCode: 'UP-1', academicYearId: 1, courseId: 2, branchId: 3, semesterId: 4, examTypeId: 50, startDate: shift(2), endDate: shift(4), status: 'Active', statusValue: 1 },
      { examId: 2, examName: 'In progress', examCode: 'ON-1', academicYearId: 1, courseId: 2, branchId: 3, semesterId: 4, examTypeId: 50, startDate: shift(-1), endDate: shift(2), status: 'Active', statusValue: 1 },
      { examId: 3, examName: 'Finished', examCode: 'DONE-1', academicYearId: 1, courseId: 2, branchId: 3, semesterId: 4, examTypeId: 50, startDate: shift(-4), endDate: shift(-2), status: 'Active', statusValue: 1 },
      { examId: 4, examName: 'Saved draft', examCode: 'DRAFT-1', academicYearId: 1, courseId: 2, branchId: 3, semesterId: 4, examTypeId: 50, startDate: shift(2), endDate: shift(4), status: 'Inactive', statusValue: 0, description: 'Existing draft description' },
    ]
    return []
  })

  render(<UnifiedExamManagement />)
  await screen.findByText('Upcoming')
  const summary = screen.getByLabelText('Examination summary')
  for (const [label, value] of [['Total Examinations', '4'], ['Upcoming Examinations', '1'], ['Ongoing Examinations', '1'], ['Completed Examinations', '1'], ['Draft Examinations', '1']]) {
    const item = within(summary).getByText(label).closest('.compact-summary__item')
    expect(item.querySelector('strong').textContent).toBe(value)
  }
  expect(screen.getByText('Draft')).toBeTruthy()

  fireEvent.click(screen.getAllByRole('button', { name: 'Edit examination' })[3])
  const form = screen.getByRole('dialog', { name: 'Edit Examination' })
  expect(within(form).getByLabelText('Examination Description').value).toBe('Existing draft description')
  fireEvent.click(within(form).getByRole('button', { name: 'Save as Draft' }))
  await waitFor(() => expect(call).toHaveBeenCalledWith('exams/4', expect.objectContaining({ method: 'PUT', body: expect.objectContaining({ status: false, description: 'Existing draft description' }) })))
})

test('does not substitute demonstration examinations when the live endpoint is unavailable', async () => {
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
  expect((await screen.findAllByText('Records unavailable')).length).toBeGreaterThan(0)
  expect(screen.getByText('Examination records will appear here when the service is available.')).toBeTruthy()
  expect(screen.queryByRole('row', { name: /Winter Semester Examination 2026/ })).toBeNull()
  expect(screen.queryByText(/local demonstration records because the examination service is unavailable/)).toBeNull()
  expect(screen.queryByText(/\/api\/v1\/exams|database|SQL/)).toBeNull()
  expect(screen.getByText('Unable to load examinations')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  expect(log).toHaveBeenCalledWith('[Exam Management] Data request failed', expect.objectContaining({ requestPath: '/api/v1/exams', collegeId: 8, academicYearId: 1 }))
  log.mockRestore()
})

test('allows the development preview to inspect the form and enables local draft actions without admin grants', async () => {
  accessMocks.canAction.mockReturnValue(false)
  accessMocks.isPortalPreview.mockReturnValue(true)
  render(<UnifiedExamManagement embedded />)
  await screen.findByRole('heading', { name: 'All Examinations' })
  expect(screen.getByText(/Local demonstration workspace/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Create Examination' }))
  const formDialog = await screen.findByRole('dialog', { name: 'Create Examination' })
  expect(within(formDialog).getByRole('button', { name: 'Save as Draft' }).disabled).toBe(false)
  expect(within(formDialog).getByRole('button', { name: 'Create Examination' }).disabled).toBe(false)
  expect(screen.queryByText(/You do not have permission/)).toBeNull()
  expect(call).not.toHaveBeenCalledWith('exams', expect.objectContaining({ method: 'POST' }))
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
