import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SectionManagement from './SectionManagement'

const data = vi.hoisted(() => ({
  sections: [],
  courses: [{ courseId: 10, collegeId: 1, courseName: 'B.Tech', courseCode: 'BTECH', status: 1 }, { courseId: 20, collegeId: 1, courseName: 'Other Course', courseCode: 'OTHER', status: 1 }],
  branches: [{ branchId: 7, courseId: 10, branchName: 'Computer Science', branchCode: 'CSE', status: 1 }, { branchId: 8, courseId: 20, branchName: 'Electronics', branchCode: 'ECE', status: 1 }],
  years: Array.from({ length: 4 }, (_, index) => ({ academicYearId: index + 1, academicYearName: `${2026 + index}-${2027 + index}`, status: index === 0 ? 'ACTIVE' : 'UPCOMING' })),
  semesters: Array.from({ length: 8 }, (_, index) => ({ semesterId: 101 + index, courseId: 10, branchId: 7, semesterNumber: index + 1, academicYearId: Math.floor(index / 2) + 1, academicYearName: `${2026 + Math.floor(index / 2)}-${2027 + Math.floor(index / 2)}`, status: 0 })),
  rooms: [{ id: 'room-1', roomNumber: 'R101', roomName: 'Main Room', capacity: 60, status: 'Available' }],
}))
vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))
vi.mock('../../layouts/DashboardLayout', () => ({ default: ({ children }) => <>{children}</> }))
vi.mock('../../components/ExportMenu', () => ({ default: () => null, PrintDetailsButton: () => null }))
vi.mock('../../components/SearchableSelect', () => ({
  ProjectSelect: props => <select {...props} />,
  default: ({ label, value, options, onChange, disabled }) => <select aria-label={label} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
    <option value="">Select</option>
    {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
  </select>,
}))
vi.mock('../../context/AcademicContext', async () => {
  const { createCollegeScope } = await import('../../utils/collegeScope.js')
  const scopeRecords = (rows, related) => createCollegeScope('1', related)(rows)
  return { useAcademic: () => ({ scopeRecords, selectedCollegeId: '1', selectedAcademicYearId: '1', selectedAcademicYear: { id: '1', name: '2026-2027' } }) }
})
vi.mock('../../api/apiEndpoints', () => ({
  courseApi: { getAll: vi.fn(async () => data.courses) },
  branchApi: { getAll: vi.fn(async () => data.branches) },
  academicYearApi: { getAll: vi.fn(async () => data.years) },
  sectionApi: { getAll: vi.fn(async () => data.sections), getById: vi.fn(async id => data.sections.find(row => String(row.sectionId) === String(id))), summary: vi.fn(async () => null), create: vi.fn(async payload => ({ ...payload, id: 500 })) },
  sectionAssignmentApi: { list: vi.fn(async () => []), listBySection: vi.fn(async () => []) },
  sectionAllocationApi: {
    previewAutoAllocate: vi.fn(async () => ({
      collegeId: 1, academicYearId: 1, academicYearName: '2026-2027', courseId: 10, courseName: 'B.Tech',
      branchId: 7, branchCode: 'CSE', branchName: 'Computer Science', branchIntake: 2, totalApprovedStudents: 2,
      alreadyAllocatedStudents: 0, eligibleUnassignedCount: 2, isIntakeComplete: true, sortBy: 'surname',
      rollPrefix: '26CSE', canExecute: true, blockingReason: null,
      sections: [{ sectionId: 5, sectionName: 'Section A', capacity: 60, previouslyAssigned: 0, proposedAssignments: 2, remainingSeatsAfter: 58 }],
      allocations: [
        { studentId: 1, studentName: 'Ravi Kumar', surname: 'Kumar', targetSectionId: 5, targetSectionName: 'Section A', proposedRollNumber: '26CSE001', loginId: '26CSE001', initialPasswordPolicy: 'Same as Roll Number (change on first login)' },
        { studentId: 2, studentName: 'Asha Reddy', surname: 'Reddy', targetSectionId: 5, targetSectionName: 'Section A', proposedRollNumber: '26CSE002', loginId: '26CSE002', initialPasswordPolicy: 'Same as Roll Number (change on first login)' },
      ],
    })),
    autoAllocate: vi.fn(async () => ({ allocatedCount: 2 })),
  },
  studentAdmissionApi: {}, studentProfilesApi: {},
}))
vi.mock('../../auth/collegeApi', () => ({ getSemesters: vi.fn(async () => ({ data: { data: data.semesters } })) }))
vi.mock('../../services/facultyService', () => ({ default: { list: vi.fn(async () => []) }, normalizeFaculty: item => item }))
vi.mock('../../services/studentService', () => ({ default: {} }))
vi.mock('../../services/roomService', async (importOriginal) => ({ ...await importOriginal(), default: { getRooms: vi.fn(async () => data.rooms), allocateRoom: vi.fn(async () => {}) } }))
afterEach(cleanup)
beforeEach(() => {
  vi.clearAllMocks()
  data.sections = []
  data.rooms = [{ id: 'room-1', roomNumber: 'R101', roomName: 'Main Room', capacity: 60, status: 'Available' }]
})
import { academicYearApi, sectionApi } from '../../api/apiEndpoints'
import roomService from '../../services/roomService'

it('shows only saved semesters for the selected academic year', async () => {
  render(<MemoryRouter><SectionManagement mode="form" /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Add Section' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Course' }), { target: { value: '10' } })
  const branchSelect = screen.getByRole('combobox', { name: 'Branch' })
  expect(within(branchSelect).getByRole('option', { name: 'Computer Science' })).toBeTruthy()
  expect(within(branchSelect).queryByRole('option', { name: 'Electronics' })).toBeNull()
  expect(branchSelect.disabled).toBe(false)
  fireEvent.change(branchSelect, { target: { value: '7' } })
  expect(screen.getByRole('combobox', { name: 'Course' }).value).toBe('10')
  const semesterSelect = screen.getByRole('combobox', { name: 'Semester' })
  await waitFor(() => expect(within(semesterSelect).getByRole('option', { name: 'Semester 1' }).disabled).toBe(false))
  for (let number = 1; number <= 2; number += 1) {
    const option = within(semesterSelect).getByRole('option', { name: `Semester ${number}`, exact: true })
    expect(option.value).toBe(String(100 + number))
    expect(option.disabled).toBe(false)
  }
  expect(screen.queryByRole('option', { name: 'Semester 8', exact: true })).toBeNull()
})

it('rechecks the academic year before posting and preserves section details when it becomes inactive', async () => {
  render(<MemoryRouter><SectionManagement mode="form" /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Add Section' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Course' }), { target: { value: '10' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Branch' }), { target: { value: '7' } })
  const semesterSelect = screen.getByRole('combobox', { name: 'Semester' })
  await waitFor(() => expect(within(semesterSelect).getByRole('option', { name: 'Semester 1', exact: true }).disabled).toBe(false))
  fireEvent.change(semesterSelect, { target: { value: '101' } })
  fireEvent.change(screen.getByLabelText(/Capacity/), { target: { value: '30' } })
  fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'Active' } })
  fireEvent.change(screen.getByLabelText(/Room \/ Classroom/), { target: { value: 'R101' } })
  academicYearApi.getAll.mockResolvedValueOnce(data.years.map(year => ({ ...year, backendStatus: 0, status: 'INACTIVE' })))
  fireEvent.click(screen.getByRole('button', { name: 'Create Section' }))
  await screen.findByText(/The selected academic year is missing or inactive/)
  expect(sectionApi.create).not.toHaveBeenCalled()
  expect(screen.getByRole('combobox', { name: 'Academic year' })).toBeTruthy()
})

it('saves the active year and allocates the room selected by its full path', async () => {
  roomService.getRooms.mockResolvedValueOnce(data.rooms.map(room => ({ ...room, buildingBlock: 'Main Academic Block', floor: 'Ground Floor' })))
  render(<MemoryRouter><SectionManagement mode="form" /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Add Section' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Course' }), { target: { value: '10' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Branch' }), { target: { value: '7' } })
  const semesterSelect = screen.getByRole('combobox', { name: 'Semester' })
  await waitFor(() => expect(within(semesterSelect).getByRole('option', { name: 'Semester 1', exact: true }).disabled).toBe(false))
  fireEvent.change(semesterSelect, { target: { value: '101' } })
  fireEvent.change(screen.getByLabelText(/Capacity/), { target: { value: '30' } })
  fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'Active' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Academic block' }), { target: { value: 'Main Academic Block' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Room floor' }), { target: { value: 'Ground Floor' } })
  fireEvent.change(screen.getByLabelText(/Room \/ Classroom/), { target: { value: 'Main Academic Block / Ground Floor / R101' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create Section' }))
  await waitFor(() => expect(sectionApi.create).toHaveBeenCalledWith(expect.objectContaining({ academicYearId: '1', academicYear: '2026-2027', semesterId: '101' })))
  await waitFor(() => expect(roomService.allocateRoom).toHaveBeenCalledWith('room-1', expect.any(String), 500))
})

it('shows an immediate room conflict and blocks section creation until another room is selected', async () => {
  data.rooms = [
    { id: 'room-1', roomNumber: 'R101', roomName: 'Main Room', capacity: 60, status: 'Available' },
    { id: 'room-2', roomNumber: 'R102', roomName: 'Second Room', capacity: 60, status: 'Available' },
  ]
  data.sections = [{
    sectionId: 5, sectionName: 'Section A', sectionCode: 'CSE-S1-A', collegeId: 1,
    courseId: 10, branchId: 7, semesterId: 101, academicYearId: 1,
    capacity: 30, room: 'R101', status: 1,
  }]
  render(<MemoryRouter><SectionManagement mode="form" /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Add Section' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Course' }), { target: { value: '10' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Branch' }), { target: { value: '7' } })
  const semesterSelect = screen.getByRole('combobox', { name: 'Semester' })
  await waitFor(() => expect(within(semesterSelect).getByRole('option', { name: 'Semester 1', exact: true }).disabled).toBe(false))
  fireEvent.change(semesterSelect, { target: { value: '101' } })
  fireEvent.change(screen.getByLabelText(/Capacity/), { target: { value: '30' } })
  fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'Active' } })
  const roomSelect = screen.getByRole('combobox', { name: 'Room / classroom' })
  fireEvent.change(roomSelect, { target: { value: 'R101' } })
  expect(screen.getByText('This room is already assigned to another section. Please select a different room.')).toBeTruthy()
  expect(roomSelect.closest('.section-field').classList.contains('invalid')).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Create Section' }))
  expect(sectionApi.create).not.toHaveBeenCalled()

  fireEvent.change(roomSelect, { target: { value: 'R102' } })
  expect(screen.queryByText('This room is already assigned to another section. Please select a different room.')).toBeNull()
  expect(roomSelect.closest('.section-field').classList.contains('invalid')).toBe(false)
})

it('does not offer an inactive academic year for a new section', async () => {
  academicYearApi.getAll.mockResolvedValueOnce(data.years.map(year => ({ ...year, backendStatus: 0, status: 'INACTIVE' })))
  render(<MemoryRouter><SectionManagement mode="form" /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Add Section' })
  const field = screen.getByRole('combobox', { name: 'Academic year' })
  expect(field.value).toBe('')
  expect(screen.getByText(/No active academic year is configured/)).toBeTruthy()
})

it('opens the assignment dialog directly from the compact directory action', async () => {
  data.sections = [{ sectionId:5, sectionName:'Section Alpha', sectionCode:'CSE-A', collegeId:1, courseId:10, branchId:7, semesterId:101, academicYearId:1, capacity:30, status:1 }]
  render(<MemoryRouter><SectionManagement /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name:'Assign Students to Section Alpha' }))
  const allocation = await screen.findByRole('dialog', { name:'Assign teacher or student' })
  expect(within(allocation).getByRole('button', { name:/Assign Teacher/ })).toBeTruthy()
  fireEvent(allocation, new Event('cancel', { cancelable:true }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('enables Add Section when the room service returns an available room without a collegeId', async () => {
  data.rooms = [{ id: 'room-api-1', roomNumber: 'LH-101', roomName: 'Lecture Hall 101', capacity: 60, status: 'Available' }]
  render(<MemoryRouter><SectionManagement /></MemoryRouter>)
  expect(await screen.findByRole('link', { name: /Add Section/ })).toBeTruthy()
})

it('previews and executes intake batch section and roll number auto-allocation', async () => {
  data.sections = [{ sectionId: 5, sectionName: 'Section A', sectionCode: 'CSE-A', collegeId: 1, courseId: 10, branchId: 7, semesterId: 101, academicYearId: 1, capacity: 60, status: 1 }]
  render(<MemoryRouter><SectionManagement /></MemoryRouter>)
  const trigger = await screen.findByRole('button', { name: /Auto-Allocate & Roll Nos/i })
  await waitFor(() => expect(trigger.disabled).toBe(false))
  fireEvent.click(trigger)
  const dialog = await screen.findByRole('dialog', { name: 'Auto-Allocate Sections & Roll Numbers' })
  await within(dialog).findByText('26CSE001')
  expect(within(dialog).getByText('26CSE002')).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: /Allocate 2 Student\(s\)/i }))
  const { sectionAllocationApi } = await import('../../api/apiEndpoints')
  await waitFor(() => expect(sectionAllocationApi.autoAllocate).toHaveBeenCalledTimes(1))
})

it('keeps the saved room selected when another section has the same name', async () => {
  const section = { sectionId: 29, sectionName: 'Section A', sectionCode: 'CSE-S1-A', collegeId: 1, courseId: 10, branchId: 7, semesterId: 266, academicYearId: 1, capacity: 30, status: 1 }
  data.sections = [{ ...section, room: 'BLOCK-101' }, { ...section, sectionId: 30, room: 'BLOCK-102' }]
  data.rooms = [{ id: 21, roomNumber: 'BLOCK-101', buildingBlock: 'Main Block', floor: 'Ground Floor', sectionId: 29, assignedSection: 'Section A', capacity: 60, status: 'Allocated' }]
  render(<MemoryRouter initialEntries={['/section-management/29/edit']}>
    <Routes><Route path="/section-management/:id/edit" element={<SectionManagement mode="edit" />} /></Routes>
  </MemoryRouter>)
  const semester = await screen.findByRole('textbox', { name: 'Semester' })
  expect(semester.readOnly).toBe(true)
  expect(semester.value).toContain('Semester ID 266')
  expect(screen.getByRole('combobox', { name: 'Room / classroom' }).value).toBe('Main Block / Ground Floor / BLOCK-101')
  expect(screen.queryByText(/already assigned to another section/)).toBeNull()
})