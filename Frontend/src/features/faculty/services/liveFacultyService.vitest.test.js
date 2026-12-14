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

test('faculty events and elective decisions use the live faculty and approval APIs', async () => {
  authenticatedRequest.mockImplementation(async (url, options) => {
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

test('placement coordination reads drives assigned to the faculty without campus filtering', async () => {
  authenticatedRequest.mockResolvedValue({
    data: [{ id: 31, driveName: 'Graduate hiring drive', jobTitle: 'Placement coordinator' }],
  })
  const service = createLiveFacultyService({ collegeId: 7, academicYearId: 4 })
  expect(await service.getPlacements()).toEqual([
    expect.objectContaining({ id: '31', title: 'Graduate hiring drive', jobTitle: 'Placement coordinator' }),
  ])
  expect(authenticatedRequest).toHaveBeenCalledWith(
    '/api/v1/teaching-faculty/me/placements?collegeId=7&academicYearId=4',
    { method: 'GET' },
  )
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
