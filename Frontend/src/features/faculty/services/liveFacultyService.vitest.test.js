import { beforeEach, expect, test, vi } from 'vitest'
import { authenticatedRequest, profileApi } from '../../../api/apiEndpoints.js'
import { createLiveFacultyService, getUpcomingClasses } from './liveFacultyService.js'

vi.mock('../../../api/apiEndpoints.js', () => ({
  API_BASE_URL: '', authenticatedRequest: vi.fn(), blobRequest: vi.fn(),
  profileApi: { getProfile: vi.fn() },
}))

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
})

test('faculty dashboard reads live totals and carries the selected scope', async () => {
  profileApi.getProfile.mockResolvedValue({ fullName: 'Faculty member' })
  authenticatedRequest.mockImplementation(async url => ({
    data: url.includes('/dashboard?') ? { myStudents: 14, academicYear: '2026-27' } : [],
  }))
  const result = await createLiveFacultyService({ collegeId: 7, academicYearId: 4 }).getDashboardSnapshot()
  expect(result.kpis.myStudents).toBe(14)
  expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/teaching-faculty/me/dashboard?collegeId=7&academicYearId=4', { method: 'GET' })
})

test('dashboard expands weekly timetable rows into the next future class occurrences', () => {
  const classes = getUpcomingClasses([
    { id: 1, day: 'Thursday', startTime: '09:00', endTime: '10:00', subjectName: 'Past class' },
    { id: 2, dayOfWeek: 'THURSDAY', startTime: '11:00', endTime: '12:00', subjectName: 'Current day class', sectionName: 'CSE-3A' },
    { id: 3, day: 'Friday', startTime: '09:30', endTime: '10:30', subjectName: 'Next day class' },
  ], new Date('2026-12-17T05:00:00.000Z'))
  expect(classes).toHaveLength(3)
  expect(classes[0]).toMatchObject({ subjectName: 'Current day class', dateKey: '2026-12-17', time: '11:00 – 12:00', sectionName: 'CSE-3A' })
  expect(classes[1]).toMatchObject({ subjectName: 'Next day class', dateKey: '2026-12-18' })
  expect(classes[2]).toMatchObject({ subjectName: 'Past class', dateKey: '2026-12-24' })
})

test('dashboard normalizes database-style meeting fields and shows scheduled meeting details', async () => {
  profileApi.getProfile.mockResolvedValue({ fullName: 'Faculty member' })
  authenticatedRequest.mockImplementation(async url => {
    if (url.includes('/dashboard?')) return { data: { myStudents: 1, academicYear: '2026-27' } }
    if (url.includes('/meetings?')) return { data: [{ meeting_id: 31, meeting_title: 'Department Review', meeting_date: '2999-01-01', start_time: '10:30', end_time: '11:15', venue: 'Board Room', invitation_status: 'ACCEPTED' }] }
    return { data: [] }
  })
  const snapshot = await createLiveFacultyService({ collegeId: 7, academicYearId: 4 }).getDashboardSnapshot()
  expect(snapshot.upcomingMeetings).toEqual([expect.objectContaining({ id: '31', title: 'Department Review', time: '10:30 – 11:15', venue: 'Board Room' })])
})

test('faculty dashboard fetches an allocated room when the schedule response omits it', async () => {
  profileApi.getProfile.mockResolvedValue({ fullName: 'Faculty member' })
  authenticatedRequest.mockImplementation(async url => {
    if (url.includes('/dashboard?')) return { data: { myStudents: 1, academicYear: '2026-27' } }
    if (url.includes('/exam-schedules?')) return { data: [{ id: 45, examName: 'Mid Term', date: '2999-01-01', startTime: '09:00', endTime: '12:00' }] }
    if (url.includes('/exam-schedules/hall-allocations?')) return { data: [{ exam_schedule_id: 45, classroom_name: 'Engineering Block · Room 204', classroom_code: 'EB-204', status: 1 }] }
    return { data: [] }
  })

  const snapshot = await createLiveFacultyService({ collegeId: 7, academicYearId: 4 }).getDashboardSnapshot()

  expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/teaching-faculty/me/exam-schedules?collegeId=7&academicYearId=4', { method: 'GET' })
  expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/exam-schedules/hall-allocations?examScheduleId=45', { method: 'GET' })
  expect(snapshot.upcomingExams).toEqual([expect.objectContaining({ id: '45', room: 'Engineering Block · Room 204' })])
})

test('material upload sends the actual file and section IDs as multipart data', async () => {
  authenticatedRequest.mockResolvedValue({ data: { id: '22' } })
  const file = new File(['content'], 'notes.pdf')
  const service = createLiveFacultyService({ collegeId: 7, academicYearId: 4 })
  expect(await service.uploadStudyMaterial({ title: 'Notes', subjectId: '8', visibleSections: ['3', '5'], file })).toEqual({ id: '22' })
  const [url, request] = authenticatedRequest.mock.calls[0]
  expect(url).toContain('/teaching-faculty/me/materials')
  expect(request.method).toBe('POST')
  expect(request.body.get('file')).toBe(file)
  expect(request.body.getAll('visibleSections')).toEqual(['3', '5'])
  expect(request.body.get('academicYearId')).toBe('4')
})

test('assignments use the faculty scope and send only the assignment write contract', async () => {
  authenticatedRequest.mockResolvedValue({ data: { id: 22 } })
  const service = createLiveFacultyService({ collegeId: 7, academicYearId: 4 })
  await service.saveAssignment(null, { title: 'Lab', allocationId: '8', studentIds: ['3'], status: 'Draft', referenceFiles: [] })
  const [url, request] = authenticatedRequest.mock.calls[0]
  expect(url).toBe('/api/v1/teaching-faculty/me/assignments?collegeId=7&academicYearId=4')
  expect(request.method).toBe('POST')
  expect(JSON.parse(request.body)).toEqual({ title: 'Lab', allocationId: 8, studentIds: [3], status: 'Draft' })
})

test('faculty events and elective decisions use the live faculty and approval APIs', async () => {
  authenticatedRequest.mockImplementation(async url => {
    if (url.includes('/events?')) return { data: [{ eventId: 12, eventName: 'Project Expo', startAt: '2026-12-15T09:00:00', venue: 'Main Hall', registrationStatus: null }] }
    if (url.endsWith('/electives?collegeId=7&academicYearId=4')) return { data: [{ id: 25, selectionId: 25, subjectName: 'AI', status: 'PENDING' }] }
    return { data: { success: true } }
  })
  const service = createLiveFacultyService({ collegeId: 7, academicYearId: 4 })
  expect(await service.getEvents()).toEqual([expect.objectContaining({ id: '12', title: 'Project Expo', date: '2026-12-15T09:00:00', registered: false })])
  expect(await service.getElectives()).toEqual([expect.objectContaining({ id: '25', status: 'Pending' })])
  await service.updateElectiveApproval('25', 'Approved', 'Prerequisites verified')
  const [url, request] = authenticatedRequest.mock.calls.at(-1)
  expect(url).toBe('/api/v1/electives/selections/25/approval')
  expect(request.method).toBe('PATCH')
  expect(JSON.parse(request.body)).toEqual({ approvalStatus: 'APPROVED', remarks: 'Prerequisites verified' })
})

test('meeting response writes through the faculty self-service endpoint', async () => {
  authenticatedRequest.mockResolvedValue({ data: { success: true } })
  const service = createLiveFacultyService({ collegeId: 7, academicYearId: 4 })
  await service.respondToMeeting('31', 'DECLINED')
  const [url, request] = authenticatedRequest.mock.calls[0]
  expect(url).toBe('/api/v1/teaching-faculty/me/meetings/31/response?collegeId=7&academicYearId=4')
  expect(request.method).toBe('PATCH')
  expect(JSON.parse(request.body)).toEqual({ status: 'DECLINED' })
})
