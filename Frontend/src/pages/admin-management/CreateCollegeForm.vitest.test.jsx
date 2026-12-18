import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CreateCollegeForm from './CreateCollegeForm.jsx'
import { roleApi, userDirectoryApi } from '../../api/apiEndpoints'
import { createCollege, getCollegeById, getColleges, updateCollege, updateCollegeStatus } from '../../auth/collegeApi'

const mocks = vi.hoisted(() => ({ saved: vi.fn(), dismiss: vi.fn() }))
vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ access: { isSuperAdmin: true }, loading: false }) }))
vi.mock('../../api/apiEndpoints', () => ({
  roleApi: { getCollegePermissions: vi.fn(), saveCollegePermissions: vi.fn() },
  userDirectoryApi: {
    lookups: vi.fn(),
    onboardCollege: vi.fn(),
    create: vi.fn(),
  },
}))
vi.mock('../../auth/collegeApi', () => ({
  createCollege: vi.fn(),
  createCollegeSettings: vi.fn(),
  getCollegeById: vi.fn(),
  getCollegeSettingsByCollegeId: vi.fn(),
  getColleges: vi.fn(),
  updateCollege: vi.fn(),
  updateCollegeStatus: vi.fn(),
  unwrapCollegeRecord: response => response?.data ?? response,
}))
vi.mock('../../services/academicService', () => ({ default: { registerNewCollege: vi.fn(), clearCache: vi.fn() } }))
vi.mock('../../services/eventBus', () => ({ default: { emit: vi.fn() }, ERP_EVENTS: { ACADEMIC_UPDATED: 'academic-updated' } }))
vi.mock('../../utils/newestFirst', () => ({ rememberCreated: vi.fn() }))
vi.mock('../../utils/toast', () => ({ showSuccess: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.saved = vi.fn()
  mocks.dismiss = vi.fn()
  getColleges.mockResolvedValue({ data: [] })
  createCollege.mockResolvedValue({ data: { id: 41 } })
  getCollegeById.mockResolvedValue({ data: {} })
  updateCollege.mockResolvedValue({ data: {} })
  updateCollegeStatus.mockResolvedValue({})
  roleApi.getCollegePermissions.mockResolvedValue([])
  roleApi.saveCollegePermissions.mockResolvedValue({})
  userDirectoryApi.lookups.mockResolvedValue({ roles: [{ roleId: 7, roleCode: 'COLLEGE_ADMIN', collegeId: null }] })
  userDirectoryApi.onboardCollege.mockResolvedValue({ data: { collegeId: 41, userId: 91 } })
  userDirectoryApi.create.mockResolvedValue({ data: { userId: 91 } })
})
afterEach(cleanup)

const renderForm = props => render(<CreateCollegeForm onDismiss={mocks.dismiss} onSaved={mocks.saved} {...props} />)
const fillOrganization = (name = 'North College', code = 'NC01') => {
  fireEvent.change(screen.getByLabelText(/^Organization Name/), { target: { value: name } })
  fireEvent.change(screen.getByLabelText(/^Organization Code/), { target: { value: code } })
  fireEvent.change(screen.getByLabelText(/^Contact Person/), { target: { value: 'North Admin' } })
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'admin@example.test' } })
  fireEvent.change(screen.getByLabelText(/^Phone Number/), { target: { value: '9876543210' } })
}
const goToReview = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
}

test('edits organization information and retains its existing administrator account', async () => {
  getCollegeById.mockResolvedValue({ data: {
    id: 41, name: 'North College', code: 'NC01', contactPerson: 'Current Admin',
    email: 'admin@example.test', contactNumber: '9876543210', status: 1,
  } })
  roleApi.getCollegePermissions.mockResolvedValue([{ moduleKey: 'dashboard', canView: true }])

  renderForm({ editId: '41' })
  expect(await screen.findByLabelText(/^Organization Name/)).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Edit Organization' })).toBeTruthy()
  expect(screen.getByLabelText(/^Organization Name/).value).toBe('North College')
  expect(screen.getByLabelText(/^Contact Person/).value).toBe('Current Admin')
  await waitFor(() => expect(roleApi.getCollegePermissions).toHaveBeenCalledWith(7, '41'))

  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Save Organization' }))
  await waitFor(() => expect(mocks.saved).toHaveBeenCalledWith({ created: false }))
  expect(updateCollege).toHaveBeenCalledWith('41', expect.objectContaining({
    name: 'North College', code: 'NC01', contactPerson: 'Current Admin',
  }))
  expect(roleApi.saveCollegePermissions).toHaveBeenCalledWith(7, '41', expect.any(Array), false)
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()
  expect(userDirectoryApi.create).not.toHaveBeenCalled()
})

test('creates an organization and setup-link administrator once with scoped permissions', async () => {
  let finishOnboarding
  userDirectoryApi.onboardCollege.mockImplementationOnce(() => new Promise(resolve => { finishOnboarding = resolve }))
  renderForm()
  expect(screen.getByRole('heading', { name: 'Create Organization' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Organization Details' })).toBeTruthy()
  fillOrganization()
  goToReview()

  const createButton = screen.getByRole('button', { name: 'Create Organization' })
  fireEvent.click(createButton)
  fireEvent.click(createButton)
  await waitFor(() => expect(userDirectoryApi.onboardCollege).toHaveBeenCalledOnce())
  expect(userDirectoryApi.onboardCollege).toHaveBeenCalledWith(expect.objectContaining({
    collegeCode: 'NC01',
    collegeName: 'North College',
    adminName: 'North Admin',
    adminEmail: 'admin@example.test',
    adminMobile: '9876543210',
    permissions: expect.any(Array),
  }))
  finishOnboarding({ data: { collegeId: 41, userId: 91 } })
  await waitFor(() => expect(mocks.saved).toHaveBeenCalledWith({ created: true }))
  expect(roleApi.saveCollegePermissions).toHaveBeenCalledWith(7, 41, expect.any(Array), false)
  expect(createCollege).not.toHaveBeenCalled()
  expect(userDirectoryApi.create).not.toHaveBeenCalled()
})

test('shows and clears the organization name format error during entry', () => {
  renderForm()
  const name = screen.getByLabelText(/^Organization Name/)
  const message = 'Use letters, numbers, spaces, and standard punctuation.'

  fireEvent.change(name, { target: { value: 'Sunrise123 Academy %^%&@*' } })
  const error = screen.getByText(message)
  expect(name.getAttribute('aria-invalid')).toBe('true')
  expect(name.getAttribute('aria-describedby')).toBe(error.id)

  fireEvent.change(name, { target: { value: 'Sunrise123 Academy & Co.' } })
  expect(screen.queryByText(message)).toBeNull()
  expect(name.getAttribute('aria-invalid')).toBe('false')
})

test('validates organization identity and Indian mobile requirements before advancing', async () => {
  renderForm()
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

test('blocks unsupported characters in the organization email before advancing', () => {
  renderForm()
  fillOrganization()
  const email = screen.getByLabelText(/^Email/)
  const continueButton = screen.getByRole('button', { name: 'Continue' })

  fireEvent.change(email, { target: { value: 'varshithatm%$%%%%@123.com' } })
  fireEvent.click(continueButton)

  expect(screen.getByText(/before the @ symbol/)).toBeTruthy()
  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Organization Details' })).toBeTruthy()
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()

  fireEvent.change(email, { target: { value: 'first.last+setup@example.test' } })
  fireEvent.click(continueButton)

  expect(screen.queryByText(/before the @ symbol/)).toBeNull()
  expect(screen.getByRole('heading', { name: 'College Admin Permissions' })).toBeTruthy()
})

test('rejects duplicate organization names or codes before onboarding', async () => {
  getColleges.mockResolvedValue({ data: [{ id: 8, name: 'Existing College', code: 'NC01' }] })
  renderForm()
  fillOrganization('North College', 'NC01')
  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  expect(await screen.findByText('An organization with the same name or code already exists.')).toBeTruthy()
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()
})

test('requires a global College Admin role lookup before creating an organization', async () => {
  userDirectoryApi.lookups.mockResolvedValue({ roles: [{ roleId: 7, roleCode: 'COLLEGE_ADMIN', collegeId: 4 }] })
  renderForm()
  fillOrganization()
  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  expect(await screen.findByText('The global College Admin role is not available in role lookups.')).toBeTruthy()
  expect(userDirectoryApi.onboardCollege).not.toHaveBeenCalled()
})

test('retains entered values and allows retry after onboarding API failure', async () => {
  userDirectoryApi.onboardCollege.mockRejectedValueOnce(new Error('College code already exists.'))
  renderForm()
  fillOrganization()
  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  expect(await screen.findByText('College code already exists.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
  expect(screen.getByLabelText(/^Organization Name/).value).toBe('North College')
  expect(screen.getByLabelText(/^Email/).value).toBe('admin@example.test')
  userDirectoryApi.onboardCollege.mockResolvedValueOnce({ data: { collegeId: 41, userId: 91 } })
  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  await waitFor(() => expect(mocks.saved).toHaveBeenCalledWith({ created: true }))
  expect(userDirectoryApi.onboardCollege).toHaveBeenCalledTimes(2)
}, 15000)

test('persists an inactive status only after organization onboarding succeeds', async () => {
  renderForm()
  fillOrganization()
  fireEvent.change(screen.getByLabelText(/^Status/), { target: { value: '0' } })
  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  await waitFor(() => expect(updateCollegeStatus).toHaveBeenCalledWith(41, 0))
  expect(userDirectoryApi.onboardCollege).toHaveBeenCalledOnce()
})

test('does not save permissions when their initial load fails and offers a retry', async () => {
  getCollegeById.mockResolvedValue({ data: {
    id: 41, name: 'North College', code: 'NC01', contactPerson: 'Current Admin',
    email: 'admin@example.test', contactNumber: '9876543210', status: 1,
  } })
  roleApi.getCollegePermissions.mockRejectedValueOnce(new Error('Permission service unavailable'))
  renderForm({ editId: '41' })
  await screen.findByLabelText(/^Organization Name/)
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByText('Permission service unavailable')).toBeTruthy()
  expect(roleApi.saveCollegePermissions).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() => expect(roleApi.getCollegePermissions).toHaveBeenCalledTimes(2))
  expect(screen.queryByText('Permission service unavailable')).toBeNull()
})

test('prevents assigning a non-global role and keeps status API calls out of onboarding', async () => {
  userDirectoryApi.lookups.mockResolvedValue({ roles: [{ roleId: 7, roleCode: 'COLLEGE_ADMIN', collegeId: 12 }] })
  renderForm()
  fillOrganization()
  fireEvent.change(screen.getByLabelText(/^Status/), { target: { value: '0' } })
  goToReview()
  fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }))
  expect((await screen.findByRole('alert')).textContent).toContain('global College Admin role is not available')
  expect(updateCollegeStatus).not.toHaveBeenCalled()
  expect(roleApi.saveCollegePermissions).not.toHaveBeenCalled()
})
