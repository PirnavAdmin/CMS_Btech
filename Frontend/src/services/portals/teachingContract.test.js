import test from 'node:test'
import assert from 'node:assert/strict'
import { createTeachingService, rows, assessmentOptions } from './teachingContract.js'

test('assessment options normalize exam identifiers and retain only matching scope', () => {
  const result = assessmentOptions({ data: { exams: [
    { ExamId: 2, ExamName: 'Mid Semester', AcademicYearId: 4, SemesterId: 2 },
    { exam_id: 3, exam_name: 'Practical', subject_id: 8 },
    { id: 4, name: 'Another year', academicYearId: 99 },
    { id: 5, name: 'Another subject', subjectId: 99 },
    { name: 'Missing identifier' },
  ] } }, allocation)
  assert.deepEqual(result.map(row => [row.examId, row.examName]), [[2, 'Mid Semester'], [3, 'Practical']])
  assert.deepEqual(assessmentOptions({ data: [] }, allocation), [])
})

const allocation = { allocationId: 20, facultyId: 7, sectionId: 3, subjectId: 8, semesterId: 2, academicYearId: 4, status: true, sectionName: 'CSE A' }
test('Marks Entry uses authenticated self endpoints for identity, allocations, and rosters', async () => {
  const calls = []
  const service = createTeachingService({
    collegeId: () => '1', getIdentity: () => '500',
    request: async url => {
      calls.push(url)
      if (url.includes('/me/identity')) return { data: { facultyId: 7, userId: 500, collegeId: 1 } }
      if (url.includes('/me/allocations')) return { data: [
        { allocationId: 20, facultyId: 7, collegeId: 1, academicYearId: 4, academicYear: '2026-27', sectionId: 3, sectionName: 'CSE A', branchId: 2, branchName: 'CSE', semesterId: 5, semesterName: 'Semester 1', subjectId: 8, subjectName: 'Algorithms', subjectCode: 'CS201' },
      ] }
      if (url.includes('/me/students')) return { data: [
        { studentId: 10, collegeId: 1, academicYearId: 4, sectionId: 3, rollNumber: 'CSE001', fullName: 'Student One' },
      ] }
      if (url.includes('/me/exams')) return { data: [
        { examId: 30, examName: 'Mid Semester', examTypeId: 9, examTypeName: 'Internal', academicYearId: 4, semesterId: 5, branchId: 2, subjectId: 8, sectionId: 3 },
      ] }
      throw new Error(`Unexpected request: ${url}`)
    },
  })
  const result = await service.getMarksWorkspace()
  assert.equal(result.assignments[0].id, '20')
  assert.equal(result.students[0].name, 'Student One')
  assert.equal(result.students.length, 1)
  assert.equal(calls.some(url => url.includes('/faculty/search') || url.includes('/faculty-subject-allocations')), false)
  assert.ok(calls.some(url => url.includes('/teaching-faculty/me/identity')))
  assert.ok(calls.some(url => url.includes('/teaching-faculty/me/allocations')))
  assert.ok(calls.some(url => url.includes('/teaching-faculty/me/students')))
  assert.deepEqual(await service.getExams('20'), [{ examId: 30, examName: 'Mid Semester', examTypeId: 9, examTypeName: 'Internal', academicYearId: 4, semesterId: 5, branchId: 2, subjectId: 8, sectionId: 3 }])
  assert.ok(calls.some(url => url.includes('/teaching-faculty/me/exams?academicYearId=4')))
})
test('Meetings and Placement Coordination use the faculty self APIs and save meeting responses through the backend', async () => {
  const calls = []
  const service = createTeachingService({ collegeId: () => '1', request: async (url, options = {}) => {
    calls.push({ url, options })
    if (url.includes('/me/meetings/')) return { success: true }
    if (url.includes('/me/meetings')) return { data: [{ id: 7, title: 'Department review', invitationStatus: 'PENDING' }] }
    if (url.includes('/placements/faculty/drives')) return { data: [{ id: 12, driveName: 'Graduate Drive', jobTitle: 'Engineer' }] }
    throw new Error(`Unexpected request: ${url}`)
  } })
  assert.deepEqual(await service.getMeetings(), [{ id: 7, title: 'Department review', invitationStatus: 'PENDING' }])
  assert.deepEqual(await service.getPlacements(), [{ id: 12, driveName: 'Graduate Drive', jobTitle: 'Engineer' }])
  await service.respondToMeeting(7, 'accepted')
  assert.ok(calls.some(call => call.url === '/api/v1/teaching-faculty/me/meetings?collegeId=1'))
  assert.ok(calls.some(call => call.url === '/api/v1/placements/faculty/drives?collegeId=1'))
  const response = calls.find(call => call.url.includes('/me/meetings/7/response'))
  assert.equal(response.options.method, 'PATCH')
  assert.deepEqual(JSON.parse(response.options.body), { status: 'ACCEPTED' })
})
test('My Attendance resolves only the signed-in faculty identity in the current college', async () => {
  let identityCollege = 1
  const service = createTeachingService({
    collegeId: () => '1',
    request: async url => {
      assert.equal(url, '/api/v1/faculty-attendance/me/identity?collegeId=1')
      return { data: { facultyId: 7, collegeId: identityCollege } }
    },
  })
  assert.deepEqual(await service.getSelfAttendanceIdentity(), { facultyId: 7, collegeId: 1 })
  identityCollege = 2
  await assert.rejects(service.getSelfAttendanceIdentity(), /active faculty record in this college/)
})

test('Student Attendance loads only attendance-scoped identity, assignments and roster', async () => {
  const requests = []
  const service = createTeachingService({
    collegeId: () => '1',
    request: async url => {
      const { pathname, searchParams } = new URL(url, 'http://test')
      requests.push(pathname)
      switch (pathname) {
        case '/api/v1/student-attendance/me/identity':
          return { data: { facultyId: 7, collegeId: 1 } }
        case '/api/v1/student-attendance/me/allocations':
          assert.equal(searchParams.get('academicYearId'), '4')
          return { data: [{ ...allocation, collegeId: 1 }, { ...allocation, facultyId: 99, collegeId: 1 }] }
        case '/api/v1/student-attendance/me/students':
          assert.equal(searchParams.get('sectionId'), '3')
          assert.equal(searchParams.get('academicYearId'), '4')
          return { data: [{ studentId: 10, sectionId: 3, collegeId: 1 }] }
        default:
          assert.fail('Unexpected attendance request: ' + pathname)
      }
    },
  })
  const snapshot = await service.getSnapshot({ studentAttendance: true, academicYearId: 4 })
  assert.deepEqual(snapshot.assignments.map(row => row.id), ['20'])
  assert.deepEqual((await service.getClassRoster('20')).map(row => row.id), ['10'])
  assert.equal(requests.length, 3)
})

function setup({ profile = { facultyId: 7, fullName: 'Faculty' }, failRoster = false, failMark=false } = {}) {
  const calls = []
  let identity = 'user-1', createdSession=false, markFailed=false
  const service = createTeachingService({ collegeId: () => '1', getIdentity: () => identity, getProfile: async () => profile, request: async (url, options = {}) => {
    calls.push({ url, options })
    const parsed = new URL(url, 'http://test'), path = parsed.pathname
    if (options.method === 'POST' && path.endsWith('/sessions')) {createdSession=true;return { data: { attendanceSessionId: 40 } }}
    if(failMark && options.method==='PUT' && path.endsWith('/mark') && !markFailed){markFailed=true;throw Error('Mark unavailable')}
    if(failMark && createdSession && !options.method && path.endsWith('/sessions'))return {data:[{...allocation,attendanceSessionId:40,sessionStatus:'OPEN'}]}
    if (options.method) return { success: true }
    if (path.endsWith('/faculty-subject-allocations')) return { data: [allocation, { ...allocation, allocationId: 21, facultyId: 99 }, { ...allocation, allocationId: 22, collegeId: 2 }, { ...allocation, allocationId: 23, status: false }] }
    if (path.includes('/timetable-management/views/faculty/')) return { data: [{ facultyId: 7, subjectId: 8 }, { facultyId: 99 }] }
    if (path.includes('/sessions/') && path.endsWith('/students')) return { data: { students: [{studentId:10}] } }
    if (path.endsWith('/students')) { if (failRoster) throw new Error('Forbidden'); return { data: [{ studentId: 10, fullName: 'Student', studentCode: 'ROLL10', sectionId: 3, academicYearId: 4 }, { studentId: 11, sectionId: 99, academicYearId: 4 }] } }
    if (path.includes('/subjects/')) return { data: { subjectName: 'Data Structures', subjectCode: 'CS201' } }
    return { data: [] }
  } })
  return { service, calls, switchIdentity: () => { identity = 'user-2' } }
}
test('normalizes API envelopes and refuses unknown list shapes', () => {
  assert.deepEqual(rows({ data: { items: [1] } }), [1])
  assert.throws(() => rows({ success: true }), /unexpected list/)
})
test('loads only this faculty allocations, published timetable and assigned students', async () => {
  const { service, calls } = setup(), data = await service.getSnapshot()
  assert.equal(data.mode, 'live')
  assert.equal(data.assignments.length, 1)
  assert.equal(data.assignments[0].subjectName, 'Data Structures')
  assert.equal(data.students.length, 1)
  assert.equal(data.students[0].rollNumber, 'ROLL10')
  assert.equal(data.timetable.length, 1)
  assert.ok(calls.every(call => call.url.includes('collegeId=1')))
  assert.ok(!calls.some(call => new URL(call.url, 'http://test').pathname === '/api/v1/students'))
})
test('missing faculty mapping stops all academic data requests', async () => {
  const { service, calls } = setup({ profile: { id: 7 } })
  await assert.rejects(service.getSnapshot(), /not linked/)
  assert.equal(calls.length, 0)
})
test('partial API failures remain visible instead of turning into fabricated records', async () => {
  const { service } = setup({ failRoster: true }), data = await service.getSnapshot()
  assert.equal(data.students.length, 0)
  assert.match(data.warnings[0], /Forbidden/)
  assert.equal(data.assignments.length, 1)
})
test('attendance validates full roster then sends actual backend DTOs', async () => {
  const { service, calls } = setup(); await service.getSnapshot()
  await assert.rejects(service.saveAttendance({ allocationId: 20, date: '2026-01-10', records: [] }), /every student/)
  await assert.rejects(service.saveAttendance({ allocationId: 99, date: '2026-01-10', records: [] }), /assigned/)
  await service.saveAttendance({ allocationId: 20, date: '2026-01-10', records: [{ studentId: 10, attendanceStatus: 'PRESENT' }] })
  const created = calls.find(c => c.options.method === 'POST')
  assert.equal(JSON.parse(created.options.body).facultyId, 7)
  const marked = calls.find(c => c.options.method === 'PUT')
  assert.match(marked.url, /sessions\/40\/mark/)
  assert.equal(JSON.parse(marked.options.body).completeSession, true)
})
test('marks reject invalid ranges and students outside assigned class', async () => {
  const { service, calls } = setup(); await service.getSnapshot()
  const form = { allocationId: 20, examId: 1, studentId: 10, marksObtained: '25', maxMarks: '30' }
  await assert.rejects(service.saveMark({ ...form, studentId: 99 }), /assigned student/)
  await assert.rejects(service.saveMark({ ...form, marksObtained: '31' }), /Marks must/)
  await assert.rejects(service.saveMark({ ...form, marksObtained: '' }), /Marks must/)
  await service.saveMark(form)
  const posted = calls.find(c => c.options.method === 'POST')
  assert.equal(JSON.parse(posted.options.body).subjectId, 8)
  assert.equal(JSON.parse(posted.options.body).marksObtained, 25)
})
test('switching accounts invalidates the previous faculty workspace', async () => {
  const { service, switchIdentity } = setup(); await service.getSnapshot(); switchIdentity()
  await assert.rejects(service.getMarks(20, 1), /current faculty account/)
  await assert.rejects(service.requestLeave({}), /Reload/)
})

test('legacy profile resolves faculty ID through an exact user and college mapping', async () => {
  const searches = []
  const service = createTeachingService({ collegeId: () => '1', getProfile: async () => ({ id: 500, identifier: 'BTECH-FAC-013' }), request: async url => {
    if (url.includes('/faculty/search')) { searches.push(url); return { data: [{ facultyId: 9, userId: 999, collegeId: 1 }, { facultyId: 7, userId: 500, collegeId: 1 }, { facultyId: 8, userId: 500, collegeId: 2 }] } }
    return { data: [] }
  } })
  const data = await service.getSnapshot()
  assert.equal(data.facultyId, 7)
  assert.equal(searches.length, 1)
  assert.match(searches[0], /search=BTECH-FAC-013/)
})

test('ambiguous user mappings are rejected instead of selecting another faculty', async () => {
  const service = createTeachingService({ collegeId: () => '1', getProfile: async () => ({ id: 500, identifier: 'EMP1' }), request: async () => ({ data: [{ facultyId: 7, userId: 500, collegeId: 1 }, { facultyId: 8, userId: 500, collegeId: 1 }] }) })
  await assert.rejects(service.getSnapshot(), /Multiple faculty records/)
})

test('faculty timetable falls back to the scoped legacy route only when the modern route is absent', async () => {
  const calls = []
  const service = createTeachingService({ collegeId: () => '1', getProfile: async () => ({ facultyId: 7 }), request: async url => {
    calls.push(url)
    if (url.includes('/timetable-management/')) throw Object.assign(new Error('Unavailable'), { status: 404 })
    if (url.includes('/timetables/view/faculty')) return { data: [{ facultyId: 7, subjectName: 'Subject' }] }
    return { data: [] }
  } })
  const data = await service.getSnapshot()
  assert.equal(data.timetable.length, 1)
  assert.ok(calls.some(url => url.includes('view/faculty?facultyId=7')))
})

test('faculty timetable permission failures never fall back to another route', async () => {
  const calls = []
  const service = createTeachingService({ collegeId: () => '1', getProfile: async () => ({ facultyId: 7 }), request: async url => {
    calls.push(url)
    if (url.includes('/timetable-management/')) throw Object.assign(new Error('Forbidden'), { status: 403 })
    return { data: [] }
  } })
  const data = await service.getSnapshot()
  assert.match(data.timetableError, /Forbidden/)
  assert.ok(!calls.some(url => url.includes('/timetables/view/faculty')))
})

test('class marking retry resumes the acknowledged open session without a duplicate create',async()=>{
 const {service,calls}=setup({failMark:true});await service.getSnapshot();const input={allocationId:20,date:'2026-01-10',records:[{studentId:10,attendanceStatus:'PRESENT'}]};await assert.rejects(service.saveAttendance(input),/Mark unavailable/);await service.saveAttendance(input);assert.equal(calls.filter(row=>row.options.method==='POST').length,1);assert.equal(calls.filter(row=>row.options.method==='PUT').length,2)
})
