import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import NavigationIcon from '../config/NavigationIcon.jsx'
import { FacultyManagement } from '../pages/faculty/FacultyManagement'
import facultyService from '../services/facultyService'
import { academicYearApi, departmentApi } from '../api/apiEndpoints'
const fixture = vi.hoisted(() => ({ edit: true, rows: [], scope: rows => rows.filter(row => String(row.collegeId) === '7') }))
vi.mock('../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../context/AcademicContext', () => ({ useAcademic: () => ({ selectedCollegeId: '7', selectedAcademicYearId: '2', scopeRecords: fixture.scope }) }))
vi.mock('../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => fixture.edit }) }))
vi.mock('../hooks/useCollegeState', async () => { const { useState } = await import('react'); return { default: useState } })
vi.mock('../components/ExportMenu', () => ({ default: () => <button>Export</button> }))
vi.mock('../services/accessGovernanceService.js', () => ({ accessGovernance: { bootstrap: vi.fn(async () => ({ designations: [{ title: 'Laboratory Technician', category: 'Non-Teaching', status: 'Active' }] })) } }))
vi.mock('../services/facultyService', async original => ({ ...await original(), default: { list: vi.fn(), getSubjectAllocations: vi.fn(async () => []), getById: vi.fn(), getProfile: vi.fn(async () => null), getWorkload: vi.fn(async () => null), getDocuments: vi.fn(async () => []), getStatusHistory: vi.fn(async () => []), create: vi.fn(), update: vi.fn(), createProfile: vi.fn(), updateProfile: vi.fn(), uploadProfilePhoto: vi.fn() } }))
vi.mock('../api/apiEndpoints', async original => ({ ...await original(),
  academicYearApi: { getAll: vi.fn(async () => [{ academicYearId: 2, collegeId: 7, academicYearName: '2026-2027' }]) },
  courseApi: { getAll: vi.fn(async () => [{ courseId: 3, collegeId: 7, courseName: 'Engineering' }]) },
  branchApi: { getAll: vi.fn(async () => [{ branchId: 4, courseId: 3, collegeId: 7, branchName: 'Computer Science' }]) },
  sectionApi: { getAll: vi.fn(async () => []) },
  facultyMasterApi: { getColleges: vi.fn(async () => [{ collegeId: 7, collegeName: 'Engineering College', status: 1 }]), getSemesters: vi.fn(async () => []), getSubjects: vi.fn(async () => []) }, departmentApi: { getAll: vi.fn(async () => [{ departmentId: 2, collegeId: 7, departmentName: 'Engineering', status: 1 }]) } }))
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); fixture.edit = true
  fixture.rows = [{ id: '1', facultyId: '1', collegeId: 7, fullName: 'Teaching Member', employeeCategory: 'Teaching', department: 'Engineering', employmentStatus: 'Working', employmentType: 'Permanent' }, { id: '2', facultyId: '2', collegeId: 7, fullName: 'Library Staff', employeeCategory: 'Non-Teaching', employmentStatus: 'Working' }]
  facultyService.list.mockImplementation(async () => fixture.rows)
  facultyService.getById.mockImplementation(async id => fixture.rows.find(row => row.id === id))
})
afterEach(cleanup)
const mount = (path = '/faculty') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/faculty/*" element={<FacultyManagement />} /></Routes></MemoryRouter>)
function StaffCategorySwitcher() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate('/faculty?category=Non-Teaching')}>Switch to non-teaching workspace</button>
}
test('faculty opens configuration cards, then shows the selected directory and search', async () => {
  mount(); expect(await screen.findByRole('button', { name: 'Teaching Faculty' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'View details for Teaching Member' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Teaching Faculty' }))
  await screen.findByRole('button', { name: 'View details for Teaching Member' })
  expect(screen.queryByText('View Teaching Directory')).toBeNull()
  fireEvent.change(screen.getByLabelText('Search teaching'), { target: { value: 'missing member' } })
  expect(screen.queryByRole('button', { name: 'View details for Teaching Member' })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Faculty Directory' }))
  await screen.findByRole('button', { name: 'Non-Teaching Staff' })
  fireEvent.click(screen.getByRole('button', { name: 'Non-Teaching Staff', exact: true }))
  await screen.findByRole('button', { name: 'View details for Library Staff' })
})
test('teaching and non-teaching workspaces keep separate filters and only show their own records', async () => {
  render(<MemoryRouter initialEntries={['/faculty?category=Teaching']}>
    <StaffCategorySwitcher />
    <Routes><Route path="/faculty/*" element={<FacultyManagement />} /></Routes>
  </MemoryRouter>)

  await screen.findByRole('button', { name: 'View details for Teaching Member' })
  expect(document.querySelector('main.faculty-management').dataset.staffType).toBe('Teaching')
  fireEvent.change(screen.getByLabelText('Search teaching'), { target: { value: 'missing member' } })

  fireEvent.click(screen.getByRole('button', { name: 'Switch to non-teaching workspace' }))
  await screen.findByRole('button', { name: 'View details for Library Staff' })
  expect(document.querySelector('main.faculty-management').dataset.staffType).toBe('Non-Teaching')
  expect(screen.queryByRole('button', { name: 'View details for Teaching Member' })).toBeNull()
  expect(screen.getByLabelText('Search non-teaching').value).toBe('')
})
test('directory API errors are visible and retry restores real data', async () => {
  facultyService.list.mockRejectedValueOnce(new Error('Faculty offline'))
  mount('/faculty?category=Teaching'); await screen.findByText('Faculty offline')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByRole('button', { name: 'View details for Teaching Member' })
})
test('read-only faculty access hides mutation controls', async () => {
  fixture.edit = false; mount('/faculty?category=Teaching'); await screen.findByRole('button', { name: 'View details for Teaching Member' })
  expect(screen.queryByRole('button', { name: 'Add Teaching Faculty' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Edit: Teaching Member' })).toBeNull()
})
test('faculty details use a cancellable native dialog with the original route', async () => {
  mount('/faculty/1?category=Teaching')
  const dialog = await screen.findByRole('dialog', { name: 'Faculty Details' })
  expect(within(dialog).getAllByText('Teaching Member').length).toBeGreaterThan(0)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await screen.findByRole('button', { name: 'View details for Teaching Member' })
})
test('faculty detail tabs support keyboard navigation and retain an upload draft', async () => {
  mount('/faculty/1?category=Teaching')
  const dialog = within(await screen.findByRole('dialog', { name: 'Faculty Details' }))
  const profile = dialog.getByRole('tab', { name: 'Profile' })
  fireEvent.keyDown(profile, { key: 'ArrowRight' })
  const documents = dialog.getByRole('tab', { name: 'Documents', selected: true })
  expect(document.activeElement).toBe(documents)
  expect(facultyService.getDocuments).toHaveBeenCalledWith('1')
  fireEvent.change(dialog.getByLabelText('Document Title'), { target: { value: 'Degree certificate' } })
  fireEvent.keyDown(documents, { key: 'End' })
  await dialog.findByText('No status changes recorded.')
  expect(dialog.getByRole('tab', { name: 'Employment', selected: true })).toBe(document.activeElement)
  fireEvent.click(documents)
  expect(dialog.getByLabelText('Document Title').value).toBe('Degree certificate')
})
test('a staff record cannot be opened through the teaching screen route', async () => {
  mount('/faculty/2?category=Teaching')
  expect(await screen.findByText('Faculty record not found')).toBeTruthy()
  expect(screen.queryByText('Library Staff')).toBeNull()
})

test('faculty registration validates before creating an employee', async () => {
  mount('/faculty/new?category=Teaching')
  const dialog = await screen.findByRole('dialog', { name: 'Add Teaching Faculty' })
  fireEvent.submit(dialog.querySelector('form'))
  expect(within(dialog).getByText(/full name is required/i, { selector: 'small' })).toBeTruthy()
  expect(facultyService.create).not.toHaveBeenCalled()
})

test('faculty email validation rejects malformed domain endings with inline guidance', async () => {
  mount('/faculty/new?category=Teaching')
  const dialogElement = await screen.findByRole('dialog', { name: 'Add Teaching Faculty' })
  const dialog = within(dialogElement)
  const email = dialog.getByLabelText(/^Email/)
  const emailField = email.closest('.fm-field')
  expect(email.getAttribute('placeholder')).toBe('name@gmail.com')

  for (const address of ['sandy@pirnav.co', 'sandy@pirnav.cm', 'sandy@gmail.commmmm']) {
    fireEvent.change(email, { target: { value: address } })
    fireEvent.blur(email)
    const warning = within(emailField).getByRole('alert')
    expect(warning.textContent).toBe('Please enter a valid email format')
    expect(warning.classList.contains('fm-field-error')).toBe(true)
    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(dialogElement.querySelector('.fm-registration-notice')).toBeNull()
  }

  fireEvent.change(email, { target: { value: 'sandy@college.community' } })
  fireEvent.blur(email)
  expect(within(emailField).queryByRole('alert')).toBeNull()
  expect(email.getAttribute('aria-invalid')).toBe('false')
})

test('non-teaching staff cannot continue with a malformed email domain ending', async () => {
  mount('/faculty/new?category=Non-Teaching')
  const dialog = within(await screen.findByRole('dialog', { name: 'Add Non-Teaching Staff' }))
  const email = dialog.getByLabelText(/^Email/)
  fireEvent.change(email, { target: { value: 'sandy@gmail.commmmm' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }))

  expect(dialog.getByRole('button', { name: /Personal Details/ }).getAttribute('aria-current')).toBe('step')
  expect(within(email.closest('.fm-field')).getByRole('alert').textContent).toBe('Please enter a valid email format')
  expect(facultyService.create).not.toHaveBeenCalled()
})
test('non-teaching form uses its own staff fields and excludes teaching-only experience', async () => {
  mount('/faculty/new?category=Non-Teaching')
  const dialog = within(await screen.findByRole('dialog', { name: 'Add Non-Teaching Staff' }))
  expect(dialog.getByLabelText(/^Staff Full Name/)).toBeTruthy()
  const steps = within(dialog.getByRole('navigation', { name: 'Faculty form steps' }))
  fireEvent.click(steps.getByRole('button', { name: /Academic Details/ }))
  expect(dialog.queryByLabelText(/Teaching Experience/)).toBeNull()
  expect(dialog.getByLabelText(/Industry Experience/)).toBeTruthy()
})

test('Non-Teaching Laboratory registration completes the five-step flow and appears in the directory', async () => {
  departmentApi.getAll.mockResolvedValueOnce([
    { departmentId: 12, collegeId: 7, departmentName: 'Laboratory', status: 1, departmentType: 'NON_COURSE', unitType: 'SUPPORT' },
  ])
  facultyService.create.mockResolvedValueOnce({ id: '77', facultyId: '77', fullName: 'Lab Technician', collegeId: 7, departmentId: 12, employeeCategory: 'Non-Teaching', email: 'lab@example.edu', mobile: '9876543210' })
  facultyService.createProfile.mockResolvedValueOnce({})

  mount('/faculty/new?category=Non-Teaching')
  const dialog = within(await screen.findByRole('dialog', { name: 'Add Non-Teaching Staff' }))
  const select = async label => {
    fireEvent.click(dialog.getByRole('button', { name: label }))
    fireEvent.click(await screen.findByRole('option', { name: label === 'Gender' ? 'Female' : label === 'Department' ? 'Laboratory' : label === 'Designation' ? 'Laboratory Technician' : 'Permanent' }))
  }

  fireEvent.change(dialog.getByLabelText(/^Staff Full Name/), { target: { value: 'Lab Technician' } })
  await select('Gender')
  fireEvent.change(dialog.getByLabelText(/^Date of Birth/), { target: { value: '1995-04-12' } })
  fireEvent.change(dialog.getByLabelText(/^Mobile Number/), { target: { value: '9876543210' } })
  fireEvent.change(dialog.getByLabelText(/^Email/), { target: { value: 'lab@example.edu' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }))

  await select('Department')
  await select('Designation')
  await select('Employment Type')
  fireEvent.change(dialog.getByLabelText(/^Date of Joining/), { target: { value: '2024-06-01' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Skip for Now' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Skip for Now' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Skip Documents & Save' }))

  expect(facultyService.create).toHaveBeenCalled()
  await screen.findByRole('button', { name: 'View details for Lab Technician' })
  expect(facultyService.create).toHaveBeenCalledWith(expect.objectContaining({
    employeeCategory: 'Non-Teaching', departmentId: '12', fullName: 'Lab Technician',
    email: 'lab@example.edu', mobile: '9876543210',
  }), 7)
  expect(facultyService.createProfile).toHaveBeenCalledWith('77', expect.objectContaining({
    dob: '1995-04-12', gender: 'Female',
  }))
})

test.each([
  ['Non-Teaching', 'Add Non-Teaching Staff', ['Library']],
  ['Teaching', 'Add Teaching Faculty', ['Engineering', 'Legacy Department']],
])('adding %s employees offers only eligible active departments', async (category, title, expected) => {
  departmentApi.getAll.mockResolvedValueOnce([
    { departmentId: 2, collegeId: 7, departmentName: 'Engineering', status: 1, departmentType: 'COURSE' },
    { departmentId: 3, collegeId: 7, departmentName: 'Library', status: 1, departmentType: 'NON_COURSE' },
    { departmentId: 7, collegeId: 7, departmentName: 'Laboratory', status: 1, departmentType: 'NON_COURSE', unitType: 'SUPPORT' },
    { departmentId: 4, collegeId: 7, departmentName: 'Closed Office', status: 0, departmentType: 'NON_COURSE' },
    { departmentId: 5, collegeId: 7, departmentName: 'Legacy Department', status: 1 },
    { departmentId: 6, collegeId: 7, departmentName: 'Closed Course Department', status: 0, departmentType: 'COURSE' },
  ])
  mount(`/faculty/new?category=${category}`)
  const dialog = within(await screen.findByRole('dialog', { name: title }))
  fireEvent.click(dialog.getByRole('button', { name: /Employment/ }))
  fireEvent.click(dialog.getByRole('button', { name: 'Department' }))
  const options = within(await screen.findByRole('listbox', { name: 'Department' })).getAllByRole('option')
  expect(options.map(option => option.textContent)).toEqual(category === 'Non-Teaching' ? ['Library', 'Laboratory'] : expected)
})

test('edit faculty email validation shows the inline error and clears it for valid input', async () => {
  fixture.rows[0].email = 'sandy@gmail.com'
  mount('/faculty/1/edit?category=Teaching')
  const dialog = within(await screen.findByRole('dialog', { name: 'Edit Teaching Faculty' }))
  const email = dialog.getByLabelText(/^Email/)
  const emailField = email.closest('.fm-field')

  fireEvent.change(email, { target: { value: 'sandy@@gmail.com' } })
  fireEvent.blur(email)
  const warning = within(emailField).getByRole('alert')
  expect(warning.textContent).toBe('Please enter a valid email format')
  expect(warning.classList.contains('fm-field-error')).toBe(true)
  expect(email.getAttribute('aria-invalid')).toBe('true')

  fireEvent.change(email, { target: { value: 'sandy@gmail.com' } })
  fireEvent.blur(email)
  expect(within(emailField).queryByRole('alert')).toBeNull()
  expect(email.getAttribute('aria-invalid')).toBe('false')
})

test('teaching registration exposes all steps and can skip optional details', async () => {
  mount('/faculty/new?category=Teaching')
  const dialog = within(await screen.findByRole('dialog', { name: 'Add Teaching Faculty' }))
  const steps = within(dialog.getByRole('navigation', { name: 'Faculty form steps' }))
  expect(steps.getAllByRole('button')).toHaveLength(5)
  fireEvent.click(steps.getByRole('button', { name: /Academic Details/ }))
  fireEvent.click(dialog.getByRole('button', { name: 'Skip for Now' }))
  expect(steps.getByRole('button', { name: /Contact/ }).getAttribute('aria-current')).toBe('step')
  fireEvent.click(dialog.getByRole('button', { name: 'Skip for Now' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Skip Documents & Save' }))
  expect(facultyService.create).not.toHaveBeenCalled()
  expect(steps.getByRole('button', { name: /Personal Details/ }).getAttribute('aria-current')).toBe('step')
})

test('allocation options fail visibly without fabricated academic choices', async () => {
  academicYearApi.getAll.mockRejectedValueOnce(new Error('Academic options offline'))
  mount('/faculty?category=Teaching'); fireEvent.click(await screen.findByRole('button', { name: 'Assign academic work: Teaching Member' }))
  const dialog = await screen.findByRole('dialog', { name: /Teaching Member.*Subject Allocations/ })
  await within(dialog).findByText('Academic options offline')
  expect(within(dialog).queryByText('Section A')).toBeNull()
  expect(within(dialog).getByRole('button', { name: 'Retry options' })).toBeTruthy()
  fireEvent(dialog, new Event('cancel', { cancelable: true })); expect(screen.queryByRole('dialog')).toBeNull()
})

test('sidebar renders distinct animated icons for Teaching Faculty and Non-Teaching Staff', () => {
  const { container } = render(
    <div>
      <NavigationIcon moduleId="faculty_teaching" />
      <NavigationIcon moduleId="faculty_non_teaching" />
    </div>
  )
  const teachingIcon = container.querySelector('.faculty-teaching-nav-icon')
  const staffIcon = container.querySelector('.faculty-nonteaching-nav-icon')
  expect(teachingIcon).toBeTruthy()
  expect(teachingIcon.querySelector('.faculty-teaching-cap')).toBeTruthy()
  expect(teachingIcon.querySelector('.faculty-teaching-book')).toBeTruthy()
  expect(staffIcon).toBeTruthy()
  expect(staffIcon.querySelector('.faculty-staff-body')).toBeTruthy()
  expect(staffIcon.querySelector('.faculty-staff-latch')).toBeTruthy()
})

test('sidebar routes open Teaching Faculty and Non-Teaching Staff directories without category dropdown', async () => {
  mount('/faculty?category=Teaching')
  await screen.findByRole('button', { name: 'View details for Teaching Member' })
  expect(screen.queryByRole('button', { name: 'View details for Library Staff' })).toBeNull()
  expect(screen.queryByRole('combobox', { name: 'Employee category' })).toBeNull()
  expect(facultyService.list).toHaveBeenCalledWith(expect.objectContaining({ employeeCategory: 'Teaching' }))
  cleanup()

  mount('/faculty?category=Non-Teaching')
  await screen.findByRole('button', { name: 'View details for Library Staff' })
  expect(screen.queryByRole('button', { name: 'View details for Teaching Member' })).toBeNull()
  expect(screen.queryByRole('combobox', { name: 'Employee category' })).toBeNull()
  expect(facultyService.list).toHaveBeenCalledWith(expect.objectContaining({ employeeCategory: 'Non-Teaching' }))
})
