import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import LiveStudentDashboard, { LiveStudentModule } from './LiveStudentDashboard'
import { profileApi, timetableManagementApi } from '../../api/apiEndpoints'

vi.mock('../../api/apiEndpoints', () => ({
  API_BASE_URL: '',
  profileApi: { getProfile: vi.fn() },
  timetableManagementApi: { get: vi.fn() },
}))

afterEach(() => { cleanup(); vi.resetAllMocks() })

test('displays the authenticated student and their timetable without inventing missing data', async () => {
  profileApi.getProfile.mockResolvedValue({ studentId: 42, identifier: 'ST42', fullName: 'Asha', department: 'Computing', course: 'BTech', academicYear: '2026-2027', semester: 'Semester 1', section: 'A' })
  timetableManagementApi.get.mockResolvedValue([{ timetableEntryId: 7, subjectName: 'Mathematics', startTime: '09:00', endTime: '10:00' }])
  render(<MemoryRouter><LiveStudentDashboard /></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: 'Asha!' })).toBeTruthy()
  expect(await screen.findByText('Mathematics')).toBeTruthy()
  expect(timetableManagementApi.get).toHaveBeenCalledWith('/views/me', expect.objectContaining({ date: expect.any(String) }))
  expect(within(screen.getByLabelText('Academic summary')).getAllByText('Unavailable')).toHaveLength(4)
  expect(screen.getByRole('link', { name: /Today's timetable/ }).getAttribute('href')).toBe('/student-portal/timetable')
  expect(screen.getByRole('img', { name: 'Monthly attendance history unavailable' })).toBeTruthy()
  expect(screen.getByRole('link', { name: /View fee details/ }).getAttribute('href')).toBe('/student-portal/fees')
})

test('does not use a user ID as a student ID when the account is not linked', async () => {
  profileApi.getProfile.mockResolvedValue({ id: 99, fullName: 'Asha' })
  render(<MemoryRouter><LiveStudentDashboard /></MemoryRouter>)
  expect((await screen.findByRole('alert')).textContent).toContain('not linked')
  expect(timetableManagementApi.get).not.toHaveBeenCalled()
})

test('renders the published timetable and academic mapping for the signed-in student', async () => {
  profileApi.getProfile.mockResolvedValue({ studentId: 42, fullName: 'Asha', section: 'Old Section' })
  timetableManagementApi.get.mockResolvedValue([{ timetableEntryId: 7, dayOfWeek: 'Sunday', subjectName: 'Mathematics', startTime: '09:00', endTime: '10:00', sectionName: 'Section A', semesterName: 'Semester 1' }])
  render(<MemoryRouter><LiveStudentModule screen="timetable" title="My Timetable" /></MemoryRouter>)
  expect(await screen.findByText('Mathematics')).toBeTruthy()
  expect(timetableManagementApi.get).toHaveBeenCalledWith('/views/me')
  expect(screen.getByText('Section A')).toBeTruthy()
  expect(screen.getByText('Semester 1')).toBeTruthy()
  expect(screen.queryByText('Old Section')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Lab Timetable' }))
  expect(screen.queryByText('Mathematics')).toBeNull()
  expect(screen.getByText('No matching entries for this timetable view.')).toBeTruthy()
})

test('shows a clear empty state when the section has no published timetable', async () => {
  profileApi.getProfile.mockResolvedValue({ studentId: 42, fullName: 'Asha' })
  timetableManagementApi.get.mockResolvedValue([])
  render(<MemoryRouter><LiveStudentModule screen="timetable" title="My Timetable" /></MemoryRouter>)
  expect(await screen.findByText('No timetable has been published for your assigned section.')).toBeTruthy()
})

test('shows the section assignment error from the timetable API', async () => {
  profileApi.getProfile.mockResolvedValue({ studentId: 42, fullName: 'Asha' })
  timetableManagementApi.get.mockRejectedValue(new Error('No active section is assigned to your student record.'))
  render(<MemoryRouter><LiveStudentModule screen="timetable" title="My Timetable" /></MemoryRouter>)
  expect((await screen.findByRole('alert')).textContent).toContain('No active section is assigned')
})

test('shows the assigned timetable even if the profile request fails', async () => {
  profileApi.getProfile.mockRejectedValue(new Error('Profile unavailable'))
  timetableManagementApi.get.mockResolvedValue([{ timetableEntryId: 8, dayOfWeek: 'Monday', subjectName: 'Physics', sectionName: 'Section B' }])
  render(<MemoryRouter><LiveStudentModule screen="timetable" title="My Timetable" /></MemoryRouter>)
  expect(await screen.findByText('Physics')).toBeTruthy()
  expect(screen.getByText('Section B')).toBeTruthy()
})

test('displays academic context from the authenticated profile without inventing subjects', async () => {
  profileApi.getProfile.mockResolvedValue({ studentId: 42, fullName: 'Asha', course: 'BTech', branch: 'Computing', academicYear: '2026-2027' })
  render(<MemoryRouter><LiveStudentModule screen="subjects" title="My Academics" /></MemoryRouter>)
  expect(await screen.findByText('BTech')).toBeTruthy()
  expect(screen.getByText('Computing')).toBeTruthy()
  expect(screen.getByText(/assigned subject list is not available/)).toBeTruthy()
  expect(timetableManagementApi.get).not.toHaveBeenCalled()
})
