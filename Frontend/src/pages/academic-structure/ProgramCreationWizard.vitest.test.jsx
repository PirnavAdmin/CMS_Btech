import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import catalog from '../../../../Backend/Configuration/programPreferences.json'
import ProgramCreationWizard from './ProgramCreationWizard'
import * as api from '../../auth/collegeApi'
import eventBus, { ERP_EVENTS } from '../../services/eventBus'
import { saveSemesterSchedules, validateSemesterSchedules, scheduleYear } from './programCreation'

vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))
vi.mock('../admin-management/AdminManagement', () => ({ DepartmentManagement: ({ onCreated }) => <div role="dialog" aria-label="Add Department"><button onClick={() => onCreated(2)}>Create Department</button></div> }))
vi.mock('../../auth/collegeApi', () => ({ createCourse: vi.fn(), updateCourse: vi.fn(), getCourses: vi.fn(), getProgramPreferences: vi.fn(), createBranch: vi.fn(), updateBranch: vi.fn(), getBranches: vi.fn(), createDepartment: vi.fn(), getDepartments: vi.fn(), getSemesters: vi.fn(), createSemester: vi.fn(), updateSemester: vi.fn() }))
let courses, branches, terms, complete
const years = [{ academicYearId: 5, academicYearName: '2026–2027', startDate: '2026-06-01', endDate: '2027-05-31' }]
beforeEach(() => {
  vi.clearAllMocks(); courses = []; branches = []; terms = []; complete = vi.fn()
  api.getProgramPreferences.mockResolvedValue({ data: { success: true, data: catalog } })
  api.getCourses.mockImplementation(async () => ({ data: courses }))
  api.getBranches.mockImplementation(async () => ({ data: branches }))
  api.getSemesters.mockImplementation(async () => ({ data: terms }))
  api.getDepartments.mockResolvedValue({ data: [{ departmentId: 2, departmentName: 'Engineering' }] })
  api.createCourse.mockImplementation(async data => { courses.push({ ...data, courseId: 10 }); return { data: courses[0] } })
  api.createBranch.mockImplementation(async data => { branches.push({ ...data, branchId: 100 + branches.length }); return { data: branches.at(-1) } })
  api.createSemester.mockImplementation(async data => { terms.push({ ...data, semesterId: 1000 + terms.length }); return { data: terms.at(-1) } })
  api.updateSemester.mockImplementation(async (id, data) => { terms = terms.map(row => row.semesterId === id ? { ...row, ...data } : row) })
})
afterEach(cleanup)
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const next = async legend => { fireEvent.click(screen.getByRole('button', { name: 'Save & Continue' })); await waitFor(() => expect(screen.getByText(legend, { selector: 'legend' })).toBeTruthy()) }
async function start() {
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', 'new')
  for (const [label, value] of [['New Program Name', 'B.Tech'], ['Program Code', 'BTECH'], ['Duration in Years', '1'], ['Total Semesters', '2'], ['Academic Level', 'Undergraduate'], ['Status', 'Active']]) change(label, value)
  await next('Department')
  change('Department', '__new')
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Add Department' })).getByRole('button'))
  await waitFor(() => expect(screen.getByLabelText('Department').value).toBe('2'))
}
async function addBranches() {
  await next('Branch')
  for (const code of ['CSE', 'EEE']) {
    change('Branch Name', code); change('Branch Code', code); change('Branch Status', 'Active')
    if (code === 'CSE') {
      fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
      expect(screen.getByRole('alert').textContent).toMatch(/valid whole number/)
    }
    change('Intake Capacity', code === 'CSE' ? '90' : '60')
    fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
  }
  await next('Semester Schedule')
}
test('department creation retains the same wizard, saved IDs, back navigation and multiple branches until final submit', async () => {
  await start()
  const dialog = screen.getByRole('dialog', { name: 'Add Program' })
  expect(screen.queryByRole('dialog', { name: 'Add Department' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByLabelText('New Program Name').value).toBe('B.Tech')
  await next('Department'); expect(screen.getByLabelText('Department').value).toBe('2')
  await addBranches()
  expect(screen.getByText('Intake Capacity: 90')).toBeTruthy()
  expect(screen.getByText('Intake Capacity: 60')).toBeTruthy()
  expect(screen.queryByLabelText('Academic Year')).toBeNull()
  expect(screen.queryByLabelText('Schedule Status')).toBeNull()
  expect(screen.getAllByLabelText('Status').every(input => input.readOnly && input.value === 'Schedule Not Configured')).toBe(true)
  const dates = screen.getAllByLabelText('Start Date'), ends = screen.getAllByLabelText('End Date')
  for (let i = 0; i < 4; i++) { fireEvent.change(dates[i], { target: { value: i % 2 ? '2026-10-01' : '2026-06-01' } }); fireEvent.change(ends[i], { target: { value: i % 2 ? '2027-03-01' : '2026-09-01' } }) }
  await next('Review & Submit')
  expect(screen.getByRole('dialog', { name: 'Add Program' })).toBe(dialog)
  expect(complete).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getAllByLabelText('Start Date')[0].value).toBe('2026-06-01')
  await next('Review & Submit')
  fireEvent.click(screen.getByRole('button', { name: 'Submit Program' }))
  await waitFor(() => expect(complete).toHaveBeenCalledTimes(1))
  expect(api.createCourse).toHaveBeenCalledTimes(1)
  expect(api.createBranch).toHaveBeenCalledTimes(2)
  expect(branches.map(row => row.intakeCapacity)).toEqual([90, 60])
  expect(terms).toHaveLength(4)
  expect(terms.every(row => row.academicYearId === 5 && row.startDate && row.endDate)).toBe(true)
})
test('partial semester failure retains entries and retries only missing records', async () => {
  await start(); await addBranches(); await next('Review & Submit')
  api.createSemester.mockImplementationOnce(async data => { terms.push({ ...data, semesterId: 1 }); return { data: terms[0] } }).mockRejectedValueOnce(new Error('Service unavailable'))
  fireEvent.click(screen.getByRole('button', { name: 'Submit Program' }))
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Service unavailable')
  expect(complete).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Submit Program' }))
  await waitFor(() => expect(complete).toHaveBeenCalledOnce())
  expect(api.createCourse).toHaveBeenCalledTimes(1)
  expect(api.createBranch).toHaveBeenCalledTimes(2)
  expect(branches.map(row => row.intakeCapacity)).toEqual([90, 60])
  expect(new Set(terms.map(row => row.branchId + ':' + row.semesterNumber)).size).toBe(4)
})
test('schedule validation rejects missing enabled dates, equal dates, overlap and calendar violations', () => {
  const term = { semesterNumber: 1, semesterName: 'Semester 1', academicYearId: 5, startDate: '', endDate: '', status: '1' }
  const validate = terms => validateSemesterSchedules([{ name: 'CSE', terms }], years)
  expect(validate([term])).toMatch(/both dates/)
  expect(validate([{ ...term, startDate: '2026-06-01', endDate: '2026-06-01' }])).toMatch(/after/)
  expect(validate([{ ...term, startDate: '2025-01-01', endDate: '2026-07-01' }])).toMatch(/academic year/)
  expect(validate([{ ...term, startDate: '2026-06-01', endDate: '2026-09-01' }, { ...term, semesterNumber: 2, startDate: '2026-08-01', endDate: '2027-02-01' }])).toMatch(/overlap/)
  expect(validate([{ ...term, status: '0' }])).toBe('')
})
test('saved schedules require confirmation and are not recreated', async () => {
  terms = [{ semesterId: 5, branchId: 1, courseId: 10, academicYearId: 5, semesterNumber: 1, semesterName: 'Semester 1', startDate: '2026-06-01', endDate: '2026-08-01', status: 0 }]
  const config = { courseId: 10, branches: [{ id: 1, terms: [{ ...terms[0], endDate: '2026-09-01' }] }], list: api.getSemesters, create: api.createSemester, update: api.updateSemester, assertScope: () => {}, confirmOverwrite: () => false }
  await expect(saveSemesterSchedules(config)).rejects.toThrow(/retained/)
  expect(api.updateSemester).not.toHaveBeenCalled()
  await saveSemesterSchedules({ ...config, confirmOverwrite: () => true })
  expect(api.updateSemester).toHaveBeenCalledTimes(1)
  expect(api.createSemester).not.toHaveBeenCalled()
})
test('the wizard can continue with the bundled catalog when the API endpoint is unavailable', async () => {
  api.getProgramPreferences.mockRejectedValueOnce(new Error('Request failed'))
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  expect(screen.getByRole('status').textContent).toMatch(/Loading program preferences/)
  expect(screen.getByRole('button', { name: 'Save & Continue' }).disabled).toBe(true)
  await screen.findByRole('group', { name: 'Degree' })
  expect(screen.getByRole('status').textContent).toMatch(/Using the catalog included/)
  expect(screen.getByRole('button', { name: 'Save & Continue' }).disabled).toBe(false)
  change('Program Name', 'preference:BTECH')
  await next('Department')
  expect(within(screen.getByLabelText('Department')).getByRole('option', { name: 'Computer Science and Engineering' })).toBeTruthy()
})

test('a stalled catalog request releases the wizard and keeps the chosen catalog when a late response arrives', async () => {
  let finishRequest
  api.getProgramPreferences.mockImplementationOnce(() => new Promise(resolve => { finishRequest = resolve }))
  vi.useFakeTimers()
  try {
    render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
    await act(async () => vi.advanceTimersByTimeAsync(5000))
    change('Program Name', 'preference:BTECH')
    await act(async () => finishRequest({ data: [{ label: 'Updated catalog', programs: [] }] }))
    expect(screen.getByLabelText('New Program Name').value).toBe('Bachelor of Technology')
    expect(screen.getByRole('group', { name: 'Engineering & Technology' })).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

test('JSON program preferences save the department, refresh academic data, and allow custom branches', async () => {
  const departments = [{ departmentId: 2, departmentName: 'Engineering', departmentCode: 'ENG' }]
  api.getDepartments.mockImplementation(async () => ({ data: departments }))
  api.createDepartment.mockImplementation(async data => {
    const row = { ...data, departmentId: 3 }
    departments.push(row)
    return { data: { data: row } }
  })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={departments} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  const dropdown = within(screen.getByLabelText('Program Name'))
  expect(dropdown.getAllByRole('group').map(group => group.label)).toEqual(['Degree', 'Engineering & Technology'])
  expect(within(dropdown.getByRole('group', { name: 'Degree' })).getByRole('option', { name: /B.Com/ })).toBeTruthy()
  expect(within(dropdown.getByRole('group', { name: 'Engineering & Technology' })).getByRole('option', { name: /B.Tech/ })).toBeTruthy()

  change('Program Name', 'preference:MCOM')
  expect(screen.getByLabelText('Academic Level').value).toBe('Postgraduate')
  await next('Department')
  expect(within(within(screen.getByLabelText('Department')).getByRole('group', { name: 'Preferred Departments' })).getAllByRole('option').map(option => option.textContent)).toEqual(['Commerce'])
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))

  change('Program Name', 'preference:BTECH')
  expect(screen.getByLabelText('New Program Name').value).toBe('Bachelor of Technology')
  expect(screen.getByLabelText('Duration in Years').value).toBe('4')
  expect(screen.getByLabelText('Total Semesters').value).toBe('8')
  await next('Department')
  const options = within(screen.getByLabelText('Department'))
  expect(options.getByRole('option', { name: 'Computer Science and Engineering' })).toBeTruthy()
  expect(options.queryByRole('option', { name: 'Commerce' })).toBeNull()
  expect(within(options.getByRole('group', { name: 'Other Saved Departments' })).getByRole('option', { name: 'Engineering' })).toBeTruthy()
  change('Department', 'CSE')
  expect(api.createDepartment).not.toHaveBeenCalled()
  expect(api.createCourse).not.toHaveBeenCalled()
  const refreshAcademicData = vi.fn()
  const unsubscribe = eventBus.subscribe(ERP_EVENTS.DEPARTMENT_SAVED, refreshAcademicData)
  const reloadWorkspace = vi.fn()
  const unsubscribeWorkspace = eventBus.subscribe(ERP_EVENTS.ACADEMIC_UPDATED, reloadWorkspace)
  const wizard = screen.getByRole('dialog', { name: 'Add Program' })
  try {
    await next('Branch')
    expect(refreshAcademicData).toHaveBeenCalledExactlyOnceWith({ collegeId: '7', departmentId: '3' })
    expect(reloadWorkspace).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Add Program' })).toBe(wizard)
  } finally {
    unsubscribe()
    unsubscribeWorkspace()
  }
  expect(api.createDepartment).toHaveBeenCalledExactlyOnceWith({
    collegeId: 7, departmentName: 'Computer Science and Engineering', departmentCode: 'CSE', departmentType: 'COURSE',
  })
  expect(api.createCourse).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    courseCode: 'BTECH', durationYears: 4, totalSemesters: 8, departmentId: 3,
  }))

  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  await next('Branch')
  expect(api.createDepartment).toHaveBeenCalledOnce()
  const branchOptions = within(screen.getByLabelText('Branch Name'))
  expect(branchOptions.getByRole('option', { name: 'CSE Artificial Intelligence and Machine Learning' })).toBeTruthy()
  expect(branchOptions.queryByRole('option', { name: 'Signals and Systems' })).toBeNull()
  expect(screen.getByLabelText('Branch Department').value).toBe('Computer Science and Engineering')
  change('Branch Name', 'CSE-AIML'); change('Intake Capacity', '90'); change('Branch Status', 'Active')
  fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
  change('Branch Name', '__new')
  change('New Branch Name', 'Cyber Security'); change('Branch Code', 'CSE-CYBER')
  change('Intake Capacity', '60'); change('Branch Status', 'Active')
  fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
  await next('Semester Schedule')
  expect(api.createBranch).toHaveBeenCalledTimes(2)
  expect(api.createBranch).toHaveBeenCalledWith(expect.objectContaining({
    courseId: 10, departmentId: 3, branchCode: 'CSE-AIML', intakeCapacity: 90,
  }))
  expect(api.createBranch).toHaveBeenCalledWith(expect.objectContaining({
    courseId: 10, departmentId: 3, branchCode: 'CSE-CYBER', branchName: 'Cyber Security', intakeCapacity: 60,
  }))
})

test('a preferred program accepts a custom department and custom branch', async () => {
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', 'preference:BTECH')
  await next('Department')
  change('Department', '__new')
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Add Department' })).getByRole('button', { name: 'Create Department' }))
  await waitFor(() => expect(screen.getByLabelText('Department').value).toBe('2'))
  await next('Branch')
  change('Branch Name', 'Robotics'); change('Branch Code', 'ROB')
  change('Intake Capacity', '60'); change('Branch Status', 'Active')
  fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
  await next('Semester Schedule')
  expect(api.createCourse).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ departmentId: 2 }))
  expect(api.createBranch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ departmentId: 2, branchCode: 'ROB' }))
})

test('a preferred department must appear in the directory before the program is saved', async () => {
  api.getDepartments.mockResolvedValue({ data: [] })
  api.createDepartment.mockResolvedValueOnce({ data: { data: { departmentId: 80 } } })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', 'preference:BCOM')
  await next('Department')
  change('Department', 'COM')
  fireEvent.click(screen.getByRole('button', { name: 'Save & Continue' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Commerce is missing from the Departments list/)
  expect(api.createCourse).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Department').value).toBe('COM')
})

test('a department with the same code and a different name is never used as the selected preference', async () => {
  api.getDepartments.mockResolvedValue({ data: [{ collegeId: 7, departmentId: 80, departmentCode: 'COM', departmentName: 'Communications' }] })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', 'preference:BCOM')
  await next('Department')
  change('Department', 'COM')
  fireEvent.click(screen.getByRole('button', { name: 'Save & Continue' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/COM is already used by Communications/)
  expect(api.createDepartment).not.toHaveBeenCalled()
  expect(api.createCourse).not.toHaveBeenCalled()
})

test('a saved catalog program reuses its department from the college, including a different code for the same name', async () => {
  const department = { departmentId: 2, collegeId: 7, departmentName: 'Civil Engineering', departmentCode: 'CVE' }
  courses = [{ courseId: 10, collegeId: 7, courseName: 'Bachelor of Technology', courseCode: 'BTECH', courseType: 'Undergraduate', durationYears: 4, totalSemesters: 8, departmentId: 2, status: 1 }]
  api.getDepartments.mockResolvedValue({ data: [department, { ...department, departmentId: 4, collegeId: 20, departmentCode: 'CE' }] })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={courses} departments={[department]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', '10')
  await next('Department')
  expect(screen.getByLabelText('Department').value).toBe('CE')
  await next('Branch')
  expect(screen.getByLabelText('Branch Department').value).toBe('Civil Engineering')
  expect(api.createDepartment).not.toHaveBeenCalled()
  expect(api.createCourse).not.toHaveBeenCalled()
  expect(api.updateCourse).not.toHaveBeenCalled()
})

test('a department saved before a lost response is reconciled before the program is created', async () => {
  const departments = []
  api.getDepartments.mockImplementation(async () => ({ data: departments }))
  api.createDepartment.mockImplementationOnce(async payload => {
    departments.push({ ...payload, departmentId: 8 })
    throw new Error('The connection was interrupted')
  })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={[]} departments={[]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', 'preference:BCOM')
  await next('Department')
  change('Department', 'COM')
  await next('Branch')
  expect(api.createDepartment).toHaveBeenCalledOnce()
  expect(api.createCourse).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ courseCode: 'BCOM', departmentId: 8 }))
  expect(within(screen.getByLabelText('Branch Name')).getByRole('option', { name: 'B.Com Computer Applications' })).toBeTruthy()
})

test('Commerce stays in the wizard on errors and opens Branch if the course was saved before the connection dropped', async () => {
  const department = { departmentId: 21, collegeId: 7, departmentCode: 'COM', departmentName: 'Commerce' }
  api.getDepartments.mockResolvedValue({ data: [department] })
  api.createCourse.mockRejectedValueOnce(new Error('The program could not be saved'))
    .mockImplementationOnce(async payload => {
      courses.push({ ...payload, courseId: 33 })
      throw new Error('The connection was interrupted')
    })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={courses} departments={[department]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', 'preference:BCOM')
  await next('Department')
  change('Department', 'COM')
  const wizard = screen.getByRole('dialog', { name: 'Add Program' })
  fireEvent.click(screen.getByRole('button', { name: 'Save & Continue' }))
  expect((await screen.findByRole('alert')).textContent).toBe('The program could not be saved')
  expect(screen.getByLabelText('Department').value).toBe('COM')
  await next('Branch')
  expect(screen.getByRole('dialog', { name: 'Add Program' })).toBe(wizard)
  expect(courses).toHaveLength(1)
  expect(within(screen.getByLabelText('Branch Name')).getByRole('option', { name: 'B.Com Computer Applications' })).toBeTruthy()
})

test('saved program and department dropdowns reuse their IDs without creating or modifying the program', async () => {
  courses = [{ courseId: 10, collegeId: 7, courseName: 'B.Tech', courseCode: 'ENG1', courseType: 'Undergraduate', durationYears: 1, totalSemesters: 2, departmentId: 2, status: 1 }]
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={courses} departments={[{ departmentId: 2, departmentName: 'Engineering' }, { departmentId: 3, departmentName: 'Other department' }]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', '10')
  expect(screen.getByLabelText('Program Code').value).toBe('ENG1')
  await next('Department')
  expect(screen.getByLabelText('Department').value).toBe('2')
  expect(within(screen.getByLabelText('Department')).getByRole('option', { name: 'Other department' })).toBeTruthy()
  await next('Branch')
  change('Branch Name', 'CSE'); change('Branch Code', 'CSE'); change('Branch Status', 'Active'); change('Intake Capacity', '90')
  fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
  await next('Semester Schedule')
  expect(api.createBranch).toHaveBeenCalledWith(expect.objectContaining({ courseId: 10, departmentId: 2 }))
  expect(api.createCourse).not.toHaveBeenCalled()
  expect(api.updateCourse).not.toHaveBeenCalled()
})
test('existing programs accept another department and new departments while preserving program identity and metadata', async () => {
  courses = [{ courseId: 10, collegeId: 7, departmentId: 2, courseName: 'B.Tech', courseCode: 'ENG1', courseType: 'Undergraduate', durationYears: 1, totalSemesters: 2, status: 1, description: 'Saved description', eligibility: 'Saved eligibility', courseShortName: 'BT' }]
  api.updateCourse.mockImplementation(async (id, payload) => { courses = courses.map(row => row.courseId === id ? { ...row, ...payload } : row); return { data: courses[0] } })
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={courses} departments={[{ departmentId: 2, departmentName: 'CSE' }, { departmentId: 3, departmentName: 'ECE' }]} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', '10'); await next('Department')
  expect(within(screen.getByLabelText('Department')).getByRole('option', { name: '+ Add New Department' })).toBeTruthy()
  change('Department', '3'); await next('Branch')
  expect(api.updateCourse).toHaveBeenCalledWith(10, expect.objectContaining({ departmentId: null, courseCode: 'ENG1', description: 'Saved description', eligibility: 'Saved eligibility', courseShortName: 'BT' }))
  change('Branch Name', 'Electronics'); change('Branch Code', 'ECE'); change('Branch Status', 'Active'); change('Intake Capacity', '90')
  fireEvent.click(screen.getByRole('button', { name: 'Add Branch' }))
  await next('Semester Schedule')
  expect(api.createBranch).toHaveBeenCalledWith(expect.objectContaining({ courseId: 10, departmentId: 3 }))
  expect(api.createCourse).not.toHaveBeenCalled()
  await next('Review & Submit')
  fireEvent.click(screen.getByRole('button', { name: 'Submit Program' }))
  await waitFor(() => expect(complete).toHaveBeenCalledOnce())
  expect(terms.every(row => row.courseId === 10 && row.branchId === 100)).toBe(true)
})
test('year mapping uses saved calendar dates, then selected context, and never invents a year', () => {
  const calendars = [...years, { academicYearId: 6, startDate: '2027-06-01', endDate: '2028-05-31' }]
  expect(scheduleYear({ startDate: '2027-07-01', endDate: '2027-12-01' }, calendars, 5)).toBe('6')
  expect(scheduleYear({}, calendars, 5)).toBe('5')
  expect(scheduleYear({}, calendars)).toBe('')
})
test('submission completes with one scheduled semester and remaining semesters left blank', async () => {
  await start(); await addBranches()
  fireEvent.change(screen.getAllByLabelText('Start Date')[0], { target: { value: '2026-11-11' } })
  fireEvent.change(screen.getAllByLabelText('End Date')[0], { target: { value: '2027-03-11' } })
  await next('Review & Submit')
  fireEvent.click(screen.getByRole('button', { name: 'Submit Program' }))
  await waitFor(() => expect(complete).toHaveBeenCalledOnce())
  expect(terms).toHaveLength(4)
  expect(terms.filter(row => !row.startDate && !row.endDate)).toHaveLength(3)
  expect(api.getSemesters.mock.calls.length).toBeLessThanOrEqual(5)
})
test('idempotent POST returning an unscheduled definition is updated using its saved ID', async () => {
  const term = { semesterNumber: 1, yearNumber: 1, semesterName: 'Semester 1', academicYearId: 5, startDate: '2026-11-11', endDate: '2027-03-11', status: '1' }
  api.createSemester.mockImplementationOnce(async data => {
    const existing = { ...data, semesterId: 91, startDate: null, endDate: null, status: 0 }
    terms.push(existing)
    return { data: { data: existing } }
  })
  await saveSemesterSchedules({ courseId: 10, branches: [{ id: 100, terms: [term] }], list: api.getSemesters, create: api.createSemester, update: api.updateSemester, assertScope: () => {}, confirmOverwrite: () => true })
  expect(api.createSemester).toHaveBeenCalledOnce()
  expect(api.updateSemester).toHaveBeenCalledWith(91, expect.objectContaining({ startDate: term.startDate, endDate: term.endDate, status: 1 }))
  expect(terms).toHaveLength(1)
})
test('verification accepts equivalent API status and field casing while preserving date checks', async () => {
  const term = { semesterNumber: 1, semesterName: 'Semester 1', academicYearId: 5, startDate: '2026-11-11', endDate: '2027-03-11', status: '1' }
  const list = vi.fn(async () => ({ data: [{ SemesterId: 91, CourseId: 10, BranchId: 100, AcademicYearId: 5, SemesterNumber: 1, SemesterName: 'Semester 1 ', StartDate: '2026-11-11T00:00:00', EndDate: '2027-03-11T00:00:00', Status: true }] }))
  await saveSemesterSchedules({ courseId: 10, branches: [{ id: 100, terms: [term] }], list, create: api.createSemester, update: api.updateSemester, assertScope: () => {}, confirmOverwrite: () => true })
  expect(api.createSemester).not.toHaveBeenCalled()
  expect(api.updateSemester).not.toHaveBeenCalled()
})

test('program and branch department selectors only offer Course Departments', async () => {
  const departments = [
    { departmentId: 2, departmentName: 'Engineering', departmentType: 'COURSE' },
    { departmentId: 3, departmentName: 'Administration', departmentType: 'NON_COURSE' },
  ]
  courses = [{ courseId: 10, collegeId: 7, courseName: 'B.Tech', courseCode: 'ENG1', courseType: 'Undergraduate', durationYears: 1, totalSemesters: 2, departmentId: 2, status: 1 }]
  render(<ProgramCreationWizard collegeId="7" currentCollege={{ current: '7' }} courses={courses} departments={departments} academicYears={years} onClose={vi.fn()} onComplete={complete} />)
  await screen.findByRole('group', { name: 'Degree' })
  change('Program Name', '10')
  await next('Department')
  const options = () => screen.getAllByRole('option').map(option => option.textContent)
  expect(options()).toContain('Engineering')
  expect(options()).not.toContain('Administration')
  await next('Branch')
  expect(options()).toContain('Engineering')
  expect(options()).not.toContain('Administration')
})
