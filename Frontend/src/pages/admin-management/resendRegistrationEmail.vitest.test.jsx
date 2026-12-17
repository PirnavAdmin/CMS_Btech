import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { FacultyManagement } from '../faculty/FacultyManagement'
import { CollegeInstitutionManagement, RolesAndDesignations } from './AdminManagement'
import { UserDirectory } from './UserAccessManagement'
import facultyService from '../../services/facultyService'
import { accessGovernance } from '../../services/accessGovernanceService'
import { getColleges, getCollegeById } from '../../auth/collegeApi'
import { userDirectoryApi } from '../../api/apiEndpoints.js'
import { showError, showSuccess } from '../../utils/toast'

const fixture = vi.hoisted(() => ({
  access: {
    isSuperAdmin: true,
    isCollegeAdmin: false,
    collegeId: null,
    roleCodes: ['SUPER_ADMIN'],
    permissions: {},
  },
  allowAction: true,
  facultyRows: [],
  scopeRecords: rows => rows,
}))

vi.mock('../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../context/AcademicContext', () => ({
  useAcademic: () => ({
    collegeAccess: fixture.access,
    selectedCollegeId: '118',
    selectedAcademicYearId: '2',
    scopeRecords: fixture.scopeRecords,
  }),
}))
vi.mock('../../auth/collegeApi', async original => ({
  ...await original(),
  getColleges: vi.fn(async () => ({
    data: [
      { id: 127, name: 'Test Institute', code: 'TST127', type: 'Engineering', university: 'State Univ', city: 'Hyderabad', state: 'Telangana', pincode: '500001', contact: '9876543210', email: 'office127@example.edu', status: 1 },
    ],
  })),
  getCollegeById: vi.fn(async () => ({
    data: { id: 127, name: 'Test Institute', code: 'TST127', type: 'Engineering', university: 'State Univ', city: 'Hyderabad', state: 'Telangana', pincode: '500001', contact: '9876543210', email: 'office127@example.edu', status: 1 },
  })),
  searchColleges: vi.fn(async () => ({ data: [] })),
  fetchCollegeLogo: vi.fn(async () => ''),
  getCollegeLogoEndpoint: () => '',
  getCollegeLogoUrl: () => '',
  readCachedCollegeLogo: () => '',
}))
vi.mock('../../auth/ScreenAccess', () => ({
  useScreenAccess: () => ({
    access: fixture.access,
    loading: false,
    canView: () => fixture.allowAction,
    canAction: () => fixture.allowAction,
  }),
}))
vi.mock('../../hooks/useCollegeState', async () => {
  const { useState } = await import('react')
  return { default: useState }
})
vi.mock('../../components/ExportMenu', () => ({ default: () => <button type="button">Export</button>, PrintDetailsButton: () => null }))
vi.mock('../../components/SearchableSelect', async original => ({
  ...await original(),
  ProjectSelect: props => <select {...props} />,
}))
vi.mock('../../services/academicService', () => ({ default: { getDepartments: async () => [] } }))
vi.mock('../../utils/toast', () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
  showWarning: vi.fn(),
}))
vi.mock('../../services/facultyService', async original => ({
  ...await original(),
  default: {
    list: vi.fn(),
    getSubjectAllocations: vi.fn(async () => []),
    getById: vi.fn(),
    getProfile: vi.fn(async () => null),
    getWorkload: vi.fn(async () => null),
    resendRegistrationEmail: vi.fn(),
  },
}))
vi.mock('../../services/accessGovernanceService', () => ({
  accessGovernance: {
    bootstrap: vi.fn(),
    saveDesignation: vi.fn(),
    deleteDesignation: vi.fn(),
    assignStaff: vi.fn(),
    resendStaffRegistrationEmail: vi.fn(),
  },
}))
vi.mock('../../api/apiEndpoints.js', async original => ({
  ...await original(),
  academicYearApi: { getAll: vi.fn(async () => [{ academicYearId: 2, collegeId: 118, academicYearName: '2026-2027' }]) },
  courseApi: { getAll: vi.fn(async () => [{ courseId: 3, collegeId: 118, courseName: 'Engineering' }]) },
  branchApi: { getAll: vi.fn(async () => [{ branchId: 4, courseId: 3, collegeId: 118, branchName: 'CSE' }]) },
  sectionApi: { getAll: vi.fn(async () => []) },
  facultyMasterApi: {
    getColleges: vi.fn(async () => [{ collegeId: 118, collegeName: 'Test College', status: 1 }]),
    getSemesters: vi.fn(async () => []),
    getSubjects: vi.fn(async () => []),
  },
  departmentApi: { getAll: vi.fn(async () => [{ departmentId: 2, collegeId: 118, departmentName: 'Library', status: 1 }]) },
  userDirectoryApi: {
    getAll: vi.fn(),
    invitations: vi.fn(),
    getSuperAdmins: vi.fn(),
    createSuperAdmin: vi.fn(),
    resendRegistrationEmail: vi.fn(),
    resendSuperAdminRegistrationEmail: vi.fn(),
    resendInvitation: vi.fn(),
    lookups: vi.fn(async () => ({ colleges: [{ collegeId: 118, collegeName: 'Test College' }], roles: [] })),
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  fixture.allowAction = true
  fixture.access = {
    isSuperAdmin: true,
    isCollegeAdmin: false,
    collegeId: null,
    roleCodes: ['SUPER_ADMIN'],
    permissions: {},
  }
  fixture.facultyRows = [
    {
      id: '35',
      facultyId: '35',
      userId: 55,
      collegeId: 118,
      fullName: 'bhavana',
      email: 'bhavanamula7@gmail.com',
      employeeCategory: 'Non-Teaching',
      designation: 'Librarian',
      department: 'Library',
      employmentStatus: 'Working',
      mustChangePassword: true,
      canResendRegistrationEmail: true,
      retryAfterSeconds: 0,
    },
    {
      id: '54',
      facultyId: '54',
      userId: 92,
      collegeId: 118,
      fullName: 'Prof. Teaching',
      email: 'teaching@example.com',
      employeeCategory: 'Teaching',
      designation: 'Assistant Professor',
      department: 'CSE',
      employmentStatus: 'Working',
      mustChangePassword: true,
      canResendRegistrationEmail: true,
      retryAfterSeconds: 0,
    },
    {
      id: '53',
      facultyId: '53',
      userId: 91,
      collegeId: 118,
      fullName: 'Verified NonTeaching',
      email: 'verified@example.com',
      employeeCategory: 'Non-Teaching',
      designation: 'Lab Assistant',
      department: 'Library',
      employmentStatus: 'Working',
      mustChangePassword: false,
      canResendRegistrationEmail: false,
      retryAfterSeconds: 0,
    },
  ]
  facultyService.list.mockImplementation(async () => fixture.facultyRows)
  facultyService.getById.mockImplementation(async id => fixture.facultyRows.find(r => r.id === String(id)))
  facultyService.resendRegistrationEmail.mockResolvedValue({
    success: true,
    message: 'Registration email sent successfully.',
    data: { userId: 55, email: 'bhavanamula7@gmail.com', retryAfterSeconds: 60 },
  })
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [{ id: 10, name: 'Non-Teaching', code: 'NON_TEACHING', status: 'Active', permissions: {} }],
    designations: [{ id: 20, title: 'Librarian', code: 'LIB', category: 'Non-Teaching', level: 'Staff', status: 'Active' }],
    staffAssignments: [
      {
        employeeProfileId: 35,
        userId: 55,
        employeeId: 'LIB035',
        fullName: 'bhavana',
        email: 'bhavanamula7@gmail.com',
        roleId: 10,
        roleCode: 'NON_TEACHING',
        designationId: 20,
        designation: 'Librarian',
        mustChangePassword: true,
        canResendRegistrationEmail: true,
        retryAfterSeconds: 0,
      },
      {
        employeeProfileId: 99,
        userId: 89,
        employeeId: 'ADM099',
        fullName: 'College Admin User',
        email: 'admin@example.com',
        roleCode: 'COLLEGE_ADMIN',
        mustChangePassword: true,
        canResendRegistrationEmail: true,
        retryAfterSeconds: 0,
      },
    ],
  })
  accessGovernance.resendStaffRegistrationEmail.mockResolvedValue({
    userId: 55,
    email: 'bhavanamula7@gmail.com',
    retryAfterSeconds: 60,
  })
  userDirectoryApi.getAll.mockResolvedValue([
    { userId: 55, collegeId: 118, fullName: 'bhavana', email: 'bhavanamula7@gmail.com', userType: 'Non-Teaching Staff', roleName: 'Non-Teaching', roleCodes: ['NON_TEACHING'], accountStatus: 'Pending Invitation', mustChangePassword: true, canResendRegistrationEmail: true, retryAfterSeconds: 0 },
    { userId: 92, collegeId: 118, fullName: 'Prof. Teaching', email: 'teaching@example.com', userType: 'Teaching Staff', roleName: 'Faculty', roleCodes: ['FACULTY'], accountStatus: 'Pending Invitation', mustChangePassword: true, canResendRegistrationEmail: true, retryAfterSeconds: 0 },
    { userId: 68, collegeId: 127, fullName: 'College Admin User', email: 'admin@example.com', userType: 'Admin', roleName: 'College Admin', roleCodes: ['COLLEGE_ADMIN'], accountStatus: 'Pending Invitation', mustChangePassword: true, canResendRegistrationEmail: true, retryAfterSeconds: 0 },
  ])
  userDirectoryApi.invitations.mockResolvedValue([])
  userDirectoryApi.getSuperAdmins.mockResolvedValue([
    { superAdminId: 2, userId: 2, fullName: 'Pending Super Admin', email: 'sa2@example.com', accountStatus: 'Pending Invitation', invitationStatus: 'Not Created', emailStatus: 'Not Sent', mustChangePassword: true, canResendRegistrationEmail: true, retryAfterSeconds: 0 },
  ])
  userDirectoryApi.resendRegistrationEmail.mockResolvedValue({ success: true, message: 'Registration email sent successfully.', data: { retryAfterSeconds: 60 } })
  userDirectoryApi.resendSuperAdminRegistrationEmail.mockResolvedValue({ success: true, message: 'Registration email sent successfully.', data: { retryAfterSeconds: 60 } })
})

afterEach(cleanup)

test.each(['Teaching', 'Non-Teaching'])('%s directory filters use matching records and stay in sync with search', async category => {
  fixture.facultyRows = [
    { id: '1', collegeId: 118, employeeCategory: category, fullName: 'Ananya Raman', departmentId: '2', department: 'Old department label', designation: 'Coordinator', employmentType: 'Permanent', employmentStatus: 'Working' },
    { id: '2', collegeId: 118, employeeCategory: category, fullName: 'Kiran Rao', department: 'Chemistry', designation: 'Assistant', employmentType: 'Contract', employmentStatus: 'On Leave' },
    { id: '3', collegeId: 118, employeeCategory: category, fullName: 'Meera Sen', departmentId: '2', designation: 'Assistant', employmentType: 'Visiting', employmentStatus: 'Working' },
  ]
  render(<MemoryRouter initialEntries={['/faculty?category=' + category]}>
    <Routes><Route path="/faculty/*" element={<FacultyManagement />} /></Routes>
  </MemoryRouter>)

  const toolbar = within(await screen.findByRole('group', { name: 'Directory filters' }))
  const department = toolbar.getByRole('button', { name: 'Department' })
  fireEvent.keyDown(department, { key: 'ArrowDown' })
  const departmentOptions = within(screen.getByRole('listbox', { name: 'Department' }))
  await waitFor(() => expect(document.activeElement).toBe(departmentOptions.getByRole('option', { name: 'All departments' })))
  fireEvent.keyDown(document.activeElement, { key: 'End' })
  expect(document.activeElement).toBe(departmentOptions.getByRole('option', { name: 'Library' }))
  fireEvent.click(document.activeElement)
  expect(screen.queryByRole('button', { name: 'View details for Kiran Rao' })).toBeNull()
  expect(screen.getByRole('button', { name: 'View details for Meera Sen' })).toBeTruthy()

  fireEvent.click(toolbar.getByRole('button', { name: 'Employment type' }))
  expect(screen.queryByRole('option', { name: 'Contract' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Permanent' }))
  fireEvent.click(toolbar.getByRole('button', { name: 'Designation' }))
  expect(screen.queryByRole('option', { name: 'Assistant' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Coordinator' }))

  fireEvent.click(toolbar.getByRole('button', { name: 'Clear filters' }))
  fireEvent.change(toolbar.getByRole('searchbox'), { target: { value: 'Kiran' } })
  fireEvent.click(toolbar.getByRole('button', { name: 'Employment status' }))
  expect(screen.getByRole('option', { name: 'On Leave' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Working' })).toBeNull()
  expect(facultyService.list).toHaveBeenCalledTimes(1)
})

test('Non-Teaching and Teaching directories render compact icon resend button with no overflowing text and trigger resend with cooldown', async () => {
  render(
    <MemoryRouter initialEntries={['/faculty?category=Non-Teaching']}>
      <Routes><Route path="/faculty/*" element={<FacultyManagement />} /></Routes>
    </MemoryRouter>,
  )

  const resendBtn = await screen.findByRole('button', { name: 'Resend Registration Email: bhavana' })
  // Table row button must be icon-only so label text never overflows into adjacent columns
  expect(resendBtn.textContent).toBe('')
  expect(resendBtn.getAttribute('title')).toBe('Resend Registration Email')
  expect(screen.queryByRole('button', { name: 'Resend Registration Email: Verified NonTeaching' })).toBeNull()

  fireEvent.click(resendBtn)
  await waitFor(() => expect(facultyService.resendRegistrationEmail).toHaveBeenCalledWith('35', 118))
  expect(showSuccess).toHaveBeenCalledWith('Registration email sent successfully.')
  expect(resendBtn.disabled).toBe(true)
})

test('Non-Teaching resend failure displays error notification without swamping table', async () => {
  facultyService.resendRegistrationEmail.mockRejectedValueOnce(Object.assign(new Error('Wait before trying again.'), { retryAfterSeconds: 45 }))
  render(
    <MemoryRouter initialEntries={['/faculty?category=Non-Teaching']}>
      <Routes><Route path="/faculty/*" element={<FacultyManagement />} /></Routes>
    </MemoryRouter>,
  )

  const resendBtn = await screen.findByRole('button', { name: 'Resend Registration Email: bhavana' })
  fireEvent.click(resendBtn)
  await waitFor(() => {
    expect(showError).toHaveBeenCalledWith('Wait before trying again.')
    expect(resendBtn.disabled).toBe(true)
  })
})

test('RolesAndDesignations Staff Access tab renders icon resend button and respects delegated non-Admin restrictions', async () => {
  fixture.access = {
    isSuperAdmin: false,
    isCollegeAdmin: false,
    collegeId: 118,
    roleCodes: ['STAFF'],
    permissions: { roles_permissions: { view: true, create: true, edit: true } },
  }
  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Staff Access/i }))

  const nonTeachingBtn = await screen.findByRole('button', { name: 'Resend Registration Email: bhavana' })
  const adminTargetBtn = await screen.findByRole('button', { name: 'Resend Registration Email: College Admin User' })
  expect(nonTeachingBtn.textContent).toBe('')
  expect(adminTargetBtn.disabled).toBe(true)

  fireEvent.click(nonTeachingBtn)
  await waitFor(() => expect(accessGovernance.resendStaffRegistrationEmail).toHaveBeenCalledWith('35', '118'))
  expect(showSuccess).toHaveBeenCalled()
})

test('UserDirectory supports Teaching, Non-Teaching, Admin, and Super Admin registration email resends', async () => {
  render(<UserDirectory />)

  const nonTeachingBtn = await screen.findByRole('button', { name: 'Resend Registration Email: bhavana' })
  const teachingBtn = await screen.findByRole('button', { name: 'Resend Registration Email: Prof. Teaching' })
  const adminBtn = await screen.findByRole('button', { name: 'Resend Registration Email: College Admin User' })
  expect(nonTeachingBtn.textContent).toBe('')
  expect(teachingBtn.textContent).toBe('')
  expect(adminBtn.textContent).toBe('')

  fireEvent.click(nonTeachingBtn)
  await waitFor(() => expect(userDirectoryApi.resendRegistrationEmail).toHaveBeenCalledWith(55, 118))

  fireEvent.click(screen.getByRole('button', { name: 'Super Admins' }))
  const saRow = (await screen.findByText('Pending Super Admin')).closest('tr')
  const saResendBtn = within(saRow).getByRole('button', { name: /Resend Registration Email/i })
  fireEvent.click(saResendBtn)
  await waitFor(() => expect(userDirectoryApi.resendSuperAdminRegistrationEmail).toHaveBeenCalledWith(2))
})

test('Super Admin can resend College Admin registration email from Organizations with confirmation dialog', async () => {
  userDirectoryApi.invitations.mockResolvedValue([
    {
      invitationId: 68,
      userId: 68,
      collegeId: 127,
      fullName: 'naidu',
      email: 'sureshbandari9@gmail.com',
      invitationStatus: 'Pending Invitation',
      emailStatus: 'Accepted',
      canResend: true,
      setupRequired: true,
      retryAfterSeconds: 0,
    },
  ])
  render(
    <MemoryRouter initialEntries={['/college-institution-management']}>
      <Routes><Route path="/college-institution-management" element={<CollegeInstitutionManagement />} /></Routes>
    </MemoryRouter>,
  )

  const resendAction = await screen.findByRole('button', { name: 'Resend Registration Email for Test Institute' })
  fireEvent.click(resendAction)

  const dialog = await screen.findByRole('dialog', { name: /Resend Registration Email/i })
  expect(within(dialog).getAllByText('sureshbandari9@gmail.com').length).toBeGreaterThan(0)

  // Cancel does not trigger API call
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(userDirectoryApi.resendRegistrationEmail).not.toHaveBeenCalled()

  // Reopen and confirm
  fireEvent.click(resendAction)
  const confirmDialog = await screen.findByRole('dialog', { name: /Resend Registration Email/i })
  const sendBtn = await within(confirmDialog).findByRole('button', { name: 'Confirm & Send Email' })
  await waitFor(() => expect(sendBtn.disabled).toBe(false))
  fireEvent.click(sendBtn)

  await waitFor(() => expect(userDirectoryApi.resendRegistrationEmail).toHaveBeenCalledWith(68, 127))
  expect(showSuccess).toHaveBeenCalledWith('Registration email sent successfully.')
})
