import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AddCollege, CollegeInstitutionManagement } from './AdminManagement.jsx'
import { getColleges, searchColleges, getCollegeById, deleteCollege, updateCollege, updateCollegeStatus } from '../../auth/collegeApi'
import { roleApi, userDirectoryApi } from '../../api/apiEndpoints'

const fixture = vi.hoisted(() => ({ rows: [], edit: true, create: true, access: { isSuperAdmin: true, userId: 1 } }))
vi.mock('../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../../components/ExportMenu', () => ({ default: () => <button>Export</button>, PrintDetailsButton: () => null }))
vi.mock('../../context/AcademicContext', () => ({ useAcademic: () => ({ collegeAccess: fixture.access, selectedCollegeId: '7', selectedCollege: { id: '7', name: 'Selected College' }, loading: false }) }))
vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ access: fixture.access, loading: false, canAction: (_path, action) => action === 'create' ? fixture.create : fixture.edit }) }))
vi.mock('../../auth/collegeApi', async original => ({ ...await original(), getColleges: vi.fn(), searchColleges: vi.fn(), getCollegeById: vi.fn(), deleteCollege: vi.fn(), updateCollege: vi.fn(), updateCollegeStatus: vi.fn(), fetchCollegeLogo: vi.fn(async () => ''), getCollegeLogoEndpoint: () => '', getCollegeLogoUrl: () => '', readCachedCollegeLogo: () => '' }))
vi.mock('../../api/apiEndpoints', async original => {
  const actual = await original()
  return {
    ...actual,
    roleApi: { ...actual.roleApi, getCollegePermissions: vi.fn(), saveCollegePermissions: vi.fn() },
    userDirectoryApi: { ...actual.userDirectoryApi, invitations: vi.fn(), lookups: vi.fn(), onboardCollege: vi.fn() },
  }
})
const college = (id = 7) => ({ id, name: `College ${String.fromCharCode(64 + id)}`, code: `COL${id}`, type: 'Engineering', university: 'Engineering University', addressLine1: 'Campus Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', contact: '9876543210', contactPerson: 'Primary Contact', email: `office${id}@example.edu`, principal: 'Principal Name', principalEmail: 'principal@example.edu', principalContact: '9876543211', status: 1 })
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); fixture.rows = [college()]; fixture.edit = true; fixture.create = true; fixture.access = { isSuperAdmin: true, userId: 1 }
  getColleges.mockReset().mockImplementation(async () => ({ data: fixture.rows }))
  searchColleges.mockReset().mockImplementation(async () => ({ data: fixture.rows }))
  getCollegeById.mockReset().mockImplementation(async id => ({ data: fixture.rows.find(row => String(row.id) === String(id)) }))
  updateCollege.mockReset().mockResolvedValue({})
  roleApi.getCollegePermissions.mockReset().mockResolvedValue([])
  roleApi.saveCollegePermissions.mockReset().mockResolvedValue({})
  userDirectoryApi.invitations.mockReset().mockResolvedValue([])
  userDirectoryApi.lookups.mockReset().mockResolvedValue({ roles: [{ roleId: 7, roleCode: 'COLLEGE_ADMIN', collegeId: null }] })
  userDirectoryApi.onboardCollege.mockReset().mockResolvedValue({ data: { collegeId: 90, userId: 91 } })
  updateCollegeStatus.mockReset().mockResolvedValue({ data: { success: true } })
  deleteCollege.mockReset().mockImplementation(async id => {
    fixture.rows = fixture.rows.filter(row => row.id !== id)
  })
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Lookup unavailable')))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.documentElement.removeAttribute('data-theme') })
const mount = (path = '/college-institution-management') => render(<MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/college-institution-management" element={<CollegeInstitutionManagement />} />
  <Route path="/college-institution-management/add" element={<AddCollege />} />
</Routes></MemoryRouter>)
test('organization directory omits affiliation and keeps contact fields and five-row pagination', async () => {
  fixture.rows = Array.from({ length: 6 }, (_, index) => college(index + 1)); mount()
  const table = await screen.findByRole('table', { name: 'Organizations' })
  expect(within(table).getAllByRole('row')).toHaveLength(6)
  expect(within(table).queryByRole('columnheader', { name: 'Affiliation / University' })).toBeNull()
  expect(within(table).queryByText('Engineering University')).toBeNull()
  expect(within(table).getAllByText(/^office\d+@example\.edu$/)).toHaveLength(5)
  fireEvent.click(screen.getByRole('button', { name: /^Next/ }))
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Filters', exact: true }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'inactive' } })
  expect(await screen.findByRole('heading', { name: 'No matching organizations' })).toBeTruthy()
})

test.each(['light', 'dark'])('compact directory preserves full values and horizontal actions in %s theme', async theme => {
  document.documentElement.dataset.theme = theme
  const record = college(); record.name = 'A long engineering college name that must remain accessible'; fixture.rows = [record]
  const { container } = mount()
  const table = await screen.findByRole('table', { name: 'Organizations' })
  expect(within(table).getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Organization Name', 'Organization Code', 'Contact', 'Status', 'Actions'])
  const summary = screen.getByLabelText('Organization summary')
  for (const label of ['Total Organizations', 'Active Organizations', 'Inactive Organizations']) expect(within(summary).getByText(label)).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Organization Directory' })).queryByText(/Selected organization:/i)).toBeNull()
  expect(within(table).getByRole('button', { name: `View details for ${record.name}` }).title).toBe(record.name)
  expect(within(table).getByText(record.email).title).toBe(record.email)
  const actions = container.querySelector('.college-config-row-actions')
  expect(within(actions).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual([
    `View ${record.name}`,
    `Edit ${record.name}`,
    `Deactivate ${record.name}`,
    `Delete ${record.name}`,
  ])
  for (const button of within(actions).getAllByRole('button')) expect(button.title).toBe(button.getAttribute('aria-label'))
  expect(within(screen.getByRole('region', { name: 'Organization Directory' })).getByRole('button', { name: 'Export' })).toBeTruthy()
  document.documentElement.removeAttribute('data-theme')
})

test('organization filters close on outside interaction or Escape and retain the selected status', async () => {
  const user = userEvent.setup()
  mount()
  const table = await screen.findByRole('table', { name: 'Organizations' })
  const toggle = screen.getByRole('button', { name: 'Filters', exact: true })

  await user.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  const search = screen.getByRole('searchbox', { name: 'Search organizations' })
  const filterPanel = document.getElementById(toggle.getAttribute('aria-controls'))
  expect(search.compareDocumentPosition(filterPanel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(filterPanel.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(within(table).getByRole('columnheader', { name: 'Organization Name' }))
  expect(toggle.getAttribute('aria-expanded')).toBe('false')

  await user.click(toggle)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'inactive')
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  fireEvent.focusIn(search)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')

  await user.click(toggle)
  const status = screen.getByRole('combobox', { name: 'Status' })
  expect(status.value).toBe('inactive')
  expect(within(toggle).getByLabelText('1 filter applied')).toBeTruthy()
  status.focus()
  await user.keyboard('{Escape}')
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(toggle)
})

test('organization filters stay open when selecting a type from the portaled list', async () => {
  fixture.rows = Array.from({ length: 8 }, (_, index) => ({ ...college(index + 1), type: `Type ${index + 1}` }))
  const user = userEvent.setup()
  mount()
  await screen.findByRole('table', { name: 'Organizations' })
  const toggle = screen.getByRole('button', { name: 'Filters', exact: true })

  await user.click(toggle)
  await user.click(screen.getByRole('button', { name: 'Organization type' }))
  await user.click(await screen.findByRole('option', { name: 'Type 3' }))

  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText('Applied: Type 3')).toBeTruthy()
  await user.click(document.body)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
})

test('the Status dropdown filters rows and resets pagination when changed or cleared', async () => {
  fixture.rows = Array.from({ length: 7 }, (_, index) => college(index + 1))
  fixture.rows[6].status = 0
  mount()
  await screen.findByRole('table')
  fireEvent.click(screen.getByRole('button', { name: 'Filters', exact: true }))
  expect(screen.getByRole('combobox', { name: 'Organization type' })).toBeTruthy()
  const status = screen.getByRole('combobox', { name: 'Status' })
  expect(within(status).getAllByRole('option').map(option => option.textContent)).toEqual(['All', 'Active', 'Inactive'])
  expect(status.value).toBe('')
  fireEvent.click(screen.getByRole('button', { name: /^Next/ }))
  expect(screen.queryByRole('combobox', { name: 'Status' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Filters', exact: true }))
  const statusOnPageTwo = screen.getByRole('combobox', { name: 'Status' })
  fireEvent.change(statusOnPageTwo, { target: { value: 'active' } })
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6)
  expect(screen.queryByRole('button', { name: 'View College G' })).toBeNull()
  fireEvent.change(statusOnPageTwo, { target: { value: 'inactive' } })
  expect(screen.getByText('Applied: Inactive')).toBeTruthy()
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'View College G' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
  expect(statusOnPageTwo.value).toBe('')
  expect(document.activeElement).toBe(statusOnPageTwo)
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6)
  expect(screen.queryByRole('button', { name: 'Clear Filters' })).toBeNull()
})
test('college details opens above the list, preserves fields, and closes with Escape', async () => {
  mount();   fireEvent.click(await screen.findByRole('button', { name: 'View College G' }))
  const dialog = await screen.findByRole('dialog', { name: 'Organization Details' })
  await within(dialog).findByText('principal@example.edu')
  expect(screen.getByRole('table')).toBeTruthy()
  expect(within(dialog).getByText('560001')).toBeTruthy()
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('table')).toBeTruthy()
})
test('read-only access hides create/edit/status actions and retains view', async () => {
  fixture.edit = false; fixture.create = false; mount()
  await screen.findByRole('button', { name: 'View College G' })
  expect(screen.queryByRole('button', { name: 'Add College' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Edit College G' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Deactivate College G' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Delete College G' })).toBeNull()
})

test('organization deletion requires confirmation and refreshes the directory', async () => {
  fixture.rows = [college(), college(8)]
  mount()
  const action = await screen.findByRole('button', { name: 'Delete College H' })
  fireEvent.click(action)
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete Organization' })).getByRole('button', { name: 'Cancel' }))
  expect(deleteCollege).not.toHaveBeenCalled()

  fireEvent.click(action)
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete Organization' })).getByRole('button', { name: 'Delete Organization' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete College H' })).toBeNull())
  expect(deleteCollege).toHaveBeenCalledExactlyOnceWith(8)
  expect(await screen.findByRole('button', { name: 'View College G' })).toBeTruthy()
})

test('status action requires confirmation, retains backend errors and allows retry', async () => {
  fixture.rows = [{ ...college(), status: 0 }]
  updateCollegeStatus.mockRejectedValueOnce(new Error('Status service unavailable'))
  mount(); fireEvent.click(await screen.findByRole('button', { name: 'Activate College G' }))
  let dialog = await screen.findByRole('alertdialog')
  expect(updateCollegeStatus).not.toHaveBeenCalled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Activate College G' }))
  dialog = await screen.findByRole('alertdialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Activate College', exact: true }))
  await within(dialog).findByText('Status service unavailable')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Activate College', exact: true }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(updateCollegeStatus).toHaveBeenCalledTimes(2)
  expect(updateCollegeStatus).toHaveBeenLastCalledWith(7, 1)
})
test('failed reads offer retry without presenting an empty successful directory', async () => {
  getColleges.mockRejectedValueOnce(new Error('Unavailable')); mount()
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
  await screen.findByRole('table'); expect(getColleges).toHaveBeenCalledTimes(2)
})
test('edit form retains entered values when account access refreshes', async () => {
  const tree = <MemoryRouter initialEntries={['/college-institution-management/add?edit=7']}><AddCollege /></MemoryRouter>
  const { rerender } = render(tree)
  await waitFor(() => expect(screen.getByLabelText(/^Organization Name/).value).toBe('College G'))
  fireEvent.change(screen.getByLabelText(/^Organization Name/), { target: { value: 'Updated College' } })
  fixture.access = { ...fixture.access }; rerender(<MemoryRouter initialEntries={['/college-institution-management/add?edit=7']}><AddCollege /></MemoryRouter>)
  expect(screen.getByLabelText(/^Organization Name/).value).toBe('Updated College')
})

test.each(['light', 'dark'])('create form follows the organization setup flow in %s theme', async theme => {
  document.documentElement.dataset.theme = theme
  mount('/college-institution-management/add')
  const dialog = within(screen.getByRole('dialog', { name: 'Create Organization' }))
  expect(dialog.getByRole('heading', { name: 'Organization Details' })).toBeTruthy()
  expect(dialog.getByRole('button', { name: 'Step 2: Permissions' })).toBeTruthy()
  expect(dialog.getByLabelText(/^Status/).value).toBe('1')
  fireEvent.click(dialog.getByRole('button', { name: 'Continue' }))
  expect(dialog.getByText('Organization name is required.')).toBeTruthy()
  expect(dialog.getByText('Organization code is required.')).toBeTruthy()
  expect(dialog.getByText('Contact person is required.')).toBeTruthy()
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()
})

test('direct edit entry uses the organization dialog without scrolling the page', async () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  try {
    mount('/college-institution-management/add?edit=7')
    await waitFor(() => expect(screen.getByLabelText(/^Organization Name/).value).toBe('College G'))
    expect(screen.getByRole('dialog', { name: 'Edit Organization' })).toBeTruthy()
    expect(scroll).not.toHaveBeenCalled()
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy()
  } finally { scroll.mockRestore() }
})

test('create form exposes supported organization fields without legacy College-only fields', async () => {
  mount('/college-institution-management/add')
  expect(screen.getByLabelText(/^Organization Name/)).toBeTruthy()
  expect(screen.getByLabelText(/^Organization Code/)).toBeTruthy()
  expect(screen.queryByLabelText(/^College Type/)).toBeNull()
  expect(screen.queryByLabelText(/^Country/)).toBeNull()
})

test('final review retains backend values and save errors can be retried', async () => {
  mount('/college-institution-management/add?edit=7')
  await waitFor(() => expect(screen.getByLabelText(/^Organization Name/).value).toBe('College G'))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  const review = screen.getByRole('region', { name: 'Review organization setup' })
  expect(within(review).getByText('College G')).toBeTruthy()
  expect(within(review).getByText(/office7@example\.edu/).textContent).toContain('office7@example.edu')
  expect(updateCollege).not.toHaveBeenCalled()
  updateCollege.mockRejectedValueOnce(new Error('College update unavailable'))
  fireEvent.click(screen.getByRole('button', { name: 'Save Organization' }))
  await screen.findByText('College update unavailable')
  let finish; updateCollege.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  fireEvent.click(screen.getByRole('button', { name: 'Save Organization' }))
  fireEvent.click(screen.getByRole('button', { name: 'Saving Organization…' }))
  await waitFor(() => expect(updateCollege).toHaveBeenCalledTimes(2))
  finish({})
  await screen.findByRole('heading', { name: 'Organization Configuration' })
})

test('the create dialog confirms before discarding changes from Cancel, Close, or the backdrop', async () => {
  mount()
  const directory = await screen.findByRole('table', { name: 'Organizations' })
  fireEvent.click(screen.getByRole('button', { name: 'Add Organization' }))
  const modal = screen.getByRole('dialog', { name: 'Create Organization' })
  expect(screen.getByRole('table', { name: 'Organizations' })).toBe(directory)
  expect(document.body.style.overflow).toBe('hidden')

  const fields = [
    [/^Organization Name/, 'North College'],
    [/^Organization Code/, 'NC01'],
    [/^Contact Person/, 'North Admin'],
    [/^Email/, 'admin@example.test'],
    [/^Phone Number/, '9876543210'],
  ]
  for (const [label, value] of fields) {
    fireEvent.change(within(modal).getByLabelText(label), { target: { value } })
  }

  // The native dialog receives clicks on its backdrop.
  const dismissTargets = [
    modal,
    within(modal).getByRole('button', { name: 'Close details' }),
  ]
  for (const target of dismissTargets) {
    fireEvent.click(target)
    const confirmation = screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' })
    const keepEditing = within(confirmation).getByRole('button', { name: 'Continue Editing' })
    expect(document.activeElement).toBe(keepEditing)
    fireEvent.click(keepEditing)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Create Organization' })).toBe(modal)
    for (const [label, value] of fields) {
      expect(within(modal).getByLabelText(label).value).toBe(value)
    }
  }

  fireEvent.click(within(modal).getByRole('button', { name: 'Cancel' }))
  const confirmation = screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' })
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Discard Changes' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Create Organization' })).toBeNull())
  expect(document.body.style.overflow).toBe('')
  expect(screen.getByRole('table', { name: 'Organizations' })).toBe(directory)
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()
})

test('the create dialog closes without confirmation when changes are reverted', async () => {
  mount()
  await screen.findByRole('table', { name: 'Organizations' })
  fireEvent.click(screen.getByRole('button', { name: 'Add Organization' }))
  const modal = screen.getByRole('dialog', { name: 'Create Organization' })
  const name = within(modal).getByLabelText(/^Organization Name/)
  fireEvent.change(name, { target: { value: 'North College' } })
  fireEvent.change(name, { target: { value: '' } })
  fireEvent.click(within(modal).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(screen.queryByRole('dialog', { name: 'Create Organization' })).toBeNull()
})


test('view opens the organization edit dialog and cancel keeps the directory mounted', async () => {
  mount()
  const directory = await screen.findByRole('table', { name: 'Organizations' })
  fireEvent.click(screen.getByRole('button', { name: 'View College G' }))
  const view = await screen.findByRole('dialog', { name: 'Organization Details' })
  fireEvent.click(within(view).getByRole('button', { name: 'Edit organization' }))
  const edit = screen.getByRole('dialog', { name: 'Edit Organization' })
  await waitFor(() => expect(within(edit).getByLabelText(/^Organization Name/).value).toBe('College G'))
  expect(screen.queryByRole('dialog', { name: 'Organization Details' })).toBeNull()
  fireEvent.click(within(edit).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('table', { name: 'Organizations' })).toBe(directory)
  expect(document.body.style.overflow).toBe('')
})

test('create form retains its values and can retry after onboarding API failure', async () => {
  mount()
  await screen.findByRole('table', { name: 'Organizations' })
  fireEvent.click(screen.getByRole('button', { name: 'Add Organization' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Create Organization' }))
  fireEvent.change(dialog.getByLabelText(/^Organization Name/), { target: { value: 'Draft College' } })
  fireEvent.change(dialog.getByLabelText(/^Organization Code/), { target: { value: 'DRAFT1' } })
  fireEvent.change(dialog.getByLabelText(/^Contact Person/), { target: { value: 'Draft Admin' } })
  fireEvent.change(dialog.getByLabelText(/^Email/), { target: { value: 'draft@example.edu' } })
  fireEvent.change(dialog.getByLabelText(/^Phone Number/), { target: { value: '9876543210' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Continue' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Continue' }))
  userDirectoryApi.onboardCollege.mockRejectedValueOnce(new Error('Creation service unavailable'))
  fireEvent.click(dialog.getByRole('button', { name: 'Create Organization' }))
  await dialog.findByText('Creation service unavailable')
  expect(dialog.getByLabelText(/^Organization Name/).value).toBe('Draft College')
  expect(dialog.getByLabelText(/^Email/).value).toBe('draft@example.edu')
  expect(userDirectoryApi.onboardCollege).toHaveBeenCalledTimes(1)
})

test('college account cannot open organization creation despite a create permission grant',async()=>{fixture.access={isSuperAdmin:false,isCollegeAdmin:true,primaryCollegeId:7,collegeId:7,permissions:{colleges:{view:true,create:true,edit:true}}};mount('/college-institution-management/add');expect(await screen.findByText(/Only the platform Super Admin/)).toBeTruthy();expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled();expect(screen.queryByLabelText(/^Organization Name/)).toBeNull();});

test('create form validates organization identity and contact fields before advancing', async () => {
  mount('/college-institution-management/add')
  fireEvent.change(screen.getByLabelText(/^Organization Name/), { target: { value: 'Bad@Name' } })
  fireEvent.change(screen.getByLabelText(/^Organization Code/), { target: { value: 'bad-code' } })
  fireEvent.change(screen.getByLabelText(/^Contact Person/), { target: { value: 'A' } })
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'not-an-email' } })
  fireEvent.change(screen.getByLabelText(/^Phone Number/), { target: { value: '123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(screen.getByText('Use letters, numbers, spaces, and standard punctuation.')).toBeTruthy()
  expect(screen.getByText('Use 2-10 letters and numbers only.')).toBeTruthy()
  expect(screen.getByText('Enter a valid contact person name (2-30 letters).')).toBeTruthy()
  expect(screen.getByText('Enter a valid email address (maximum 254 characters).')).toBeTruthy()
  expect(screen.getByText('Enter a 10-digit phone number starting with 6-9.')).toBeTruthy()
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()
})

test('inactive organization status persists only after successful creation', async () => {
  mount('/college-institution-management/add')
  fireEvent.change(screen.getByLabelText(/^Organization Name/), { target: { value: 'North College' } })
  fireEvent.change(screen.getByLabelText(/^Organization Code/), { target: { value: 'NC01' } })
  fireEvent.change(screen.getByLabelText(/^Contact Person/), { target: { value: 'North Admin' } })
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'north@example.edu' } })
  fireEvent.change(screen.getByLabelText(/^Phone Number/), { target: { value: '9876543210' } })
  fireEvent.change(screen.getByLabelText(/^Status/), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  await waitFor(() => expect(updateCollegeStatus).toHaveBeenCalledWith(90, 0))
  expect(userDirectoryApi.onboardCollege).toHaveBeenCalledOnce()
})
