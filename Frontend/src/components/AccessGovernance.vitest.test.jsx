import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RolesAndDesignations } from '../pages/admin-management/AdminManagement'
import { accessGovernance } from '../services/accessGovernanceService'
import { roleApi, studentProfilesApi, studentAdmissionApi, studentParentApi } from '../api/apiEndpoints'
const fixture=vi.hoisted(()=>({scope:rows=>rows,collegeId:'7',denied:[],access:null}))
vi.mock('../layouts/DashboardLayout',()=>({default:({children})=>children}))
vi.mock('../auth/ScreenAccess',()=>({useScreenAccess:()=>({canAction:(_path,action)=>!fixture.denied.includes(action),access:fixture.access})}))
vi.mock('../context/AcademicContext',()=>({useAcademic:()=>({selectedCollegeId:fixture.collegeId,scopeRecords:fixture.scope})}))
vi.mock('../api/apiEndpoints',async original=>({...await original(),roleApi:{create:vi.fn(),update:vi.fn(),delete:vi.fn()},studentProfilesApi:{preview:vi.fn()},studentAdmissionApi:{getById:vi.fn()},studentParentApi:{get:vi.fn()}}))
vi.mock('../components/SearchableSelect',()=>({default:props=><select {...props}/>,ProjectSelect:props=><select {...props}/>}))
vi.mock('../components/ExportMenu',()=>({default:()=>null,PrintDetailsButton:()=>null}))
vi.mock('../services/academicService',()=>({default:{getDepartments:async()=>[]}}))
vi.mock('../services/accessGovernanceService',()=>({accessGovernance:{bootstrap:vi.fn(),saveDesignation:vi.fn(),deleteDesignation:vi.fn(),assignStaff:vi.fn()}}))
beforeEach(()=>{vi.resetAllMocks();localStorage.clear();fixture.denied=[];fixture.collegeId='7';fixture.access=null;accessGovernance.bootstrap.mockResolvedValue({roles:[],designations:[],staffAssignments:[]})})
afterEach(cleanup)
test('empty governance response does not introduce default roles or cached access records',async()=>{localStorage.setItem('pirnav_erp_rbac_roles',JSON.stringify([{id:'fake',name:'Cached Administrator'}]));render(<RolesAndDesignations/>);await screen.findByText(/No.*roles/i);expect(screen.queryByText('Super Admin')).toBeNull();expect(screen.queryByText('Cached Administrator')).toBeNull();expect(accessGovernance.bootstrap).toHaveBeenCalledWith('7')})
test('governance error remains an error and retry loads actual roles',async()=>{accessGovernance.bootstrap.mockRejectedValueOnce(new Error('Governance offline')).mockResolvedValue({roles:[{id:41,name:'Actual Reviewer',code:'REVIEWER',status:'Active',permissions:{}}],designations:[],staffAssignments:[]});render(<RolesAndDesignations/>);await screen.findByRole('alert');fireEvent.click(screen.getByRole('button',{name:'Retry Server Sync'}));await screen.findByText('Actual Reviewer')})

test('role creation and editing use distinct supported mutations', async () => {
  roleApi.create.mockResolvedValue({ roleId: 41 })
  roleApi.update.mockResolvedValue({ id: 41 })
  render(<RolesAndDesignations />)
  await screen.findByText(/No.*roles/i)
  fireEvent.click(screen.getByRole('button', { name: 'Create New Role' }))
  let dialog = screen.getByRole('dialog', { name: 'Access Role' })
  fireEvent.change(within(dialog).getByLabelText('Role Name'), { target: { value: 'Academic Reviewer' } })
  fireEvent.change(within(dialog).getByLabelText('Role Category'), { target: { value: 'Academic' } })
  fireEvent.change(within(dialog).getByLabelText('Role Hierarchy Level'), { target: { value: 'Level 4 (Academic Staff)' } })
  fireEvent.submit(dialog.querySelector('form'))
  await waitFor(() => expect(roleApi.create).toHaveBeenCalledOnce())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(roleApi.create.mock.calls[0][0]).toMatchObject({ name: 'Academic Reviewer', code: 'ACADEMIC_REVIEWER' })
  fireEvent.click(screen.getByRole('button', { name: /Edit Role Details/i }))
  dialog = screen.getByRole('dialog', { name: 'Access Role' })
  fireEvent.change(within(dialog).getByLabelText('Role Name'), { target: { value: 'Senior Academic Reviewer' } })
  fireEvent.submit(dialog.querySelector('form'))
  await waitFor(() => expect(roleApi.update).toHaveBeenCalledWith('41', expect.objectContaining({ name: 'Senior Academic Reviewer' })))
  expect(roleApi.create).toHaveBeenCalledOnce()
})

test('create-only access cannot edit or delete roles', async () => {
  fixture.denied=['edit','delete']
  accessGovernance.bootstrap.mockResolvedValue({roles:[{id:41,name:'Actual Reviewer',code:'REVIEWER',status:'Active',permissions:{}}],designations:[],staffAssignments:[]})
  render(<RolesAndDesignations />)
  await screen.findByText('Actual Reviewer')
  expect(screen.getByRole('button', { name: /Edit Role Details/i }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: /Delete Custom Role/i }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Create New Role' }).disabled).toBe(false)
})

test.each([
  ['Librarian', 'LIBRARIAN', true],
  ['Lab Assistant', 'LAB_ASSISTANT', false],
])('college admin can create a separate %s role from its template', async (name, code, libraryView) => {
  if (libraryView) fixture.access = { permissions: { library: { view: true, create: true, edit: true, delete: false, export: true } } }
  roleApi.create.mockResolvedValue({ roleId: 55, roleCode: `COLLEGE_7_${code}` })
  render(<RolesAndDesignations />)
  await screen.findByText(/No.*roles/i)
  fireEvent.click(screen.getByRole('button', { name: 'Create New Role' }))
  const dialog = screen.getByRole('dialog', { name: 'Access Role' })
  fireEvent.change(within(dialog).getByLabelText('Quick Select Standard Role Template'), { target: { value: name } })
  fireEvent.submit(dialog.querySelector('form'))
  await waitFor(() => expect(roleApi.create).toHaveBeenCalledOnce())
  const [payload] = roleApi.create.mock.calls[0]
  expect(payload).toMatchObject({ name, code })
  expect(JSON.parse(payload.permissions).library.view).toBe(libraryView)
  await screen.findByText(`COLLEGE_7_${code}`)
})

test('college changes close access drafts before loading another college', async () => {
  const page = render(<RolesAndDesignations />)
  await screen.findByText(/No.*roles/i)
  fireEvent.click(screen.getByRole('button', { name: 'Create New Role' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  fixture.collegeId='8'
  page.rerender(<RolesAndDesignations />)
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(accessGovernance.bootstrap).toHaveBeenCalledWith('8'))
})

test('module permissions can be saved and read-only access cannot modify them', async () => {
  accessGovernance.bootstrap.mockResolvedValue({roles:[{id:41,name:'Reviewer',code:'REVIEWER',status:'Active',permissions:{}}],designations:[],staffAssignments:[]})
  roleApi.update.mockResolvedValue({ id: 41 })
  const mounted = render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: 'Configure Permissions' }))
  let dialog = screen.getByRole('dialog', { name: 'Module Permissions' })
  fireEvent.click(within(dialog).getAllByRole('checkbox')[0])
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save & Apply Permission Matrix' }))
  await waitFor(() => expect(roleApi.update).toHaveBeenCalledOnce())
  expect(roleApi.update.mock.calls[0][0]).toBe('41')
  expect(Object.values(JSON.parse(roleApi.update.mock.calls[0][1].permissions)).some(value => value.view)).toBe(true)
  mounted.unmount()
  fixture.denied=['edit','create','delete']
  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: 'Configure Permissions' }))
  dialog = screen.getByRole('dialog', { name: 'Module Permissions' })
  expect(within(dialog).getAllByRole('checkbox').every(input => input.disabled)).toBe(true)
  expect(within(dialog).getByRole('button', { name: 'Save & Apply Permission Matrix' }).disabled).toBe(true)
})

test('role deletion retains a dependency error and supports a confirmed retry', async () => {
  accessGovernance.bootstrap.mockResolvedValue({roles:[{id:41,name:'Reviewer',code:'REVIEWER',status:'Active',permissions:{}}],designations:[],staffAssignments:[]})
  roleApi.delete.mockRejectedValueOnce(new Error('Dependent records')).mockResolvedValue({})
  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Custom Role' }))
  const dialog = screen.getByRole('dialog', { name: 'Delete Role' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm & Delete' }))
  await within(dialog).findByText('Dependent records')
  expect(screen.getByRole('cell', { name: 'REVIEWER' })).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm & Delete' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(roleApi.delete).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('cell', { name: 'REVIEWER' })).toBeNull()
})

test('designation create, edit and delete retain the backend identity', async () => {
  const data = { roles: [], designations: [], staffAssignments: [] }
  accessGovernance.bootstrap.mockImplementation(async () => ({ ...data }))
  accessGovernance.saveDesignation.mockImplementation(async value => { const saved = { ...value, id: 42 }; data.designations = [saved]; return saved })
  accessGovernance.deleteDesignation.mockImplementation(async () => { data.designations = [] })
  render(<RolesAndDesignations />)
  await screen.findByText(/No.*roles/i)
  fireEvent.click(screen.getByRole('button', { name: /Designations/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Add Designation' }))
  let dialog = screen.getByRole('dialog', { name: 'Designation' })
  expect(within(dialog).queryByLabelText('Default / Recommended Role')).toBeNull()
  fireEvent.change(within(dialog).getByLabelText('Designation Title'), { target: { value: 'Lecturer' } })
  fireEvent.change(within(dialog).getByLabelText('Designation Category'), { target: { value: 'Teaching' } })
  fireEvent.change(within(dialog).getByLabelText('Designation Hierarchy Level'), { target: { value: 'Band 3 (Faculty)' } })
  fireEvent.submit(dialog.querySelector('form'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(accessGovernance.saveDesignation).toHaveBeenCalledWith(expect.objectContaining({ title: 'Lecturer', defaultRole: '' }), '7')
  fireEvent.click(screen.getByRole('button', { name: 'Edit Designation' }))
  dialog = screen.getByRole('dialog', { name: 'Designation' })
  fireEvent.change(within(dialog).getByLabelText('Designation Title'), { target: { value: 'Senior Lecturer' } })
  fireEvent.submit(dialog.querySelector('form'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(accessGovernance.saveDesignation.mock.calls[1][0]).toMatchObject({ id: '42', title: 'Senior Lecturer' })
  fireEvent.click(screen.getByRole('button', { name: 'Delete Designation' }))
  dialog = screen.getByRole('dialog', { name: 'Delete Designation' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm & Delete' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(accessGovernance.deleteDesignation).toHaveBeenCalledWith('42', '7')
})

test('staff access uses employeeProfileId, explicit selections and refresh-only recovery', async () => {
  const member = { employeeProfileId: 19, userId: 99, fullName: 'Faculty One', employeeId: 'EMP-19', department: 'Engineering', scope: 'Department-scoped' }
  const data = { roles: [{ id: 3, name: 'Reviewer', code: 'REVIEWER', category: 'Academic', status: 'Active', permissions: {} }], designations: [{ id: 41, title: 'Lecturer', code: 'LEC', category: 'Teaching', level: 'Band 3 (Faculty)', status: 'Active' }], staffAssignments: [member] }
  accessGovernance.bootstrap.mockResolvedValue(data)
  accessGovernance.assignStaff.mockImplementation(async () => {
    accessGovernance.bootstrap.mockRejectedValueOnce(new Error('Refresh offline')).mockResolvedValue({ ...data, staffAssignments: [{ ...member, roleId: 3, designationId: 41, scope: 'Institution-wide', isExplicitlyAssigned: true }] })
    return { employeeProfileId: 19 }
  })
  render(<RolesAndDesignations />)
  await screen.findByText('Reviewer')
  fireEvent.click(screen.getByRole('button', { name: /Staff Access/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Assign Access' }))
  const dialog = screen.getByRole('dialog', { name: 'Assign Staff Access' })
  expect(within(dialog).getByLabelText('Official Designation').value).toBe('')
  expect(within(dialog).getByLabelText('System Access Role').value).toBe('')
  fireEvent.change(within(dialog).getByLabelText('Official Designation'), { target: { value: '41' } })
  fireEvent.change(within(dialog).getByLabelText('System Access Role'), { target: { value: '3' } })
  fireEvent.click(within(dialog).getByRole('radio', { name: /Institution-wide Scope/ }))
  fireEvent.submit(dialog.querySelector('form'))
  expect((await screen.findByRole('alert')).textContent).toContain('Refresh offline')
  expect(accessGovernance.assignStaff).toHaveBeenCalledWith('19', { roleId: '3', designationId: '41', scope: 'Institution-wide' }, '7')
  fireEvent.click(screen.getByRole('button', { name: 'Retry Server Sync' }))
  await screen.findByText('Faculty One')
  expect(accessGovernance.assignStaff).toHaveBeenCalledOnce()
})

test('roles table orders strictly by hierarchy level and left-aligns role title and hierarchy columns', async () => {
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [
      { id: 5, name: 'Student Access', code: 'STUDENT', category: 'Student', level: 'Level 5 (End User)', status: 'Active', permissions: {} },
      { id: 4, name: 'Senior Room Management Coordinator', code: 'SENIOR_ROOM_MANAGEMENT_COORDINATOR', category: 'Administrative', level: 'Level 4 (Administrative Staff)', status: 'Active', permissions: {} },
      { id: 3, name: 'Faculty', code: 'FACULTY', category: 'Academic', level: 'Level 4 (Academic Staff)', status: 'Active', permissions: {} },
      { id: 2, name: 'HOD', code: 'HOD', category: 'Academic', level: 'Level 3 (Department Leadership)', status: 'Active', permissions: {} },
      { id: 1, name: 'Examination Controller', code: 'EXAM_CONTROLLER', category: 'Administrative', level: 'Level 2 (Executive Leadership)', status: 'Active', permissions: {} },
    ],
    designations: [],
    staffAssignments: [],
  })

  render(<RolesAndDesignations />)
  await screen.findByText('Senior Room Management Coordinator')

  const table = screen.getByRole('table')
  const headers = within(table).getAllByRole('columnheader')
  expect(headers[0].className).toContain('rbac-col-left')
  expect(headers[3].className).toContain('rbac-col-left')

  const rows = within(table).getAllByRole('row').slice(1)
  const orderedNames = rows.map((row) => within(row).getAllByRole('cell')[0].textContent.trim())
  expect(orderedNames).toEqual([
    'Examination Controller',
    'HOD',
    'Faculty',
    'Senior Room Management Coordinator',
    'Student Access',
  ])
  expect(within(rows[3]).getAllByRole('cell')[0].className).toContain('rbac-col-left')
  expect(within(rows[3]).getAllByRole('cell')[3].className).toContain('rbac-col-left')
})

test('create access role auto-fetches code, category, level, description, and starter permissions while respecting manual overrides', async () => {
  roleApi.create.mockResolvedValue({ roleId: 55 })
  render(<RolesAndDesignations />)
  await screen.findByText(/No.*roles/i)

  fireEvent.click(screen.getByRole('button', { name: 'Create New Role' }))
  const dialog = screen.getByRole('dialog', { name: 'Access Role' })

  const templateSelect = within(dialog).getByLabelText('Quick Select Standard Role Template')
  expect(within(templateSelect).queryByRole('option', { name: /Super Administrator/i })).toBeNull()

  const levelSelect = within(dialog).getByLabelText('Role Hierarchy Level')
  expect(within(levelSelect).queryByRole('option', { name: /Level 1/i })).toBeNull()

  fireEvent.change(within(dialog).getByLabelText('Role Name'), { target: { value: 'Senior Room Management Coordinator' } })
  expect(within(dialog).getByLabelText('Role Code').value).toBe('SENIOR_ROOM_MANAGEMENT_COORDINATOR')
  expect(within(dialog).getByLabelText('Role Category').value).toBe('Administrative')
  expect(levelSelect.value).toBe('Level 4 (Administrative Staff)')
  expect(dialog.querySelector('textarea').value).toContain('campus classrooms')

  // Manual override on Category must persist if Role Name changes further
  fireEvent.change(within(dialog).getByLabelText('Role Category'), { target: { value: 'Academic' } })
  fireEvent.change(within(dialog).getByLabelText('Role Name'), { target: { value: 'Chief Room Management Coordinator' } })
  expect(within(dialog).getByLabelText('Role Category').value).toBe('Academic')
  expect(within(dialog).getByLabelText('Role Code').value).toBe('CHIEF_ROOM_MANAGEMENT_COORDINATOR')

  fireEvent.submit(dialog.querySelector('form'))
  await waitFor(() => expect(roleApi.create).toHaveBeenCalledOnce())
  expect(roleApi.create.mock.calls[0][0]).toMatchObject({
    name: 'Chief Room Management Coordinator',
    code: 'CHIEF_ROOM_MANAGEMENT_COORDINATOR',
    category: 'Academic',
    level: 'Level 4 (Administrative Staff)',
  })
})

test('unrecognized custom role keeps least-privilege 0 permissions and caps auto-generated code to 50 chars', async () => {
  render(<RolesAndDesignations />)
  await screen.findByText(/No.*roles/i)

  fireEvent.click(screen.getByRole('button', { name: 'Create New Role' }))
  const dialog = screen.getByRole('dialog', { name: 'Access Role' })

  expect(within(dialog).getByText(/Default \(0 Custom — Least Privilege\)/i)).toBeTruthy()
  fireEvent.change(within(dialog).getByLabelText('Role Name'), { target: { value: 'ertyu' } })
  expect(within(dialog).getByLabelText('Role Code').value).toBe('ERTYU')
  expect(within(dialog).getByText(/Default \(0 Custom — Least Privilege\)/i)).toBeTruthy()

  fireEvent.change(within(dialog).getByLabelText('Role Name'), {
    target: { value: 'Chief Institutional Operations and Academic Examination Coordinator' },
  })
  const generatedCode = within(dialog).getByLabelText('Role Code').value
  expect(generatedCode.length).toBeLessThanOrEqual(50)
  expect(generatedCode.endsWith('_')).toBe(false)
})

test('staff access summary counts only assigned staff and renders Default Scope for unassigned rows', async () => {
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [{ id: 3, name: 'Faculty', code: 'FACULTY', category: 'Academic', status: 'Active', permissions: {} }],
    designations: [{ id: 41, title: 'Assistant Professor', code: 'ASST_PROF', category: 'Teaching', level: 'Band 3 (Faculty)', status: 'Active' }],
    staffAssignments: [
      { employeeProfileId: 101, fullName: 'Assigned Teacher', employeeId: 'EMP-101', department: 'CSE', roleId: 3, designationId: 41, scope: 'Department-scoped', isExplicitlyAssigned: true },
      { employeeProfileId: 102, fullName: 'Unassigned Teacher', employeeId: 'EMP-102', department: 'CSE', roleId: null, designationId: null, scope: 'Department-scoped', isExplicitlyAssigned: false },
    ],
  })

  render(<RolesAndDesignations />)
  await screen.findByText('Faculty')

  const assignedCard = screen.getByText('ASSIGNED').closest('.compact-summary__item')
  const staffCard = screen.getByText('STAFF').closest('.compact-summary__item')
  expect(assignedCard.textContent).toContain('1')
  expect(staffCard.textContent).toContain('2')

  fireEvent.click(screen.getByRole('button', { name: /Staff Access/ }))
  const assignedRow = screen.getByText('Assigned Teacher').closest('tr')
  const unassignedRow = screen.getByText('Unassigned Teacher').closest('tr')
  expect(assignedRow.textContent).toContain('Department-scoped')
  expect(unassignedRow.textContent).toContain('Default Scope')
})

test('designations sort strictly by hierarchy band and auto-suggest category and band from title', async () => {
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [],
    designations: [
      { id: 12, title: 'Office Clerk', code: 'CLERK', category: 'Non-Teaching', level: 'Band 5 (Auxiliary Support)', status: 'Active' },
      { id: 10, title: 'Principal', code: 'PRINCIPAL', category: 'Teaching', level: 'Band 1 (Executive)', status: 'Active' },
      { id: 11, title: 'Assistant Professor', code: 'ASST_PROF', category: 'Teaching', level: 'Band 3 (Faculty)', status: 'Active' },
    ],
    staffAssignments: [],
  })

  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Designations/ }))

  const table = screen.getByRole('table')
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent.trim())).toEqual([
    'Principal',
    'Assistant Professor',
    'Office Clerk',
  ])

  fireEvent.click(screen.getByRole('button', { name: 'Add Designation' }))
  const dialog = screen.getByRole('dialog', { name: 'Designation' })
  fireEvent.change(within(dialog).getByLabelText('Designation Title'), { target: { value: 'Lab Instructor' } })
  expect(within(dialog).getByLabelText('Designation Code').value).toBe('LAB_INSTRUCTOR')
  expect(within(dialog).getByLabelText('Designation Category').value).toBe('Non-Teaching')
  expect(within(dialog).getByLabelText('Designation Hierarchy Level').value).toBe('Band 4 (Technical Support)')
})

test('permissions matrix quick preset buttons populate permissions cleanly', async () => {
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [{ id: 41, name: 'Department Lead', code: 'HOD', category: 'Academic', status: 'Active', permissions: {} }],
    designations: [],
    staffAssignments: [],
  })

  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Configure Permissions/i }))
  const dialog = screen.getByRole('dialog', { name: 'Module Permissions' })

  const totalVisibleActions = within(dialog).getAllByRole('checkbox').length
  fireEvent.click(within(dialog).getByRole('button', { name: 'Read Only' }))
  const permissionChecks = within(dialog).getAllByRole('checkbox')
  const grantedReadOnlyActions = permissionChecks.filter(input => input.checked).length
  expect(grantedReadOnlyActions).toBeGreaterThan(0)
  expect(permissionChecks.filter(input => /(Create|Edit|Delete)$/.test(input.getAttribute('aria-label') || '')).every(input => !input.checked)).toBe(true)
  expect(within(dialog).getByText(`${grantedReadOnlyActions} of ${totalVisibleActions} Actions Granted`)).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Full Access' }))
  expect(permissionChecks.every(input => input.checked)).toBe(true)
  expect(within(dialog).getByText(`${totalVisibleActions} of ${totalVisibleActions} Actions Granted`)).toBeTruthy()
})

test('student and faculty roles show only their scoped portal screens in the permission matrix', async () => {
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [
      { id: 51, name: 'Student', code: 'STUDENT', category: 'Academic', level: 'Level 5 (Standard)', status: 'Active', permissions: {} },
      { id: 52, name: 'Faculty', code: 'FACULTY', category: 'Teaching', level: 'Level 4 (Departmental)', status: 'Active', permissions: {} },
    ],
    designations: [],
    staffAssignments: [],
  })

  render(<RolesAndDesignations />)
  const table = await screen.findByRole('table')
  const studentRow = within(table).getByText('Student').closest('tr')
  const facultyRow = within(table).getByText('Faculty').closest('tr')

  fireEvent.click(within(studentRow).getByRole('button', { name: /Configure Permissions/i }))

  let dialog = screen.getByRole('dialog', { name: 'Module Permissions' })
  expect(within(dialog).getByText('My Profile & Password Setup')).toBeTruthy()
  expect(within(dialog).getByText('Fee Management')).toBeTruthy()
  expect(within(dialog).queryByText('Colleges & Institutions')).toBeNull()
  expect(within(dialog).queryByText('Faculty Payroll')).toBeNull()
  expect(within(dialog).getByRole('button', { name: 'CR / Class Rep' })).toBeTruthy()

  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  fireEvent.click(within(facultyRow).getByRole('button', { name: /Configure Permissions/i }))

  dialog = screen.getByRole('dialog', { name: 'Module Permissions' })
  expect(within(dialog).getByText('Marks Entry')).toBeTruthy()
  expect(within(dialog).queryByText('Colleges & Institutions')).toBeNull()
})

test('student access tab displays only enrolled and approved students, avoids duplicates, and stays separate from staff access', async () => {
  accessGovernance.getStudentAccess = vi.fn().mockResolvedValue([
    {
      studentId: 101,
      admissionId: 501,
      studentName: 'Aarav Sharma',
      rollNumber: '26CS001',
      admissionNumber: 'ADM2026001',
      branch: 'Computer Science & Engineering',
      section: 'Section A',
      academicYear: '2026-27',
      mobile: '9876543210',
      email: 'aarav@college.edu',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
    },
    {
      studentId: 101,
      admissionId: 501,
      studentName: 'Aarav Sharma',
      rollNumber: '26CS001',
      admissionNumber: 'ADM2026001',
      branch: 'Computer Science & Engineering',
      section: 'Section A',
      academicYear: '2026-27',
      mobile: '9876543210',
      email: 'aarav@college.edu',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
    },
    {
      studentId: 102,
      admissionId: 502,
      studentName: 'Pending Student',
      admissionNumber: 'ADM2026002',
      branch: 'ECE',
      approvalStatus: 'Pending',
      enrollmentStatus: 'Enrolled',
    },
    {
      studentId: 103,
      admissionId: 503,
      studentName: 'Rejected Student',
      admissionNumber: 'ADM2026003',
      branch: 'ECE',
      approvalStatus: 'Rejected',
      enrollmentStatus: 'Enrolled',
    },
    {
      studentId: 104,
      admissionId: 504,
      studentName: 'Not Enrolled Student',
      admissionNumber: 'ADM2026004',
      branch: 'CSE',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Not Enrolled',
    },
  ])

  accessGovernance.bootstrap.mockResolvedValue({
    roles: [{ id: 3, name: 'Faculty', code: 'FACULTY', category: 'Academic', status: 'Active', permissions: {} }],
    designations: [{ id: 41, title: 'Assistant Professor', code: 'ASST_PROF', category: 'Teaching', level: 'Band 3 (Faculty)', status: 'Active' }],
    staffAssignments: [
      { employeeProfileId: 19, userId: 99, fullName: 'Dr. Meera Rao', employeeId: 'FAC019', department: 'CSE', roleId: 3, designationId: 41, scope: 'Department-scoped', isExplicitlyAssigned: true },
      { employeeProfileId: 20, userId: 100, fullName: 'Kiran Lab Tech', employeeId: 'LAB020', department: 'ECE', roleId: 3, designationId: 41, scope: 'Department-scoped', isExplicitlyAssigned: true },
    ],
    studentAccess: [],
  })

  render(<RolesAndDesignations />)
  await screen.findByText('Faculty')

  // Staff Access shows only teaching/non-teaching staff
  fireEvent.click(screen.getByRole('button', { name: /Staff Access/ }))
  expect(screen.getByText('Dr. Meera Rao')).toBeTruthy()
  expect(screen.getByText('Kiran Lab Tech')).toBeTruthy()
  expect(screen.queryByText('Aarav Sharma')).toBeNull()

  // Student Access fetches dynamically and shows only unique Enrolled + Approved students
  fireEvent.click(screen.getByRole('button', { name: /Student Access/ }))
  await waitFor(() => expect(accessGovernance.getStudentAccess).toHaveBeenCalledWith('7'))
  const table = await screen.findByRole('table')
  expect(within(table).getAllByText('Aarav Sharma')).toHaveLength(1)
  expect(within(table).getByText('26CS001')).toBeTruthy()
  expect(within(table).getByText('ADM2026001')).toBeTruthy()
  expect(within(table).getByText('Computer Science & Engineering')).toBeTruthy()
  expect(within(table).getByText('Section A')).toBeTruthy()
  expect(within(table).getByText('2026-27')).toBeTruthy()
  expect(within(table).getByText('9876543210')).toBeTruthy()
  expect(within(table).getByText('aarav@college.edu')).toBeTruthy()
  expect(within(table).getByText('Approved')).toBeTruthy()
  expect(within(table).getByText('Enrolled')).toBeTruthy()

  expect(within(table).queryByText('Pending Student')).toBeNull()
  expect(within(table).queryByText('Rejected Student')).toBeNull()
  expect(within(table).queryByText('Not Enrolled Student')).toBeNull()
  expect(within(table).queryByText('Dr. Meera Rao')).toBeNull()
  expect(within(table).queryByText('Kiran Lab Tech')).toBeNull()

  delete accessGovernance.getStudentAccess
})

test('student access supports branch, section, academic year, search filters, and dynamic status refresh', async () => {
  const cseStudent = {
    studentId: 201,
    admissionId: 601,
    studentName: 'Aarav Sharma',
    rollNumber: '26CS001',
    admissionNumber: 'ADM2026001',
    branch: 'CSE',
    section: 'Section A',
    academicYear: '2026-27',
    mobile: '9876543210',
    email: 'aarav@college.edu',
    approvalStatus: 'Approved',
    enrollmentStatus: 'Enrolled',
  }
  const eceStudent = {
    studentId: 202,
    admissionId: 602,
    studentName: 'Divya Mandava',
    rollNumber: '26EC001',
    admissionNumber: 'ADM2026002',
    branch: 'ECE',
    section: 'Section B',
    academicYear: '2025-26',
    mobile: '9849988776',
    email: 'divya@college.edu',
    approvalStatus: 'Approved',
    enrollmentStatus: 'Enrolled',
  }
  const newlyApprovedStudent = {
    studentId: 203,
    admissionId: 603,
    studentName: 'Karthik Reddy',
    rollNumber: '26CS002',
    admissionNumber: 'ADM2026003',
    branch: 'CSE',
    section: 'Section A',
    academicYear: '2026-27',
    mobile: '9848012345',
    email: 'karthik@college.edu',
    approvalStatus: 'Approved',
    enrollmentStatus: 'Enrolled',
  }

  accessGovernance.getStudentAccess = vi.fn()
    .mockResolvedValueOnce([cseStudent, eceStudent])
    .mockResolvedValueOnce([
      { ...cseStudent, enrollmentStatus: 'Not Enrolled' },
      eceStudent,
      newlyApprovedStudent,
    ])
  accessGovernance.bootstrap.mockResolvedValue({ roles: [], designations: [], staffAssignments: [], studentAccess: [] })

  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Student Access/ }))
  await screen.findByText('Aarav Sharma')
  expect(screen.getByText('Divya Mandava')).toBeTruthy()

  // Branch filter
  fireEvent.change(screen.getByLabelText('Filter students by branch'), { target: { value: 'CSE' } })
  expect(screen.getByText('Aarav Sharma')).toBeTruthy()
  expect(screen.queryByText('Divya Mandava')).toBeNull()

  // Reset branch filter and test Section + Academic Year + Search
  fireEvent.change(screen.getByLabelText('Filter students by branch'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Filter students by section'), { target: { value: 'Section B' } })
  expect(screen.getByText('Divya Mandava')).toBeTruthy()
  expect(screen.queryByText('Aarav Sharma')).toBeNull()

  fireEvent.change(screen.getByLabelText('Filter students by section'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Filter students by academic year'), { target: { value: '2026-27' } })
  expect(screen.getByText('Aarav Sharma')).toBeTruthy()
  expect(screen.queryByText('Divya Mandava')).toBeNull()

  fireEvent.change(screen.getByLabelText('Filter students by academic year'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Search students'), { target: { value: '26EC001' } })
  expect(screen.getByText('Divya Mandava')).toBeTruthy()
  expect(screen.queryByText('Aarav Sharma')).toBeNull()
  fireEvent.change(screen.getByLabelText('Search students'), { target: { value: '' } })

  // Dynamic refresh reflects updated enrollment/approval eligibility
  fireEvent.click(screen.getByRole('button', { name: /Refresh Students/i }))
  await screen.findByText('Karthik Reddy')
  expect(screen.getByText('Divya Mandava')).toBeTruthy()
  expect(screen.queryByText('Aarav Sharma')).toBeNull()

  delete accessGovernance.getStudentAccess
})

test('student access displays allocated roll numbers and shows Not Allotted only when roll number is genuinely missing', async () => {
  accessGovernance.getStudentAccess = vi.fn().mockResolvedValue([
    {
      studentId: 301,
      admissionId: 701,
      studentName: 'Suresh Yanamala',
      rollNumber: '26CSE001',
      admissionNumber: 'ADM2026002',
      branch: 'CSE',
      section: 'Section A',
      academicYear: '2026-27',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
    },
    {
      studentId: 302,
      admissionId: 702,
      studentName: 'Poorna Sai',
      rollNumber: null,
      studentCode: 'ADM2026088',
      admissionNumber: 'ADM2026088',
      branch: 'CSE',
      section: 'Section A',
      academicYear: '2026-27',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
    },
  ])
  accessGovernance.bootstrap.mockResolvedValue({ roles: [], designations: [], staffAssignments: [], studentAccess: [] })

  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Student Access/ }))

  const table = await screen.findByRole('table')
  expect(within(table).getByText('26CSE001')).toBeTruthy()
  expect(within(table).getByText('Not Allotted')).toBeTruthy()

  delete accessGovernance.getStudentAccess
})

test('student access supports approve, reject with reason, and reconsider without an Assign Roll No button', async () => {
  const initialRows = [
    {
      studentId: 25,
      admissionId: 88,
      studentName: 'Poorna Sai',
      rollNumber: '26CSE002',
      studentCode: '26CSE002',
      admissionNumber: 'ADM2026088',
      registrationNumber: 'REG-2026-468699',
      branch: 'CSE',
      section: 'Section A',
      academicYear: '2026-27',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
      accessApprovalStatus: 'Pending',
    },
  ]

  let serverRows = initialRows.map(row => ({ ...row }))
  accessGovernance.getStudentAccess = vi.fn(async () => serverRows.map(row => ({ ...row })))
  accessGovernance.approveStudentAccess = vi.fn(async () => {
    serverRows = [{ ...serverRows[0], accessApprovalStatus: 'Approved' }]
    return serverRows[0]
  })
  accessGovernance.rejectStudentAccess = vi.fn(async (_id, _cid, reason) => {
    serverRows = [{ ...serverRows[0], accessApprovalStatus: 'Rejected', accessRejectionReason: reason }]
    return serverRows[0]
  })
  accessGovernance.reconsiderStudentAccess = vi.fn(async (_id, _cid, notes) => {
    serverRows = [{ ...serverRows[0], accessApprovalStatus: 'Resubmitted', accessRejectionReason: null, accessResubmissionNotes: notes }]
    return serverRows[0]
  })
  accessGovernance.bootstrap.mockResolvedValue({ roles: [], designations: [], staffAssignments: [], studentAccess: [] })

  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Student Access/ }))
  const table = await screen.findByRole('table')

  // Roll number allocated in Student Profiles is displayed; no Assign Roll No button exists
  expect(within(table).getByText('26CSE002')).toBeTruthy()
  expect(within(table).queryByRole('button', { name: /Assign roll number/i })).toBeNull()

  // 1. Approve student access
  fireEvent.click(within(table).getByRole('button', { name: 'Approve access for Poorna Sai' }))
  await waitFor(() => expect(accessGovernance.approveStudentAccess).toHaveBeenCalledWith(25, '7'))
  expect(within(table).getByText('Access: Approved')).toBeTruthy()

  // 2. Reject captures mandatory reason, and Reconsider reopens rejected access
  fireEvent.click(within(table).getByRole('button', { name: 'Reject access for Poorna Sai' }))
  const rejectDialog = await screen.findByRole('dialog')
  fireEvent.click(within(rejectDialog).getByRole('button', { name: /Confirm Rejection/ }))
  expect(await within(rejectDialog).findByText('Rejection reason is required.')).toBeTruthy()
  fireEvent.change(within(rejectDialog).getByLabelText(/Rejection Reason/), { target: { value: 'Incomplete verification' } })
  fireEvent.click(within(rejectDialog).getByRole('button', { name: /Confirm Rejection/ }))
  await waitFor(() => expect(accessGovernance.rejectStudentAccess).toHaveBeenCalledWith(25, '7', 'Incomplete verification'))
  await waitFor(() => expect(within(table).getByText('Access: Rejected')).toBeTruthy())
  expect(within(table).getByText('Incomplete verification')).toBeTruthy()

  fireEvent.click(within(table).getByRole('button', { name: 'Reconsider access for Poorna Sai' }))
  const reconsiderDialog = await screen.findByRole('dialog')
  fireEvent.change(within(reconsiderDialog).getByLabelText(/Resubmission Notes/), { target: { value: 'Re-verified ID proof' } })
  fireEvent.click(within(reconsiderDialog).getByRole('button', { name: /Resubmit for Review/ }))
  await waitFor(() => expect(accessGovernance.reconsiderStudentAccess).toHaveBeenCalledWith(25, '7', 'Re-verified ID proof'))
  await waitFor(() => expect(within(table).getByText('Access: Resubmitted')).toBeTruthy())

  delete accessGovernance.getStudentAccess
  delete accessGovernance.approveStudentAccess
  delete accessGovernance.rejectStudentAccess
  delete accessGovernance.reconsiderStudentAccess
})

test('student access details modal fetches profile and admission data, renders roll/details, and handles approve and confirmed reject with refresh', async () => {
  let serverRows = [
    {
      studentId: 25,
      admissionId: 88,
      studentName: 'Poorna Sai',
      rollNumber: '26REC0503',
      studentCode: '26REC0503',
      admissionNumber: 'ADM2026088',
      registrationNumber: 'REG-2026-468699',
      course: 'B.Tech',
      department: 'Engineering',
      branch: 'CSE',
      section: 'Section A',
      academicYear: '2026-27',
      semester: 2,
      mobile: '9876543210',
      email: 'poorna@example.com',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
      accessApprovalStatus: 'Pending',
      accountStatus: 'Active',
    },
    {
      studentId: 99,
      admissionId: 199,
      studentName: 'Pending Roll Student',
      rollNumber: null,
      studentCode: 'ADM2026199',
      admissionNumber: 'ADM2026199',
      registrationNumber: 'REG-2026-999111',
      branch: 'CSE',
      academicYear: '2026-27',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
      accessApprovalStatus: 'Pending',
    },
  ]

  studentProfilesApi.preview.mockResolvedValue({
    summary: { rollNumber: '26REC0503', admissionNumber: 'ADM2026088', registrationNumber: 'REG-2026-468699' },
    personal: { fullName: 'Poorna Sai', gender: 'Male', dob: '2005-04-12', bloodGroup: 'O+', nationality: 'Indian' },
    contact: { mobile: '9876543210', email: 'poorna@example.com', currentAddress: { line1: '12 Main Rd', city: 'Anantapur', state: 'AP', pincode: '515001' } },
    academic: { rollNumber: '26REC0503', course: 'B.Tech', department: 'Engineering', branch: 'CSE', section: 'Section A', academicYear: '2026-27', semester: 2 },
  })
  studentAdmissionApi.getById.mockResolvedValue({
    admissionId: 88,
    application: { admissionNumber: 'ADM2026088', registrationNumber: 'REG-2026-468699' },
    academic: { admissionType: 'Regular', quota: 'Convener' },
  })
  studentParentApi.get.mockResolvedValue({
    father: { name: 'Rama Rao', mobile: '9876500001' },
    mother: { name: 'Lakshmi', mobile: '9876500002' },
  })

  accessGovernance.getStudentAccess = vi.fn(async () => serverRows.map(r => ({ ...r })))
  accessGovernance.approveStudentAccess = vi.fn(async (id) => {
    serverRows = serverRows.map(r => r.studentId === id ? { ...r, accessApprovalStatus: 'Approved' } : r)
    return serverRows.find(r => r.studentId === id)
  })
  accessGovernance.rejectStudentAccess = vi.fn(async (id, _cid, reason) => {
    serverRows = serverRows.map(r => r.studentId === id ? { ...r, accessApprovalStatus: 'Rejected', accessRejectionReason: reason } : r)
    return serverRows.find(r => r.studentId === id)
  })
  accessGovernance.bootstrap.mockResolvedValue({ roles: [], designations: [], staffAssignments: [], studentAccess: [] })

  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: /Student Access/ }))
  const table = await screen.findByRole('table')

  fireEvent.click(within(table).getByRole('button', { name: 'View student details for Poorna Sai' }))
  const detailDialog = await screen.findByRole('dialog', { name: 'Student Details' })

  await waitFor(() => {
    expect(studentProfilesApi.preview).toHaveBeenCalledWith(25)
    expect(studentAdmissionApi.getById).toHaveBeenCalledWith(88)
    expect(studentParentApi.get).toHaveBeenCalledWith(25)
  })
  expect(await within(detailDialog).findByText('Academic & Enrollment')).toBeTruthy()
  expect(within(detailDialog).getByText('Access Governance')).toBeTruthy()
  expect(within(detailDialog).getByText('26REC0503')).toBeTruthy()
  expect(within(detailDialog).getByText('ADM2026088')).toBeTruthy()
  expect(within(detailDialog).getByText('Semester 2')).toBeTruthy()
  expect(within(detailDialog).getByText('Convener')).toBeTruthy()
  expect(within(detailDialog).queryByText(/Personal & Contact Information/i)).toBeNull()
  expect(within(detailDialog).queryByText(/Parent \/ Guardian Details/i)).toBeNull()
  expect(within(detailDialog).queryByText('12 Main Rd, Anantapur, AP, 515001')).toBeNull()
  expect(within(detailDialog).queryByText('9876543210')).toBeNull()
  expect(within(detailDialog).queryByText('poorna@example.com')).toBeNull()
  expect(within(detailDialog).queryByText('Blood Group')).toBeNull()
  expect(within(detailDialog).queryByText('Date of Birth')).toBeNull()
  expect(within(detailDialog).queryByText('Nationality')).toBeNull()

  // Approve from bottom of details modal refreshes list & updates current approval status
  fireEvent.click(within(detailDialog).getByRole('button', { name: /^Approve$/ }))
  await waitFor(() => expect(accessGovernance.approveStudentAccess).toHaveBeenCalledWith(25, '7'))
  await waitFor(() => expect(accessGovernance.getStudentAccess).toHaveBeenCalledTimes(2))
  await waitFor(() => expect(within(detailDialog).getAllByText('Access: Approved').length).toBeGreaterThan(0))

  // Reject from details modal requires confirmation dialog before calling API
  fireEvent.click(within(detailDialog).getByRole('button', { name: /^Reject$/ }))
  expect(accessGovernance.rejectStudentAccess).not.toHaveBeenCalled()
  const rejectDialog = await screen.findByRole('dialog', { name: 'Reject Student Access' })
  fireEvent.change(within(rejectDialog).getByLabelText(/Rejection Reason/), { target: { value: 'Missing transfer certificate' } })
  fireEvent.click(within(rejectDialog).getByRole('button', { name: /Confirm Rejection/ }))
  await waitFor(() => expect(accessGovernance.rejectStudentAccess).toHaveBeenCalledWith(25, '7', 'Missing transfer certificate'))
  await waitFor(() => expect(accessGovernance.getStudentAccess).toHaveBeenCalledTimes(3))
  await waitFor(() => expect(within(detailDialog).getAllByText('Access: Rejected').length).toBeGreaterThan(0))

  // Close and verify unallocated student shows Not Allotted without using Admission Number as Roll Number
  fireEvent.click(within(detailDialog).getByRole('button', { name: /^Close$/ }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Student Details' })).toBeNull())

  studentProfilesApi.preview.mockResolvedValueOnce({
    summary: { rollNumber: null, admissionNumber: 'ADM2026199', registrationNumber: 'REG-2026-999111' },
    academic: { branch: 'CSE', academicYear: '2026-27' },
  })
  studentAdmissionApi.getById.mockResolvedValueOnce({ admissionId: 199 })
  studentParentApi.get.mockResolvedValueOnce(null)
  fireEvent.click(within(table).getByRole('button', { name: 'View student details for Pending Roll Student' }))
  const secondDialog = await screen.findByRole('dialog', { name: 'Student Details' })
  await waitFor(() => expect(studentProfilesApi.preview).toHaveBeenCalledWith(99))
  expect(within(secondDialog).getByText('Not Allotted')).toBeTruthy()
  expect(within(secondDialog).getByText('ADM2026199')).toBeTruthy()

  delete accessGovernance.getStudentAccess
  delete accessGovernance.approveStudentAccess
  delete accessGovernance.rejectStudentAccess
})

test('roles table displays Assigned Users column with 0 Users, 1 User, and 2 Users including staff and active students', async () => {
  accessGovernance.bootstrap.mockResolvedValue({
    roles: [
      { id: 3, name: 'Teaching Faculty', code: 'FACULTY', category: 'Academic', level: 'Level 4 (Academic Staff)', status: 'Active', permissions: {} },
      { id: 4, name: 'Department Head', code: 'HOD', category: 'Academic', level: 'Level 3 (Department Leadership)', status: 'Active', permissions: {} },
      { id: 5, name: 'Student Access Role', code: 'STUDENT', category: 'Student', level: 'Level 5 (End User)', status: 'Active', permissions: {} },
    ],
    designations: [],
    staffAssignments: [
      { employeeProfileId: 101, userId: 1001, fullName: 'Prof. One', roleId: 3, designationId: 41, isExplicitlyAssigned: true },
    ],
    studentAccess: [
      { studentId: 201, admissionId: 501, userId: 2001, studentName: 'Aarav', approvalStatus: 'Approved', enrollmentStatus: 'Enrolled', accessApprovalStatus: 'Approved', accountStatus: 'Active', roleId: 5 },
      { studentId: 202, admissionId: 502, userId: 2002, studentName: 'Divya', approvalStatus: 'Approved', enrollmentStatus: 'Enrolled', accessApprovalStatus: 'Approved', accountStatus: 'Active', roleId: 5 },
      { studentId: 203, admissionId: 503, userId: 2003, studentName: 'Rejected Student', approvalStatus: 'Approved', enrollmentStatus: 'Enrolled', accessApprovalStatus: 'Rejected', accountStatus: 'Active', roleId: 5 },
      { studentId: 204, admissionId: 504, userId: null, studentName: 'Unprovisioned Student', approvalStatus: 'Approved', enrollmentStatus: 'Enrolled', accessApprovalStatus: 'Pending', accountStatus: 'Not Provisioned', roleId: null },
    ],
  })

  render(<RolesAndDesignations />)
  await screen.findByText('Department Head')

  const table = screen.getByRole('table')
  expect(within(table).getByRole('columnheader', { name: 'Assigned Users' })).toBeTruthy()
  expect(within(table).queryByRole('columnheader', { name: 'Assigned Staff' })).toBeNull()

  const hodRow = within(table).getByText('Department Head', { selector: '.rbac-profile-title' }).closest('tr')
  const facultyRow = within(table).getByText('Teaching Faculty', { selector: '.rbac-profile-title' }).closest('tr')
  const studentRow = within(table).getByText('Student Access Role', { selector: '.rbac-profile-title' }).closest('tr')

  expect(within(hodRow).getByText('0 Users')).toBeTruthy()
  expect(within(facultyRow).getByText('1 User')).toBeTruthy()
  expect(within(studentRow).getByText('2 Users')).toBeTruthy()
})

test('granting and revoking Student Access updates the Student role Assigned Users count', async () => {
  let serverRoles = [
    { id: 3, name: 'Teaching Faculty', code: 'FACULTY', category: 'Academic', level: 'Level 4 (Academic Staff)', status: 'Active', userCount: 1, permissions: {} },
    { id: 5, name: 'Student Access Role', code: 'STUDENT', category: 'Student', level: 'Level 5 (End User)', status: 'Active', userCount: 0, permissions: {} },
  ]
  let serverStudents = [
    {
      studentId: 25,
      admissionId: 88,
      userId: 501,
      studentName: 'Poorna Sai',
      rollNumber: '26CSE002',
      admissionNumber: 'ADM2026088',
      branch: 'CSE',
      section: 'Section A',
      academicYear: '2026-27',
      approvalStatus: 'Approved',
      enrollmentStatus: 'Enrolled',
      accessApprovalStatus: 'Rejected',
      accessRejectionReason: 'Needs review',
      accountStatus: 'Active',
      roleId: null,
    },
  ]

  accessGovernance.bootstrap.mockImplementation(async () => ({
    roles: serverRoles.map(r => ({ ...r })),
    designations: [],
    staffAssignments: [{ employeeProfileId: 101, userId: 1001, fullName: 'Prof. One', roleId: 3, isExplicitlyAssigned: true }],
    studentAccess: serverStudents.map(s => ({ ...s })),
  }))
  accessGovernance.getRoles = vi.fn(async () => serverRoles.map(r => ({ ...r })))
  accessGovernance.getStudentAccess = vi.fn(async () => serverStudents.map(s => ({ ...s })))
  accessGovernance.approveStudentAccess = vi.fn(async (id) => {
    serverStudents = serverStudents.map(s => s.studentId === id ? { ...s, accessApprovalStatus: 'Approved', accessRejectionReason: null, roleId: 5 } : s)
    serverRoles = serverRoles.map(r => r.id === 5 ? { ...r, userCount: 1 } : r)
    return serverStudents[0]
  })
  accessGovernance.rejectStudentAccess = vi.fn(async (id, _cid, reason) => {
    serverStudents = serverStudents.map(s => s.studentId === id ? { ...s, accessApprovalStatus: 'Rejected', accessRejectionReason: reason, roleId: null } : s)
    serverRoles = serverRoles.map(r => r.id === 5 ? { ...r, userCount: 0 } : r)
    return serverStudents[0]
  })

  render(<RolesAndDesignations />)
  await screen.findByText('Student Access Role')
  expect(within(screen.getByText('Student Access Role', { selector: '.rbac-profile-title' }).closest('tr')).getByText('0 Users')).toBeTruthy()
  expect(within(screen.getByText('Teaching Faculty', { selector: '.rbac-profile-title' }).closest('tr')).getByText('1 User')).toBeTruthy()

  // Grant Student Access -> count updates to 1 User
  fireEvent.click(screen.getByRole('button', { name: /Student Access/ }))
  const studentTable = await screen.findByRole('table')
  fireEvent.click(within(studentTable).getByRole('button', { name: 'Approve access for Poorna Sai' }))
  await waitFor(() => expect(accessGovernance.getRoles).toHaveBeenCalledWith('7'))

  fireEvent.click(screen.getByRole('button', { name: /Roles & Permissions/ }))
  expect(within(screen.getByText('Student Access Role', { selector: '.rbac-profile-title' }).closest('tr')).getByText('1 User')).toBeTruthy()

  // Revoke (Reject) Student Access -> count updates back to 0 Users
  fireEvent.click(screen.getByRole('button', { name: /Student Access/ }))
  const studentTable2 = await screen.findByRole('table')
  fireEvent.click(within(studentTable2).getByRole('button', { name: 'Reject access for Poorna Sai' }))
  const rejectDialog = await screen.findByRole('dialog')
  fireEvent.change(within(rejectDialog).getByLabelText(/Rejection Reason/), { target: { value: 'Access revoked' } })
  fireEvent.click(within(rejectDialog).getByRole('button', { name: /Confirm Rejection/ }))
  await waitFor(() => expect(accessGovernance.rejectStudentAccess).toHaveBeenCalledWith(25, '7', 'Access revoked'))
  await waitFor(() => expect(accessGovernance.getRoles).toHaveBeenCalledTimes(2))

  fireEvent.click(screen.getByRole('button', { name: /Roles & Permissions/ }))
  expect(within(screen.getByText('Student Access Role', { selector: '.rbac-profile-title' }).closest('tr')).getByText('0 Users')).toBeTruthy()
  expect(within(screen.getByText('Teaching Faculty', { selector: '.rbac-profile-title' }).closest('tr')).getByText('1 User')).toBeTruthy()

  delete accessGovernance.getRoles
  delete accessGovernance.getStudentAccess
  delete accessGovernance.approveStudentAccess
  delete accessGovernance.rejectStudentAccess
})



test('Student Placement View saves, reopens and cannot grant management actions', async () => {
  accessGovernance.bootstrap.mockResolvedValue({ roles: [{ id: 41, name: 'Student', code: 'STUDENT', status: 'Active', permissions: { library: { view: true } } }], designations: [], staffAssignments: [] })
  roleApi.update.mockResolvedValue({ id: 41 })
  render(<RolesAndDesignations />)
  fireEvent.click(await screen.findByRole('button', { name: 'Configure Permissions' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Module Permissions' }))
  const view = dialog.getByLabelText('Placement View')
  expect(view.checked).toBe(false)
  for (const action of ['Create', 'Edit', 'Delete', 'Export']) {
    expect(dialog.getByLabelText('Placement ' + action).disabled).toBe(true)
  }
  fireEvent.click(view)
  fireEvent.click(dialog.getByText('Save & Apply Permission Matrix'))
  await waitFor(() => expect(roleApi.update).toHaveBeenCalledOnce())
  const saved = JSON.parse(roleApi.update.mock.calls[0][1].permissions)
  expect(saved.placement).toEqual({ view: true, create: false, edit: false, delete: false, export: false })
  expect(saved.library.view).toBe(true)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  fireEvent.click(screen.getByRole('button', { name: 'Configure Permissions' }))
  expect(screen.getByLabelText('Placement View').checked).toBe(true)
})
