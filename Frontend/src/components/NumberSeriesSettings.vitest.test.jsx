import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AcademicContext from '../context/AcademicContext.jsx'
import { SettingsConfiguration } from '../pages/settings/SettingsConfiguration.jsx'
import { NumberSeriesEdit, NumberSeriesManagement } from '../pages/settings/NumberSeriesManagement.jsx'
import CollegePolicySettings from '../pages/settings/CollegePolicySettings.jsx'

const mockGlobalApi = vi.hoisted(() => ({
  listNumberSeries: vi.fn(),
  getNumberSeries: vi.fn(),
  saveNumberSeries: vi.fn(),
  getAttendancePolicy: vi.fn(),
  saveAttendancePolicy: vi.fn(),
}))

const mockAccess = vi.hoisted(() => ({
  canEdit: true,
}))

vi.mock('../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({
    canView: path => !['/fees', '/templates'].includes(path),
    canAction: (_path, action) => (action === 'edit' ? mockAccess.canEdit : true),
  }),
}))
vi.mock('../api/apiEndpoints.js', () => ({
  globalSettingsApi: mockGlobalApi,
}))

const sampleSeries = [
  {
    id: 'student-admission',
    collegeId: 4,
    name: 'Student Admission Number',
    category: 'Students',
    status: 'Active',
    prefix: 'ADM',
    formatPattern: '{PREFIX}-{YYYY}-{SEQ}',
    numberLength: 4,
    startNumber: 1,
    nextNumber: 12,
    resetOnAcademicYear: true,
    description: 'Automatic admission numbers.',
    samplePreview: 'ADM-2026-0012',
  },
  {
    id: 'teaching-staff',
    collegeId: 4,
    name: 'Teaching Staff ID',
    category: 'Staff',
    status: 'Active',
    prefix: 'FAC',
    formatPattern: '{PREFIX}-{YYYY}-{SEQ}',
    numberLength: 3,
    startNumber: 1,
    nextNumber: 5,
    resetOnAcademicYear: false,
    description: 'Faculty employee IDs.',
    samplePreview: 'FAC-2026-005',
  },
  {
    id: 'non-teaching-staff',
    collegeId: 4,
    name: 'Non-Teaching Staff ID',
    category: 'Staff',
    status: 'Inactive',
    prefix: 'STF',
    formatPattern: '{PREFIX}-{YYYY}-{SEQ}',
    numberLength: 3,
    startNumber: 1,
    nextNumber: 1,
    resetOnAcademicYear: false,
    description: 'Non-teaching staff IDs.',
    samplePreview: 'STF-2026-001',
  },
]

const context = {
  selectedCollegeId: '4',
  selectedCollege: { id: 4, name: 'Test College' },
  selectedAcademicYear: { id: 7, name: '2026-27' },
}

function mount(path = '/settings/number-series') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AcademicContext.Provider value={context}>
        <Routes>
          <Route path="/settings/configuration" element={<SettingsConfiguration />} />
          <Route path="/settings/number-series" element={<NumberSeriesManagement />} />
          <Route path="/settings/number-series/:seriesId/edit" element={<NumberSeriesEdit />} />
          <Route path="/settings/attendance-policy" element={<CollegePolicySettings />} />
        </Routes>
      </AcademicContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAccess.canEdit = true
  mockGlobalApi.listNumberSeries.mockResolvedValue(sampleSeries)
  mockGlobalApi.getNumberSeries.mockImplementation(async id => sampleSeries.find(item => item.id === id))
  mockGlobalApi.saveNumberSeries.mockImplementation(async (id, payload) => ({ ...sampleSeries[0], id, ...payload }))
  mockGlobalApi.getAttendancePolicy.mockResolvedValue({
    collegeId: 4,
    minAttendancePercent: 75,
    condonationAttendancePercent: 65,
    attendanceEditWindowHours: 48,
    updatedAt: null,
  })
  mockGlobalApi.saveAttendancePolicy.mockImplementation(async payload => ({
    collegeId: 4,
    ...payload,
    updatedAt: '2026-12-03T12:25:00Z',
  }))
})
afterEach(cleanup)

test('configuration dashboard links supported settings and labels unsupported screens', () => {
  mount('/settings/configuration')
  expect(screen.getByRole('link', { name: /Manage Number Series/ }).getAttribute('href')).toBe('/settings/number-series')
  expect(screen.getByRole('link', { name: /Manage Academic Years/ }).getAttribute('href')).toBe('/academic-year-management')
  expect(screen.getAllByRole('button', { name: 'Not connected' }).every(button => button.disabled)).toBe(true)
  expect(screen.getAllByText('No supported settings API or screen is available.')).toHaveLength(4)
})

test('series directory loads live data, previews next ID, and filters by search, category and status', async () => {
  mount()
  await screen.findByRole('heading', { name: 'Student Admission Number' })
  expect(screen.getByText('ADM-2026-0012')).toBeTruthy()
  fireEvent.change(screen.getByPlaceholderText('Search series or prefix'), { target: { value: 'FAC' } })
  expect(screen.getByRole('heading', { name: 'Teaching Staff ID' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Student Admission Number' })).toBeNull()
  fireEvent.change(screen.getByPlaceholderText('Search series or prefix'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'Inactive' } })
  expect(screen.getByRole('heading', { name: 'Non-Teaching Staff ID' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Teaching Staff ID' })).toBeNull()
})

test('editing a number series updates live preview and persists via API', async () => {
  mount('/settings/number-series/student-admission/edit')
  await screen.findByDisplayValue('ADM')
  fireEvent.change(screen.getByPlaceholderText('e.g. ADM'), { target: { value: 'REG' } })
  expect(screen.getByText(new RegExp(`REG-${new Date().getFullYear()}-0012`))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Save Configuration/ }))
  await waitFor(() =>
    expect(mockGlobalApi.saveNumberSeries).toHaveBeenCalledWith(
      'student-admission',
      expect.objectContaining({ prefix: 'REG', status: 'Active' }),
      '4',
    ),
  )
})

test('attendance policy loads thresholds, edits fields, and saves changes', async () => {
  mount('/settings/attendance-policy')
  const minInput = await screen.findByLabelText(/Minimum Attendance Required/)
  expect(minInput.value).toBe('75')
  fireEvent.change(minInput, { target: { value: '80' } })
  fireEvent.click(screen.getByRole('button', { name: /Save Policy/ }))
  await waitFor(() =>
    expect(mockGlobalApi.saveAttendancePolicy).toHaveBeenCalledWith(
      {
        minAttendancePercent: 80,
        condonationAttendancePercent: 65,
        attendanceEditWindowHours: 48,
      },
      '4',
    ),
  )
})
