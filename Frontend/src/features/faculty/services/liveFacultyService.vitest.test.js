import { beforeEach, expect, test, vi } from 'vitest'
import { authenticatedRequest, profileApi } from '../../../api/apiEndpoints.js'
import { createLiveFacultyService } from './liveFacultyService.js'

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

test('meetings and placements use their documented routes and return backend rows', async () => {
  const meetings = [{ id: 12, title: 'Faculty review', type: 'Meeting', date: '2026-12-08', startTime: '09:00', endTime: '10:00', venue: 'Room 2', status: 'SCHEDULED', invitationStatus: 'PENDING' }]
  const placements = [{ id: 21, driveName: 'Engineering drive', jobTitle: 'Engineer', driveStartAt: '2026-12-10T09:00:00', driveEndAt: '2026-12-10T16:00:00', venue: 'Hall A', status: 'SCHEDULED', companyId: 5 }]
  authenticatedRequest.mockImplementation(async url => ({ data: url.includes('/meetings') ? meetings : placements }))
  const service = createLiveFacultyService({ collegeId: 7, academicYearId: 4 })
  expect(await service.getMeetings()).toEqual(meetings)
  expect(await service.getPlacements()).toEqual(placements)
  expect(authenticatedRequest.mock.calls[0]).toEqual(['/api/v1/teaching-faculty/me/meetings', { method: 'GET' }])
  expect(authenticatedRequest.mock.calls[1]).toEqual(['/api/v1/teaching-faculty/me/placements?academicYearId=4', { method: 'GET' }])
})

test('meeting responses are sent through the authenticated response endpoint', async () => {
  authenticatedRequest.mockResolvedValue({ data: { success: true } })
  await createLiveFacultyService().respondToMeeting(12, 'ACCEPTED')
  expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/teaching-faculty/me/meetings/12/response', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'ACCEPTED' }),
  })
})
