import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { facultyCreatePayload, facultyEmployeeCode, facultySaveErrorMessage } from './facultyContracts.js'
import { normalizeAttendanceRow } from '../utils/facultyAttendance.js'

test('faculty save failures explain identity conflicts without exposing infrastructure details', () => {
  assert.match(facultySaveErrorMessage({ code: 'USER_IDENTITY_CONFLICT' }), /Check both contact details/)
  assert.match(facultySaveErrorMessage({ code: 'FACULTY_USER_ALREADY_LINKED' }), /existing record/)
  const message = facultySaveErrorMessage({ status: 500, message: 'SQL exception secret' })
  assert.match(message, /Check the faculty directory/)
  assert.doesNotMatch(message, /SQL|secret/)
  const backendMessage = facultySaveErrorMessage({ status: 500, backendMessage: 'A database operation could not be completed.', correlationId: 'trace-123' })
  assert.match(backendMessage, /A database operation could not be completed/)
  assert.match(backendMessage, /trace-123/)
})

test('faculty creation explicitly requests account resolution unless an existing user is selected', () => {
  const value = { collegeId: 2, departmentId: 3, fullName: 'Faculty Member', employeeCategory: 'Teaching' }
  assert.equal(facultyCreatePayload(value).userId, 0)
  assert.equal(facultyCreatePayload({ ...value, userId: '19' }).userId, 19)
})

test('non-teaching laboratory creation uses the backend DTO and leaves optional contact fields out of the core request', () => {
  const payload = facultyCreatePayload({
    collegeId: '7', departmentId: '12', fullName: 'Laboratory Technician',
    employeeCategory: 'Non-Teaching', email: 'lab.tech@example.edu', mobile: '9876543210',
    employmentType: 'Permanent', alternateMobile: '', personalEmail: '',
    emergencyName: '', emergencyMobile: '', relationship: '',
  })
  assert.equal(payload.facultyType, 'NON_TEACHING')
  assert.equal(payload.collegeId, 7)
  assert.equal(payload.departmentId, 12)
  assert.equal(payload.facultyName, 'Laboratory Technician')
  assert.equal(payload.officialEmail, 'lab.tech@example.edu')
  assert.equal(payload.mobile, '9876543210')
  assert.equal('alternateMobile' in payload, false)
  assert.equal('personalEmail' in payload, false)
  assert.equal('emergencyContactNumber' in payload, false)
})

test('marking present survives refresh of a daily row with stale statusName', async () => {
  const app = setup({ records: [{ facultyId: 9, statusName: 'Not Marked', status: 'Not Marked' }] })
  app.facultyAttendanceApi.bulk = async () => ({ success: true }); app.facultyAttendanceApi.getDaily = async () => [{ facultyId:9,status:'Present',statusName:'Not Marked' }]
  await app.service.bulkAttendance({ facultyIds: [9], attendanceDate: '2026-09-22', status: 'Present' })
  const rows = await app.service.getDailyAttendance({ date: '2026-09-22' })
  assert.equal(rows.length, 1)
  assert.equal(normalizeAttendanceRow(rows[0], { daily: true, date: '2026-09-22' }).status, 'Present')
})

test('failed attendance writes reject without creating local success records', async () => {
  const app = setup()
  const fail = async () => { throw new Error('Unable to save attendance') }
  Object.assign(app.facultyAttendanceApi, { create: fail, update: fail, bulk: fail })
  await assert.rejects(app.service.createAttendance({ facultyId: 9, attendanceDate: '2026-09-22', status: 'Present' }), /Unable to save/)
  await assert.rejects(app.service.updateAttendance(1, { facultyId: 9, attendanceDate: '2026-09-22', status: 'Present' }), /Unable to save/)
  await assert.rejects(app.service.bulkAttendance({ facultyIds: [9], attendanceDate: '2026-09-22', status: 'Present' }), /Unable to save/)
  assert.equal((await app.service.getDailyAttendance({ date: '2026-09-22' })).length, 0)
})

const source = readFileSync(new URL('./facultyService.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '').replace(/export default facultyService/, '').replace(/export const /g, 'const ')

test('bulk attendance does not invent check-in or check-out times', async () => {
  const app = setup()
  app.facultyAttendanceApi.bulk = async () => ({ success: true })
  app.facultyAttendanceApi.getDaily = async () => [{ facultyId:9, status:'Present' }]
  await app.service.bulkAttendance({ facultyIds: [9], attendanceDate: '2026-09-22', status: 'Present' })
  const rows = await app.service.getDailyAttendance({ date: '2026-09-22' })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].status, 'Present')
  assert.equal(rows[0].checkIn ?? '', '')
  assert.equal(rows[0].checkOut ?? '', '')
})
function setup({ records = [], profiles = {}, cachedProfiles = {}, cachedFaculty = [], failProfile = false, colleges = [] } = {}) {
  const storage = new Map([
    ['pirnav-faculty-local-profiles-v1', JSON.stringify(cachedProfiles)],
    ['pirnav-faculty-local-records-v1', JSON.stringify(cachedFaculty)],
  ])
  let profileReads = 0
  const context = vm.createContext({
    API_BASE_URL: '', newestFirst: (_, rows) => rows, facultyCreatePayload, facultyEmployeeCode,
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    facultyApi: { getAll: async () => records, getById: async id => records.find(row => String(row.facultyId) === String(id)) },
    facultyMasterApi: { getColleges: async () => colleges },
    facultyAttendanceApi: { getDaily: async () => records },
    facultyProfileApi: { get: async id => { profileReads++; if (failProfile) throw Error('404'); return profiles[id] } },
    facultyDocumentApi: {}, facultyLeaveApi: {}, facultyPayrollApi: {}, facultySubjectAllocationApi: {},
  })
  vm.runInContext(source + '\nthis.service = facultyService; this.normalize = normalizeFaculty;', context)
  return { ...context, profileReads: () => profileReads }
}

test('a cached profile does not fabricate a photo absent from the backend', async () => {
  const app = setup({ records: [{ facultyId: 9, facultyName: 'Test Faculty' }], cachedProfiles: { 9: { photo: 'data:image/png;base64,test' } }, failProfile: true })
  const [member] = await app.service.list()
  assert.equal(member.photo, '')
  assert.equal(member.id, '9')
  assert.equal(app.profileReads(), 1)
})
test('list and detail obtain remote profile photo without replacing faculty ID', async () => {
  const app = setup({ records: [{ facultyId: 9, facultyName: 'Test Faculty' }], profiles: { 9: { id: 200, profilePhotoUrl: '/uploads/test.jpg' } } })
  assert.equal((await app.service.list())[0].photo, '/uploads/test.jpg')
  const member = await app.service.getById(9)
  assert.equal(member.id, '9')
  assert.equal(member.photo, '/uploads/test.jpg')
})
test('missing profile leaves the faculty row available', async () => {
  const app = setup({ records: [{ facultyId: 9 }], failProfile: true })
  assert.equal((await app.service.list())[0].id, '9')
})

test('college information does not change EMP codes in list, detail and save', async () => {
  const app = setup({ colleges: [{ collegeId: 2, collegeCode: 'BTECH', collegeName: 'B Tech College' }], records: [{ facultyId: 9, collegeId: 2, facultyCode: 'FAC001' }], failProfile: true })
  const [member] = await app.service.list()
  assert.equal(member.employeeId, 'EMP000009')
  assert.equal(app.normalize(member).employeeId, member.employeeId)
  assert.equal((await app.service.getById(9)).employeeId, member.employeeId)
  app.facultyApi.create = async () => ({ facultyId: 10, collegeId: 2 })
  assert.equal((await app.service.create({ collegeId: 2, departmentId: 3, employeeCategory: 'Teaching' })).employeeId, 'EMP000010')
})
test('existing photo avoids profile requests and placeholder aliases do not mask it', async () => {
  const app = setup({ records: [{ facultyId: 9, profilePhotoUrl: 'string', photo: '/uploads/test.jpg' }] })
  assert.equal((await app.service.list())[0].photo, '/uploads/test.jpg')
  assert.equal(app.profileReads(), 0)
})
test('a cached faculty record cannot replace a different real backend identity', async () => {
  const app = setup({ records: [{ facultyId: 9, collegeId: 1, facultyCode: 'FAC009' }], cachedFaculty: [{ id: 'old', collegeId: 1, employeeId: 'FAC009', photo: '/uploads/test.jpg' }] })
  const rows = await app.service.list()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, '9')
  assert.equal(rows[0].photo, '')
})

test('faculty code and employee ID remain independent without changing the primary key', () => {
  const app = setup()
  const member = app.normalize({ facultyId: 9, facultyCode: 'FAC001', employeeId: 'EMP000003' })
  assert.equal(member.id, '9')
  assert.equal(member.facultyCode, 'FAC001')
  assert.equal(member.employeeId, 'EMP000009')
  const legacy = app.normalize({ facultyId: 10, employeeId: 'FAC002' })
  assert.equal(legacy.facultyCode, 'FAC002')
  assert.equal(legacy.employeeId, 'EMP000010')
  const snake = app.normalize({ id: 'uuid', college_id: 2, faculty_code: 'FAC001', employee_id: 'EMP000004' })
  assert.equal(snake.id, 'uuid')
  assert.equal(snake.collegeId, 2)
  assert.equal(snake.facultyCode, 'FAC001')
  assert.equal(snake.employeeId, '')
})

test('identical faculty codes in different colleges do not merge cached records or photos', async () => {
  const app = setup({ records: [{ facultyId: 9, collegeId: 2, facultyCode: 'FAC001', employeeId: 'EMP000002' }], cachedFaculty: [{ id: '8', collegeId: 1, facultyCode: 'FAC001', employeeId: 'EMP000001', photo: '/uploads/other.jpg' }], failProfile: true })
  const rows = await app.service.list()
  assert.equal(rows.length, 1)
  assert.equal(rows.find(row => row.id === '9').photo, '')
  assert.equal(rows.find(row => row.id === '8'), undefined)
})

test('legacy codes without a college do not merge unrelated records', async () => {
  const app = setup({ records: [{ facultyId: 9, facultyCode: 'FAC001' }], cachedFaculty: [{ id: '8', employeeId: 'FAC001' }], failProfile: true })
  assert.equal((await app.service.list()).length, 1)
})

test('employee display code uses the faculty primary key independently of API codes', () => {
  const app = setup()
  assert.equal(app.normalize({ facultyId: 12, employeeCode: 'EMP000010', employeeId: 'EMP000009' }).employeeId, 'EMP000012')
  assert.equal(app.normalize({ facultyId: 12, employee_code: 'FAC001' }).employeeId, 'EMP000012')
})

test('list and detail replace FAC display with the same stable EMP code', async () => {
  const app = setup({ records: [{ facultyId: 9, collegeId: 1, facultyCode: 'FAC001' }], failProfile: true })
  assert.equal((await app.service.list())[0].employeeId, 'EMP000009')
  assert.equal((await app.service.getById(9)).employeeId, 'EMP000009')
  assert.equal(app.normalize({ facultyId: 2, faculty_code: 'FAC002' }).employeeId, 'EMP000002')
  assert.equal(app.normalize({ facultyId: 3, employeeCode: 'FAC003' }).employeeId, 'EMP000003')
})

test('displaying FAC codes does not merge different colleges', async () => {
  const app = setup({ records: [{ facultyId: 9, collegeId: 2, facultyCode: 'FAC001' }], cachedFaculty: [{ id: '8', collegeId: 1, facultyCode: 'FAC001', photo: '/uploads/other.jpg' }], failProfile: true })
  const rows = await app.service.list()
  assert.equal(rows.length, 1)
  assert.equal(rows.find(row => row.id === '9').photo, '')
})

test('different employee IDs do not merge through a shared legacy faculty code', async () => {
  const app = setup({ records: [{ facultyId: 9, collegeId: 1, facultyCode: 'FAC001', employeeCode: 'EMP000002' }], cachedFaculty: [{ id: '8', collegeId: 1, facultyCode: 'FAC001', employeeId: 'EMP000001', photo: '/uploads/other.jpg' }], failProfile: true })
  const rows = await app.service.list()
  assert.equal(rows.length, 1)
  assert.equal(rows.find(row => row.id === '9').photo, '')
})

test('hidden API references never display as employee IDs, including cached and attendance records', async () => {
  const reference = 'ba62a38459ea413cb10f9e4a8cef3e70'
  const app = setup({ records: [{ facultyId: 9, facultyCode: reference }], cachedFaculty: [{ id: '9', employeeId: reference }], failProfile: true })
  assert.equal(app.normalize({ employeeId: reference }).employeeId, '')
  assert.equal(app.normalize({ employeeCode: reference }).employeeId, '')
  assert.equal(app.normalize({ facultyId: 9, employeeId: reference, employeeCode: 'EMP000009' }).employeeId, 'EMP000009')
  assert.equal((await app.service.list())[0].employeeId, 'EMP000009')
})

test('create uses only server-assigned identifiers, never values supplied by the form', async () => {
  const app = setup()
  app.facultyApi.create = async () => ({ facultyId: 11, facultyCode: 'FAC001', employeeId: 'EMP000003' })
  const payload = { collegeId: 2, departmentId: 3, facultyCode: 'FAC999', employeeId: 'EMP999999', employeeCategory: 'Teaching' }
  const member = await app.service.create(payload)
  assert.equal(member.id, '11')
  assert.equal(member.facultyCode, 'FAC001')
  assert.equal(member.employeeId, 'EMP000011')
  app.facultyApi.create = async () => ({ facultyId: 12 })
  const missing = await app.service.create(payload)
  assert.equal(missing.facultyCode, '')
  assert.equal(missing.employeeId, 'EMP000012')
})
