import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AcademicContext from '../context/AcademicContext'
import GlobalSettings from '../pages/settings/GlobalSettings.jsx'
import { HeaderInstitutionSelectors } from './AcademicContextSelect.jsx'
import HeaderAcademicYear from './HeaderAcademicYear.jsx'
import { demoRequestsApi, uploadPlatformLogo } from '../api/apiEndpoints.js'
const access = vi.hoisted(() => ({ view: true, create: false, isSuperAdmin: false, apply: vi.fn(), retry: vi.fn() }))
vi.mock('../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../context/AcademicContext', async () => { const { createContext, useContext } = await import('react'); const context = createContext(null); return { default: context, useAcademic: () => useContext(context) } })
vi.mock('../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canView: () => access.view, canAction: () => access.create, access: { isSuperAdmin: access.isSuperAdmin } }) }))
vi.mock('../api/apiEndpoints.js', () => ({
  platformLogoUrl: '/api/platform-branding/logo',
  platformLogoUpdated: 'platform-logo-updated',
  uploadPlatformLogo: vi.fn(async () => ({})),
  demoRequestsApi: { getRecipient: vi.fn(async () => 'old@example.test'), saveRecipient: vi.fn(async email => email) },
}))
const colleges = [{ id: '7', name: 'College A' }, { id: '8', name: 'College B' }]
const years = [{ id: '9', name: 'Configured year A' }, { id: '10', name: 'Configured year B' }]
function Harness({ overrides = {}, withHeader = false }) {
  const [selection, setSelection] = useState({ selectedCollegeId: '7', selectedAcademicYearId: '9' })
  const value = { isSuperAdmin: true, ...selection, activeColleges: colleges, academicYears: years, selectedCollege: colleges.find(row => row.id === selection.selectedCollegeId), selectedAcademicYear: years.find(row => row.id === selection.selectedAcademicYearId), loading: false, error: '', refreshHierarchy: access.retry,
    applyAcademicContext: async (collegeId, yearId) => { access.apply(collegeId, yearId); setSelection({ selectedCollegeId: collegeId, selectedAcademicYearId: collegeId === selection.selectedCollegeId ? yearId : '' }) }, ...overrides }
  return <MemoryRouter><AcademicContext.Provider value={value}>{withHeader && <header aria-label="Application context"><HeaderInstitutionSelectors /><HeaderAcademicYear /></header>}<GlobalSettings /></AcademicContext.Provider></MemoryRouter>
}
beforeEach(() => { vi.clearAllMocks(); access.view = true; access.create = false; access.isSuperAdmin = false })
afterEach(cleanup)

test('Super Admin settings uploads a platform logo and saves the demo recipient in place', async () => {
  access.isSuperAdmin = true
  render(<Harness />)
  expect(screen.getByRole('heading', { name: 'Platform Settings' })).toBeTruthy()
  expect(screen.getByRole('img', { name: 'Current platform logo' })).toBeTruthy()
  expect(within(screen.getByRole('main')).getAllByRole('heading')).toHaveLength(3)
  expect(screen.queryByRole('heading', { name: 'Working Context' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'View demo requests' })).toBeNull()
  const recipient = screen.getByLabelText('Recipient email')
  await waitFor(() => expect(recipient.value).toBe('old@example.test'))
  fireEvent.change(recipient, { target: { value: 'sureshbandar^%%&^*i2200@gmail.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save recipient' }))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(demoRequestsApi.saveRecipient).not.toHaveBeenCalled()
  fireEvent.change(recipient, { target: { value: 'demos@example.test' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save recipient' }))
  expect(await screen.findByText('Demo request recipient saved.')).toBeTruthy()
  expect(demoRequestsApi.saveRecipient).toHaveBeenCalledWith('demos@example.test')
  const file = new File(['logo'], 'logo.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('Platform logo'), { target: { files: [file] } })
  fireEvent.click(screen.getByRole('button', { name: 'Upload logo' }))
  expect(await screen.findByText('Platform logo saved.')).toBeTruthy()
  expect(uploadPlatformLogo).toHaveBeenCalledWith(file)
})

test('settings and header selectors share changes in both directions', async () => {
  render(<Harness withHeader />)
  const header = within(screen.getByRole('banner', { name: 'Application context' }))
  const main = within(screen.getByRole('main'))
  fireEvent.change(main.getByLabelText('Change academic year'), { target: { value: '10' } })
  await waitFor(() => expect(header.getByLabelText('Change academic year').textContent).toContain('Configured year B'))
  fireEvent.click(header.getByLabelText('Change academic year'))
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Configured year A' }))
  await waitFor(() => expect(main.getByText(/Selected: College A · Configured year A/)).toBeTruthy())
  fireEvent.click(header.getByLabelText('Change college'))
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'College B' }))
  await waitFor(() => expect(main.getByLabelText('Change college').value).toBe('8'))
  expect(main.getByLabelText('Change academic year').value).toBe('')
})
test('header displays a single college as text and lists campuses only when multiple are available', async () => {
  const selectCampus = vi.fn()
  const overrides = { activeColleges: [colleges[0]], activeCampuses: [], selectCampus }
  const { rerender } = render(<Harness withHeader overrides={overrides} />)
  const header = within(screen.getByRole('banner', { name: 'Application context' }))
  expect(header.queryByRole('button', { name: 'Change college' })).toBeNull()
  expect(header.queryByRole('button', { name: 'Change campus' })).toBeNull()
  fireEvent.click(header.getByText('College A'))
  expect(screen.queryByRole('listbox')).toBeNull()

  const main = { id: '3', name: 'Main Campus' }
  rerender(<Harness withHeader overrides={{ ...overrides, activeCampuses: [main] }} />)
  expect(header.queryByRole('button', { name: 'Change campus' })).toBeNull()
  rerender(<Harness withHeader overrides={{ ...overrides, activeCampuses: [main, { id: '4', name: 'North Campus' }] }} />)
  fireEvent.click(header.getByRole('button', { name: 'Change campus' }))
  expect(screen.getByRole('option', { name: 'North Campus' })).toBeTruthy()
  expect(within(screen.getByRole('listbox')).queryByRole('option', { name: 'College A' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Main Campus' }))
  await waitFor(() => expect(selectCampus).toHaveBeenCalledWith('3'))

  rerender(<Harness withHeader overrides={overrides} />)
  expect(header.queryByRole('button', { name: 'Change campus' })).toBeNull()
})
test('working selectors update without reload and stay separate from backend activation', async () => {
  render(<Harness />)
  fireEvent.change(screen.getByLabelText('Change academic year'), { target: { value: '10' } })
  await waitFor(() => expect(screen.getByText(/Selected: College A · Configured year B/)).toBeTruthy())
  expect(access.apply).toHaveBeenCalledWith('7', '10')
  fireEvent.change(screen.getByLabelText('Change college'), { target: { value: '8' } })
  await waitFor(() => expect(screen.getByText(/Selected: College B · No academic year/)).toBeTruthy())
  expect(screen.getByText(/does not activate or deactivate/)).toBeTruthy()
})
test('college and academic year selectors render one option per unique record ID', () => {
  render(<Harness overrides={{
    activeColleges: [...colleges, { id: '7', name: 'College A duplicate payload' }],
    academicYears: [...years, { id: '9', name: 'Configured year A duplicate payload' }],
  }} />)
  const collegeSelect = screen.getByLabelText('Change college')
  const yearSelect = screen.getByLabelText('Change academic year')
  const collegeOptions = Array.from(collegeSelect.options).filter(option => option.value)
  const yearOptions = Array.from(yearSelect.options).filter(option => option.value)
  expect(collegeSelect.options[0].hidden).toBe(true)
  expect(yearSelect.options[0].hidden).toBe(true)
  expect(collegeOptions.map(option => option.value)).toEqual(['7', '8'])
  expect(yearOptions.map(option => option.value)).toEqual(['9', '10'])
})
test('Global Settings academic year selector lists active years only', () => {
  render(<Harness overrides={{ academicYears: [
    { id: '9', name: '2026-27', status: 'Active' },
    { id: '10', name: '2027-28', status: 'Upcoming' },
    { id: '11', name: '2025-26', status: 'Archived' },
  ] }} />)
  const yearSelect = screen.getByLabelText('Change academic year')
  expect(Array.from(yearSelect.options).filter(option => option.value).map(option => option.value)).toEqual(['9'])
})
test('configuration links and create actions respect supplied permissions', () => {
  const { rerender } = render(<Harness />)
  expect(screen.getByRole('link', { name: 'View college profile' }).getAttribute('href')).toBe('/college-profile')
  expect(screen.queryByRole('link', { name: 'Add college' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Add academic year' })).toBeNull()
  access.create = true; rerender(<Harness />)
  expect(screen.queryByRole('link', { name: 'Add college' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Add academic year' }).getAttribute('href')).toBe('/academic-year-management?action=add')
  access.view = false; rerender(<Harness />)
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.getByText('No configuration access')).toBeTruthy()
})

test('three configuration areas reuse existing management routes and require a college for year creation', () => {
  access.create = true
  render(<Harness overrides={{ selectedCollegeId: '', selectedCollege: null }} />)
  for (const name of ['Working Context', 'College Profile', 'Academic Year Configuration']) expect(screen.getByRole('region', { name })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Configure academic years' }).getAttribute('href')).toBe('/academic-year-management')
  expect(screen.queryByRole('link', { name: 'Add academic year' })).toBeNull()
})
test('Global Settings links to the number-series configuration journey', () => {
  render(<Harness />)
  expect(screen.getByRole('link', { name: 'Manage Number Series' }).getAttribute('href')).toBe('/settings/number-series')
})
test('loading, empty and failed context are distinct and failed context can retry', () => {
  const { rerender } = render(<Harness overrides={{ loading: true }} />)
  expect(screen.getByText('Loading authorized academic context…')).toBeTruthy()
  expect(screen.queryByLabelText('Change college')).toBeNull()
  rerender(<Harness overrides={{ activeColleges: [], academicYears: [] }} />)
  expect(screen.getByText('No colleges available.')).toBeTruthy()
  expect(screen.getByText('No active academic years available.')).toBeTruthy()
  rerender(<Harness overrides={{ error: 'Context unavailable' }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(access.retry).toHaveBeenCalledOnce()
})

test('Global Settings renders attendance policy card and context actions', async () => {
  render(<Harness overrides={{
    selectedAcademicYearId: '10',
    academicYears: [
      { id: '9', name: '2026-27', status: 'Active', isCurrent: true },
      { id: '10', name: '2025-26', status: 'Active', isCurrent: false },
    ],
  }} />)
  expect(screen.getByRole('link', { name: /Configure Attendance Policy/ }).getAttribute('href')).toBe('/settings/attendance-policy')
  expect(screen.queryByRole('link', { name: /Configure Notifications/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Context' }))
  expect(access.retry).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Reset to Active Year' }))
  await waitFor(() => expect(access.apply).toHaveBeenCalledWith('7', '9'))
})
