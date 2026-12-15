import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RolesAndDesignations } from '../pages/admin-management/AdminManagement'
import { accessGovernance } from '../services/accessGovernanceService'
import { roleApi } from '../api/apiEndpoints'
const fixture=vi.hoisted(()=>({scope:rows=>rows,collegeId:'7',denied:[],access:null}))
vi.mock('../layouts/DashboardLayout',()=>({default:({children})=>children}))
vi.mock('../auth/ScreenAccess',()=>({useScreenAccess:()=>({canAction:(_path,action)=>!fixture.denied.includes(action),access:fixture.access})}))
vi.mock('../context/AcademicContext',()=>({useAcademic:()=>({selectedCollegeId:fixture.collegeId,scopeRecords:fixture.scope})}))
vi.mock('../api/apiEndpoints',async original=>({...await original(),roleApi:{create:vi.fn(),update:vi.fn(),delete:vi.fn()}}))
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

