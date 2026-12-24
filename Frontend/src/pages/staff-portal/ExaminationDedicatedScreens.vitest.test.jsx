// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../context/AcademicContext', () => ({
  useAcademic: () => ({ selectedCollegeId: '42', selectedAcademicYearId: '2026' }),
}))

vi.mock('../../services/scopedModulesService', () => ({
  list: vi.fn(async path => {
    if (path === 'faculty') return [{ facultyId: 7, fullName: 'Asha Rao', departmentName: 'Computer Science', designation: 'Professor', employeeId: 'F-007' }]
    if (path === 'students') return [{ studentId: 12, studentName: 'Kiran Das', rollNumber: 'CSE-012' }]
    if (path === 'exams') return [{ examId: 5, examName: 'Midterm Examination' }]
    if (path === 'exams/5/schedules') return [{ scheduleId: 9, subjectName: 'Networks', examDate: new Date().toISOString().slice(0, 10), startTime: '09:00', endTime: '12:00', classroomName: 'Hall A' }]
    return []
  }),
  call: vi.fn(async path => path.startsWith('results/') ? ({ data: [{ examId: 5, examName: 'Midterm Examination', studentId: 12, subjectName: 'Networks', marks: 84, grade: 'A', status: 'Published' }] }) : ({ data: [] })),
  record: value => value,
  rows: value => value?.data ?? value,
}))

import {
  ExamAttendanceScreen,
  ExamEvaluationScreen,
  ExamIncidentsScreen,
  ExamMonitoringScreen,
  ExamRegistrationScreen,
  ExamReportsScreen,
  ExamResultsScreen,
  ExamStaffDirectoryScreen,
  ExaminationDutyScheduleScreen,
  InvigilationAssignmentScreen,
  StudentExamRecordsScreen,
  SubjectCourseMappingScreen,
} from './ExaminationDedicatedScreens.jsx'
import { ExaminationCalendar } from './ExaminationScheduleScreens.jsx'
import { TimetableManagement } from './ExaminationScheduleScreens.jsx'
import ExaminationDashboard from './ExaminationDashboard.jsx'

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

test('staff directory loads scoped staff records and applies search filters', async () => {
  render(<ExamStaffDirectoryScreen />)
  expect(await screen.findByText('Asha Rao')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'nobody' } })
  expect(await screen.findByText('No staff records match the current search and filters.')).toBeTruthy()
})

test('calendar event opens and closes its saved schedule details', async () => {
  render(<ExaminationCalendar />)
  fireEvent.click(await screen.findByRole('button', { name: 'View Networks details' }))
  expect(screen.getByRole('dialog', { name: 'Networks' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Close session details' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('calendar switches views and advances to the following day', async () => {
  render(<ExaminationCalendar />)
  fireEvent.click(screen.getByRole('button', { name: 'Day' }))
  const firstDay = screen.getByRole('button', { name: 'Next period' }).parentElement.querySelector('strong').textContent
  fireEvent.click(screen.getByRole('button', { name: 'Next period' }))
  const secondDay = screen.getByRole('button', { name: 'Next period' }).parentElement.querySelector('strong').textContent
  expect(secondDay).not.toBe(firstDay)
})

test('timetable filters rows and shared dashboard actions point to examination workflows', async () => {
  const { unmount } = render(<MemoryRouter><TimetableManagement /></MemoryRouter>)
  expect(await screen.findByText('Networks')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Search timetable'), { target: { value: 'not found' } })
  expect(await screen.findByText('No timetable sessions match the current filters.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(await screen.findByText('Networks')).toBeTruthy()
  unmount()

  render(<MemoryRouter><ExaminationDashboard /></MemoryRouter>)
  const actions = screen.getByRole('region', { name: 'Examination overview statistics' }).parentElement.querySelectorAll('.exam-dashboard__actions a')
  expect([...actions].map(link => link.getAttribute('href'))).toEqual([
    '/staff-portal/exam-examinations', '/staff-portal/exam-timetable', '/staff-portal/exam-halls', '/staff-portal/exam-invigilation',
  ])
})

test('student record and results screens call the existing scoped result service', async () => {
  const { call } = await import('../../services/scopedModulesService')
  const { rerender } = render(<StudentExamRecordsScreen />)
  await screen.findByRole('option', { name: /Kiran Das/ })
  fireEvent.change(screen.getByLabelText('Student'), { target: { value: '12' } })
  fireEvent.click(screen.getByRole('button', { name: 'Load student history' }))
  expect(await screen.findByText('Networks')).toBeTruthy()
  expect(call).toHaveBeenCalledWith('results/student/12')

  rerender(<ExamResultsScreen />)
  await screen.findByRole('option', { name: /Midterm Examination/ })
  fireEvent.change(screen.getByLabelText('Examination'), { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('Student'), { target: { value: '12' } })
  fireEvent.click(screen.getByRole('button', { name: 'Load result' }))
  expect(await screen.findByText('Networks')).toBeTruthy()
  expect(call).toHaveBeenCalledWith('results/student/12/exam/5')
})

test('registration, attendance, and incidents use functional local demo data', () => {
  const { rerender } = render(<ExamRegistrationScreen />)
  expect(screen.getByText('Kiran Das')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Search registrations'), { target: { value: 'Rohan' } })
  expect(screen.getByText('Rohan Mathew')).toBeTruthy()
  expect(screen.queryByText('Kiran Das')).toBeNull()
  fireEvent.change(screen.getByLabelText('Search registrations'), { target: { value: '' } })
  fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0])
  expect(screen.getByRole('dialog', { name: 'Kiran Das' })).toBeTruthy()

  rerender(<ExamAttendanceScreen />)
  expect(screen.getByText('Kiran Das')).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name: 'Mark absent' })[0])
  expect(screen.getAllByText('Absent').length).toBeGreaterThan(0)

  rerender(<ExamIncidentsScreen />)
  fireEvent.click(screen.getByRole('button', { name: 'Record incident' }))
  expect(screen.getByRole('dialog', { name: 'Record examination incident' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Incident title'), { target: { value: 'Demo test incident' } })
  fireEvent.change(screen.getByLabelText('Hall / location'), { target: { value: 'Main Block · Hall 01' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save demo incident' }))
  expect(screen.getByText('Demo test incident')).toBeTruthy()
})

test('mapping, duty, invigilation, monitoring, evaluation, and report screens render demo records', async () => {
  const screens = [
    [<SubjectCourseMappingScreen />, 'Subject & Course Mapping'],
    [<InvigilationAssignmentScreen />, 'Invigilator Assignment'],
    [<ExaminationDutyScheduleScreen />, 'Examination Duty Schedule'],
    [<ExamMonitoringScreen />, 'Exam Day Monitoring'],
    [<ExamEvaluationScreen />, 'Evaluation & Marks Tracking'],
    [<ExamReportsScreen />, 'Examination Reports'],
  ]
  for (const [component, heading] of screens) {
    const { unmount } = render(<MemoryRouter>{component}</MemoryRouter>)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy()
    unmount()
  }
})

test('report export becomes available for demo records in CSV mode', async () => {
  render(<ExamReportsScreen />)
  const exportButton = screen.getByRole('button', { name: 'Export CSV' })
  expect(exportButton.disabled).toBe(true)
  await screen.findByText(/Demo workspace/)
  await screen.findByText('Database Management Systems')
  fireEvent.change(screen.getByLabelText('Output'), { target: { value: 'csv' } })
  expect(exportButton.disabled).toBe(false)
})
