import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import StudentAdmission from './StudentAdmission'
import { admissionFeePlanApi, studentAdmissionApi } from '../../../api/apiEndpoints'

const fixture = vi.hoisted(() => {
  const years = [
    { collegeId: 9, academicYearId: 11, academicYearName: 'Current session', startDate: '2026-06-01', status: 'Active' },
    { collegeId: 9, academicYearId: 12, academicYearName: 'Next session', startDate: '2027-06-01', status: 'Active' },
  ]
  const courses = [
    { collegeId: 9, courseId: 21, courseName: 'Chemistry', durationYears: 3 },
    { collegeId: 9, courseId: 22, courseName: 'Management', durationYears: 2 },
    { collegeId: 9, courseId: 23, courseName: 'Unconfigured', totalSemesters: 8 },
    { collegeId: 8, courseId: 24, courseName: 'Other college programme', durationYears: 4 },
  ]
  const branches = [{ collegeId: 9, courseId: 21, branchId: 31, branchName: 'Chemistry branch' }]
  const semesters = [{ collegeId: 9, academicYearId: 11, courseId: 21, branchId: 31, semesterId: 41, semesterName: 'Semester 1', status: 1 }]
  return {
    years, courses, branches, semesters,
    college: { collegeId: 9, collegeName: 'Test college' },
    draft: {
      admissionId: 51, admissionStatus: 'Draft', firstName: 'Test', gender: 'Female', dateOfBirth: '2006-01-01',
      collegeId: 9, academicYearId: 11, courseId: 21, branchId: 31, semesterId: 41, batch: '2026-2030',
      admissionQuota: 'Management', studentCategory: 'General',
    },
  }
})

vi.mock('../../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))
vi.mock('../../../context/AcademicContext', () => ({
  useAcademic: () => ({ selectedCollegeId: 9, selectedCollege: fixture.college, selectedAcademicYearId: 11, selectedAcademicYear: fixture.years[0] }),
}))
vi.mock('../../../auth/collegeApi', () => ({
  getColleges: async () => [fixture.college],
  getSemesters: async () => fixture.semesters,
}))
vi.mock('../../../api/apiEndpoints', async original => ({
  ...await original(),
  lookupIndianPincode: async () => ({ state: "Karnataka" }),
  academicYearApi: { getAll: async () => fixture.years, getById: async () => null },
  courseApi: { getAll: async () => fixture.courses },
  branchApi: { getAll: async () => fixture.branches, getByCourse: async () => fixture.branches },
  departmentApi: { getAll: async () => [] },
  facilityFeePlanApi: { list: async () => [] },
  studentAdmissionApi: { checkEmail: vi.fn(), getById: vi.fn(), update: vi.fn(async () => ({})) },
  studentAcademicDetailsApi: { get: async () => null, update: async () => null },
  studentPreviousEducationApi: { get: async () => null, update: async () => null },
  studentFeeApi: { getSummary: async () => null, getStructure: async () => null },
  admissionFeePlanApi: { getMatching: vi.fn(async () => []) },
}))
vi.mock('../../../components/SearchableSelect', () => ({
  default: () => null,
  ProjectSelect: props => <select {...props} />,
}))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  HTMLElement.prototype.scrollTo = vi.fn()
  window.scrollTo = vi.fn()
  studentAdmissionApi.checkEmail.mockResolvedValue({ available: true })
  studentAdmissionApi.getById.mockResolvedValue(fixture.draft)
  admissionFeePlanApi.getMatching.mockResolvedValue([])
})
afterEach(cleanup)

function mountWizard(step) {
  render(<MemoryRouter initialEntries={[{ pathname: '/student-management/admissions/51/edit', state: { admissionWizard: { admissionId: '51', step } } }]}>
    <Routes><Route path="/student-management/admissions/:id/edit" element={<StudentAdmission />} /></Routes>
  </MemoryRouter>)
}

const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const batchInput = () => screen.getByLabelText(/^Batch/)

test('starts a new admission with a blank date of birth', async () => {
  render(<MemoryRouter initialEntries={['/student-management/admissions/new']}>
    <Routes><Route path="/student-management/admissions/new" element={<StudentAdmission />} /></Routes>
  </MemoryRouter>)
  const dateOfBirth = await screen.findByLabelText(/^Date of Birth/)
  expect(dateOfBirth.value).toBe('')
  fireEvent.change(dateOfBirth, { target: { value: '2006-01-01' } })
  expect(dateOfBirth.value).toBe('2006-01-01')
})

test('loads the date of birth already saved in an admission draft', async () => {
  mountWizard(0)
  await waitFor(() => expect(screen.getByLabelText(/^Date of Birth/).value).toBe(fixture.draft.dateOfBirth))
})

test('repairs a draft batch and updates it when the programme or academic year changes', async () => {
  mountWizard(1)
  await waitFor(() => expect(batchInput().value).toBe('2026-2029'))
  expect(screen.queryByRole('option', { name: /Other college programme/ })).toBeNull()
  change(/^Program \(Course\)/, '22')
  expect(batchInput().value).toBe('2026-2028')
  change(/^Academic Year/, '12')
  expect(batchInput().value).toBe('2027-2029')
  change(/^Program \(Course\)/, '23')
  expect(batchInput().value).toBe('')
  expect(screen.getByRole('alert').textContent).toContain('Course duration is missing')
  fireEvent.click(screen.getByRole('button', { name: 'Save admission as draft' }))
  expect(studentAdmissionApi.update).not.toHaveBeenCalled()
})

test('looks up a published fee plan and saves the same batch shown in Review', async () => {
  admissionFeePlanApi.getMatching.mockResolvedValueOnce([{
    feeStructureId: 61, status: 'PUBLISHED', semesterId: 41, cycle: 'SEMESTER',
    name: 'Chemistry fees', totalAmount: 100, components: [{ name: 'Tuition', amount: 100 }],
    installments: [{ id: 1, dueDate: '2026-07-01', amount: 100 }],
  }])
  mountWizard(4)
  await waitFor(() => expect(admissionFeePlanApi.getMatching).toHaveBeenCalledWith({
    collegeId: 9, academicYearId: 11, courseId: 21, branchId: 31, batch: '2026-2029',
    semesterId: 41, quota: 'Management', studentCategory: 'General',
  }))
  await waitFor(() => expect(screen.getByLabelText('Assign admission fee plan').value).toBe('61'))
  const breakdown = within(screen.getByRole('region', { name: 'Fee breakdown' }))
  expect(await breakdown.findByText('Tuition', { exact: true })).toBeTruthy()
  const summary = within(screen.getByRole('region', { name: 'Payment summary' }))
  expect(summary.getByText('Student-funded payable').nextElementSibling.textContent).toBe('₹100.00')
  fireEvent.click(screen.getByRole('radio', { name: /Term-wise/ }))
  const schedule = within(screen.getByRole('table', { name: 'Installment schedule' }))
  expect(schedule.getByText('2026-07-01')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Save admission as draft' }))
  await waitFor(() => expect(studentAdmissionApi.update).toHaveBeenCalledWith(51, expect.objectContaining({
    batch: '2026-2029',
    academic: expect.objectContaining({ batch: '2026-2029' }),
    admission: expect.objectContaining({ batch: '2026-2029' }),
    fees: expect.objectContaining({ structureId: '61' }),
  }), expect.anything()))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save admission as draft' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }))
  expect(await screen.findByText('2026-2029')).toBeTruthy()
})

test('requires an explicit matching plan and reason when a saved draft has an incompatible snapshot', async () => {
  studentAdmissionApi.getById.mockResolvedValueOnce({
    ...fixture.draft,
    academicFeePlan: { plan: {
      feeStructureId: 60, academicYearId: 11, courseId: 21, branchId: 31, semesterId: 41, batch: '2026-2030',
    } },
  })
  admissionFeePlanApi.getMatching.mockResolvedValueOnce([{
    feeStructureId: 61, status: 'PUBLISHED', semesterId: 41, cycle: 'SEMESTER',
    name: 'Chemistry fees', totalAmount: 100, components: [{ name: 'Tuition', amount: 100 }],
  }])
  mountWizard(4)
  await screen.findByRole('option', { name: /Chemistry fees/ })
  expect(screen.getByLabelText('Assign admission fee plan').value).toBe('')
  fireEvent.click(screen.getByRole('button', { name: 'Save admission as draft' }))
  expect(studentAdmissionApi.update).not.toHaveBeenCalled()
  change('Assign admission fee plan', '61')
  change(/Reason for replacing/, 'Correct the course-duration batch')
  fireEvent.click(screen.getByRole('button', { name: 'Save admission as draft' }))
  await waitFor(() => expect(studentAdmissionApi.update).toHaveBeenCalledWith(51, expect.objectContaining({
    batch: '2026-2029', feeStructureId: '61',
  }), { feePlanChangeReason: 'Correct the course-duration batch' }))
})

test('preserves the stored batch for a finalized admission', async () => {
  studentAdmissionApi.getById.mockResolvedValueOnce({ ...fixture.draft, admissionStatus: 'Approved' })
  mountWizard(1)
  await waitFor(() => expect(batchInput().value).toBe('2026-2030'))
  expect(screen.getByLabelText(/^Academic Year/).readOnly).toBe(true)
})

test('validates the state against the auto-filled PIN until corrected', async () => {
  mountWizard(0)
  await waitFor(() => expect(screen.getByLabelText(/^Date of Birth/).value).toBe(fixture.draft.dateOfBirth))
  const edit = (field, value) => fireEvent.change(document.getElementById('sa-contact-currentAddress-' + field), { target: { value } })
  edit('pincode', '560077')
  await screen.findByDisplayValue('Karnataka')
  edit('state', 'Kerala')
  const message = 'Enter Karnataka for PIN code 560077.'
  expect(screen.getByText(message)).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Save admission as draft'))
  expect(studentAdmissionApi.update).not.toHaveBeenCalled()
  edit('state', 'karnataka')
  expect(screen.queryByText(message)).toBeNull()
  edit('state', 'Kerala')
  edit('pincode', '56007')
  expect(screen.queryByText(message)).toBeNull()
})

test('validates a separate permanent state only while that address is active', async () => {
  mountWizard(0)
  await waitFor(() => expect(screen.getByLabelText(/^Date of Birth/).value).toBe(fixture.draft.dateOfBirth))
  const same = screen.getByLabelText(/Same as current address/i)
  if (same.checked) fireEvent.click(same)
  fireEvent.change(document.getElementById('sa-contact-permanentAddress-pincode'), { target: { value: '560077' } })
  await screen.findByDisplayValue('Karnataka')
  fireEvent.change(document.getElementById('sa-contact-permanentAddress-state'), { target: { value: 'Kerala' } })
  expect(screen.getByText('Enter Karnataka for PIN code 560077.')).toBeTruthy()
  fireEvent.click(same)
  expect(screen.queryByText('Enter Karnataka for PIN code 560077.')).toBeNull()
})

test('rejects an administrator email and clears the error after correction', async () => {
  mountWizard(0)
  await waitFor(() => expect(screen.getByLabelText(/^Date of Birth/).value).toBe(fixture.draft.dateOfBirth))
  studentAdmissionApi.checkEmail.mockResolvedValueOnce({ available: false })
  const input = screen.getByLabelText(/^Student Email/)
  fireEvent.change(input, { target: { value: 'Admin@Example.org' } })
  await screen.findByText(/already in use by an administrator/)
  expect(studentAdmissionApi.checkEmail).toHaveBeenCalledWith('admin@example.org')
  fireEvent.click(screen.getByLabelText('Save admission as draft'))
  expect(studentAdmissionApi.update).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: 'student@example.org' } })
  await waitFor(() => expect(studentAdmissionApi.checkEmail).toHaveBeenCalledWith('student@example.org'))
  expect(screen.queryByText(/already in use by an administrator/)).toBeNull()
})

test('blocks a failed email check and retries without changing the address', async () => {
  mountWizard(0)
  await waitFor(() => expect(screen.getByLabelText(/^Date of Birth/).value).toBe(fixture.draft.dateOfBirth))
  studentAdmissionApi.checkEmail.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ available: false })
  change(/^Student Email/, 'admin@example.org')
  const retry = await screen.findByText('Retry email check')
  fireEvent.click(screen.getByLabelText('Save admission as draft'))
  expect(studentAdmissionApi.update).not.toHaveBeenCalled()
  fireEvent.click(retry)
  await screen.findByText(/already in use by an administrator/)
  expect(screen.queryByText('Retry email check')).toBeNull()
})
