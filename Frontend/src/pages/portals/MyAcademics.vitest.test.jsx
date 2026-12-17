import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { authenticatedRequest, profileApi } from '../../api/apiEndpoints'
import { downloadText } from './campusDownloads'
import MyAcademics from './MyAcademics'

vi.mock('../../api/apiEndpoints', () => ({
  API_BASE_URL: '',
  authenticatedRequest: vi.fn(),
  profileApi: { getProfile: vi.fn() },
}))
vi.mock('./campusDownloads', () => ({ downloadText: vi.fn() }))

beforeEach(() => {
  profileApi.getProfile.mockResolvedValue({
    admissionDate: '2023-08-01T00:00:00',
    fullName: 'Asha', registrationNumber: 'REG-01', course: 'BTech', department: 'Computing', academicYear: '2026-2027',
  })
  authenticatedRequest.mockResolvedValue({ success: true, data: [] })
})
afterEach(() => { cleanup(); vi.resetAllMocks() })

test('shows the admission year from the admission date', async () => {
  render(<MemoryRouter><MyAcademics /></MemoryRouter>)
  expect(await screen.findByText('2023')).toBeTruthy()
})

test('shows the academic profile and a genuine empty subject list', async () => {
  render(<MemoryRouter><MyAcademics /></MemoryRouter>)
  expect(await screen.findByText('Asha')).toBeTruthy()
  expect(screen.getByText('REG-01')).toBeTruthy()
  expect(screen.getAllByText('BTech')).toHaveLength(2)
  expect(await screen.findByText(/no subjects are assigned/i)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Download List' }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'View Curriculum' }).disabled).toBe(true)
})

test('loads the student subject route and renders totals, filters, and download', async () => {
  authenticatedRequest.mockResolvedValue({
    success: true,
    academicScope: { semesterName: 'Semester 1' },
    data: [
      { subjectId: 1, subjectCode: 'PHY', subjectName: 'Physics', subjectType: 'THEORY', credits: 3 },
      { subjectId: 2, subjectCode: 'PHY-L', subjectName: 'Physics Lab', subjectType: 'PRACTICAL', credits: 1.5 },
    ],
  })
  render(<MemoryRouter><MyAcademics /></MemoryRouter>)
  expect(await screen.findByRole('cell', { name: 'Physics Lab' })).toBeTruthy()
  expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/student-portal/subjects', expect.any(Object))
  const summary = within(screen.getByRole('region', { name: 'Academic summary' }))
  expect(summary.getByText('2')).toBeTruthy()
  expect(summary.getByText('4.5')).toBeTruthy()
  expect(screen.getByRole('combobox', { name: 'Semester' }).value).toBe('Semester 1')

  fireEvent.change(screen.getByRole('combobox', { name: 'Subject type' }), { target: { value: 'THEORY' } })
  expect(screen.queryByRole('cell', { name: 'Physics Lab' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Download List' }))
  expect(downloadText).toHaveBeenCalledWith(expect.stringContaining('"PHY","Physics","Theory","3"'), 'my-subjects.csv', expect.any(String))
  expect(downloadText.mock.calls[0][0]).not.toContain('Physics Lab')
  fireEvent.change(screen.getByRole('textbox', { name: 'Search subjects' }), { target: { value: 'missing' } })
  expect(screen.getByText('No subjects match your filters.')).toBeTruthy()
})

test('keeps the academic profile visible if permission is denied and retries the subjects request', async () => {
  authenticatedRequest.mockRejectedValueOnce(Object.assign(new Error('Forbidden'), { status: 403 }))
  render(<MemoryRouter><MyAcademics /></MemoryRouter>)
  expect((await screen.findByRole('alert')).textContent).toContain('Subjects view permission')
  expect(screen.getByText('Asha')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText(/no subjects are assigned/i)).toBeTruthy()
  expect(profileApi.getProfile).toHaveBeenCalledTimes(1)
})

test('shows the academic assignment error from the API', async () => {
  const message = 'No active section with a valid semester is assigned to your student record.'
  authenticatedRequest.mockRejectedValue(Object.assign(new Error('Conflict'), {
    status: 409, code: 'ACADEMIC_ASSIGNMENT_REQUIRED', backendMessage: message,
  }))
  render(<MemoryRouter><MyAcademics /></MemoryRouter>)
  expect((await screen.findByRole('alert')).textContent).toContain(message)
})

test('shows an error when the profile cannot be loaded', async () => {
  profileApi.getProfile.mockRejectedValue(new Error('Profile unavailable'))
  render(<MemoryRouter><MyAcademics /></MemoryRouter>)
  expect((await screen.findByRole('alert')).textContent).toContain('Profile unavailable')
})
