// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../context/AcademicContext', () => ({
  useAcademic: () => ({ selectedCollegeId: '42', selectedAcademicYearId: '2026' }),
}))

vi.mock('../../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ collegeId: '42', canAction: () => false }),
}))

vi.mock('../../services/scopedModulesService', () => ({
  list: vi.fn(async path => {
    if (path === 'faculty') return [{ facultyId: 7, fullName: 'Asha Rao', departmentName: 'Computer Science', designation: 'Professor', employeeId: 'F-007' }]
    if (path === 'students') return [{ studentId: 12, studentName: 'Kiran Das', rollNumber: 'CSE-012' }]
    if (path === 'exams') return [{ examId: 5, examName: 'Midterm Examination' }]
    if (path === 'exams/5/schedules') return [{ scheduleId: 9, subjectName: 'Networks', examDate: new Date().toISOString().slice(0, 10), startTime: '09:00', endTime: '12:00', classroomName: 'Hall A' }]
    if (path === 'marks') return [{ markId: 13, examId: 5, examName: 'Midterm Examination', studentId: 12, studentName: 'Kiran Das', subjectName: 'Networks', marksObtained: 84, approvalStatus: 'Pending' }]
    return []
  }),
  call: vi.fn(async path => path === 'exams/5/eligibility' ? ({ data: [{ examId: 5, studentId: 12, studentName: 'Kiran Das', rollNumber: 'CSE-012', eligibilityStatus: 'Eligible', registrationStatus: 'Registered' }] }) : path.startsWith('results/') ? ({ data: [{ examId: 5, examName: 'Midterm Examination', studentId: 12, subjectName: 'Networks', marks: 84, grade: 'A', status: 'Published' }] }) : ({ data: [] })),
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

test('registration reads live eligibility and unsupported attendance or incident writes are unavailable', async () => {
  const { call } = await import('../../services/scopedModulesService')
  const { unmount } = render(<ExamRegistrationScreen />)
  expect(await screen.findByText('Kiran Das')).toBeTruthy()
  expect(screen.getAllByText('Eligible').length).toBeGreaterThan(0)
  expect(call).toHaveBeenCalledWith('exams/5/eligibility', expect.objectContaining({ query: { collegeId: '42' } }))
  unmount()

  const { rerender } = render(<ExamAttendanceScreen />)
  expect(screen.getByText('Attendance service unavailable')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Mark absent/i })).toBeNull()
  rerender(<ExamIncidentsScreen />)
  expect(screen.getByText('Incident service unavailable')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Record incident/i })).toBeNull()
})

test('mapping, duty, invigilation, monitoring, evaluation, and report screens render their workspaces', async () => {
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

test('report export becomes available for loaded marks in CSV mode', async () => {
  render(<ExamReportsScreen />)
  const exportButton = screen.getByRole('button', { name: 'Export CSV' })
  expect(exportButton.disabled).toBe(true)
  await screen.findByText('Networks')
  fireEvent.change(screen.getByLabelText('Output'), { target: { value: 'csv' } })
  expect(exportButton.disabled).toBe(false)
})

test('subject mapping displays session dates in a readable format', async () => {
  const { list } = await import('../../services/scopedModulesService')
  list
    .mockImplementationOnce(async () => [{ examId: 5, examName: 'Midterm Examination' }])
    .mockImplementationOnce(async () => [{ scheduleId: 9, examId: 5, subjectName: 'Networks', examDate: '2026-12-23T00:00:00' }])

  render(<MemoryRouter><SubjectCourseMappingScreen /></MemoryRouter>)

  expect(await screen.findByText('23 Dec 2026')).toBeTruthy()
})

test('exam monitoring filters real sessions by status, incidents, invigilators, halls, and search', async () => {
  const { call, list } = await import('../../services/scopedModulesService')
  const { examIncidentsApi } = await import('../../api/apiEndpoints')
  const incidentRequest = vi.spyOn(examIncidentsApi, 'getAll').mockResolvedValue([
    { examScheduleId: 2, status: 'RESOLVED', description: 'Resolved issue' },
  ])
  const sessions = [
    { scheduleId: 1, subjectName: 'Networks', examDate: '2027-01-05', status: 'Scheduled', classroomName: 'Hall Alpha', hallAllocationCount: 2, invigilators: 'Asha Rao' },
    { scheduleId: 2, subjectName: 'Databases', examDate: '2027-01-06', status: 'Active', classroomName: 'Hall Beta', hallAllocationCount: 0, invigilators: '' },
    { scheduleId: 3, subjectName: 'Operating Systems', examDate: '2027-01-07', status: 'Completed', classroomName: 'Hall Gamma', hallAllocationCount: 1, invigilators: 'Ravi Das' },
    { scheduleId: 4, subjectName: 'Mathematics', examDate: '2027-01-08', status: 'Cancelled', classroomName: 'Hall Delta', hallAllocationCount: 0, invigilators: '' },
    { scheduleId: 5, subjectName: 'Physics', examDate: '2027-01-09', status: 'Postponed', classroomName: 'Hall Epsilon', hallAllocationCount: 0, invigilators: '' },
  ]
  list
    .mockImplementationOnce(async () => [{ examId: 5, examName: 'Session' }])
    .mockImplementationOnce(async () => sessions)
  call.mockImplementationOnce(async () => ({
    data: [
      { exam_schedule_id: 1, hall_count: 2 },
      { exam_schedule_id: 2, hall_count: 0 },
      { exam_schedule_id: 3, hall_count: 1 },
      { exam_schedule_id: 4, hall_count: 0 },
      { exam_schedule_id: 5, hall_count: 0 },
    ],
  }))

  try {
    render(<ExamMonitoringScreen />)

    await screen.findByText('Networks')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Issue Reported' }).disabled).toBe(false))
    const statusSelect = screen.getByLabelText('Status')
    expect([...statusSelect.options].map(option => option.textContent)).toEqual([
      'All', 'Scheduled', 'Active', 'Completed', 'Cancelled', 'Postponed',
    ])
    for (const session of sessions) expect(screen.getByText(session.subjectName)).toBeTruthy()
    expect(screen.getByText('Sessions').parentElement.querySelector('strong').textContent).toBe('5')

    for (const [label, sessionName] of [
      ['Scheduled', 'Networks'],
      ['Active', 'Databases'],
      ['Completed', 'Operating Systems'],
      ['Cancelled', 'Mathematics'],
      ['Postponed', 'Physics'],
    ]) {
      fireEvent.change(statusSelect, { target: { value: label.toLowerCase() } })
      expect(await screen.findByText(sessionName)).toBeTruthy()
      expect(sessions.filter(session => session.subjectName !== sessionName)
        .every(session => screen.queryByText(session.subjectName) === null)).toBe(true)
    }

    fireEvent.change(statusSelect, { target: { value: 'all' } })
    fireEvent.click(screen.getByRole('button', { name: 'Issue Reported' }))
    const search = screen.getByLabelText('Search')
    fireEvent.change(search, { target: { value: 'Hall Beta' } })
    expect(screen.getByText('Databases')).toBeTruthy()
    expect(screen.queryByText('Networks')).toBeNull()
    expect(screen.getAllByText('Reported incidents')[0].parentElement.querySelector('strong').textContent).toBe('1')
    fireEvent.change(search, { target: { value: 'Hall Alpha' } })
    expect(screen.getByText('No examination sessions match the selected filters.')).toBeTruthy()

    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Issue Reported' }))
    fireEvent.click(screen.getByRole('button', { name: 'Invigilator Unassigned' }))
    expect(screen.getByText('Sessions').parentElement.querySelector('strong').textContent).toBe('3')
    expect(screen.getByText('Mathematics')).toBeTruthy()
    expect(screen.queryByText('Networks')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Invigilator Unassigned' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hall Not Allocated' }))
    expect(screen.getByText('Sessions').parentElement.querySelector('strong').textContent).toBe('3')
    expect(screen.getByText('Physics')).toBeTruthy()
    expect(incidentRequest).toHaveBeenCalledTimes(1)
  } finally {
    incidentRequest.mockRestore()
  }
})

test('invigilation details present a readable date and time in the polished dialog', async () => {
  const { list } = await import('../../services/scopedModulesService')
  const originalList = list.getMockImplementation()
  list.mockImplementation(async path => {
    if (path === 'exams') return [{ examId: 5, examName: 'Mid Term Examination 2026' }]
    if (path === 'exams/5/schedules') return [{
      scheduleId: 9,
      subjectName: 'assa',
      examDate: '2026-12-23T00:00:00',
      startTime: '10:00:00',
      endTime: '12:00:00',
      classroomName: 'Classroom B-302',
    }]
    if (path === 'exam-schedules/hall-allocations') return [{
      examHallAllocationId: 31,
      examScheduleId: 9,
      examDate: '2026-12-23T00:00:00',
      classroomName: 'Classroom B-302',
      invigilatorFacultyId: 7,
      invigilatorName: 'Sandhya',
    }]
    return []
  })

  try {
    render(<MemoryRouter><InvigilationAssignmentScreen /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'View details' }))

    const dialog = screen.getByRole('dialog', { name: 'Mid Term Examination 2026' })
    expect(dialog.classList.contains('exam-dedicated__detail-modal')).toBe(true)
    expect(screen.getByText('23 Dec 2026')).toBeTruthy()
    expect(screen.getByText('10:00 – 12:00')).toBeTruthy()
    expect(within(dialog).getByText('Sandhya')).toBeTruthy()
  } finally {
    list.mockImplementation(originalList)
  }
})
