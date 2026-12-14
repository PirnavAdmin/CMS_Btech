import test from 'node:test'
import assert from 'node:assert/strict'
import {createStudentAttendanceWriter} from './studentAttendanceSaveWorkflow.js'
import {createFacultyAttendanceWriter} from './facultyAttendanceSaveWorkflow.js'
const session={collegeId:7,academicYearId:1,semesterId:4,sectionId:5,subjectId:6,facultyId:9,date:'2026-11-05',records:[{studentId:11,status:'Present'}]}
function studentFixture(){const calls=[];const api={list:async()=>[],create:async body=>{calls.push(['create',body]);return {attendanceSessionId:41}},getStudents:async()=>({students:[{studentId:11}]}),mark:async(id,body)=>{calls.push(['mark',id,body]);return {sessionStatus:'COMPLETED'}}};return {api,calls,write:createStudentAttendanceWriter(api)}}
test('student attendance preserves existing DTO and completes only explicit backend roster marks',async()=>{const f=studentFixture();const result=await f.write(session);assert.equal(result.attendanceSessionId,41);assert.equal(f.calls[0][1].subjectId,6);assert.deepEqual(f.calls[1][2],{students:[{studentId:11,attendanceStatus:'PRESENT',remarks:null}],markUnlistedAsAbsent:false,completeSession:true})})
test('student mark failure retries acknowledged session without creating another',async()=>{const f=studentFixture();let fail=true;f.api.mark=async id=>{f.calls.push(['mark',id]);if(fail){fail=false;throw Error('Mark offline')}return {}};await assert.rejects(f.write(session),/Mark offline/);await f.write(session);assert.equal(f.calls.filter(row=>row[0]==='create').length,1);assert.equal(f.calls.filter(row=>row[0]==='mark').length,2)})
test('student changed roster does not fabricate absent marks and preserves created identity',async()=>{const f=studentFixture();f.api.getStudents=async()=>({students:[{studentId:11},{studentId:12}]});await assert.rejects(f.write(session),/roster changed/);assert.equal(f.calls.length,1);await f.write({...session,records:[...session.records,{studentId:12,status:'Excused'}]});assert.equal(f.calls.filter(row=>row[0]==='create').length,1);assert.equal(f.calls[1][2].students[1].attendanceStatus,'LEAVE')})
test('student attendance rejects fake IDs, impossible dates and unmarked students',async()=>{const f=studentFixture();for(const patch of [{subjectId:'SUB6'},{sectionId:0},{date:'2026-02-31'},{records:[{studentId:11,status:''}]}])await assert.rejects(f.write({...session,...patch}));assert.equal(f.calls.length,0)})
test('student existing completed session blocks duplicate creation by actual subject ID',async()=>{const f=studentFixture();f.api.list=async()=>[{...session,attendanceDate:session.date,sessionStatus:'COMPLETED',attendanceSessionId:41}];await assert.rejects(f.write(session),/already exists/);assert.equal(f.calls.length,0)})
test('student existing open session resumes marking without create',async()=>{const f=studentFixture();f.api.list=async()=>[{...session,attendanceDate:session.date,sessionStatus:'OPEN',attendanceSessionId:41}];await f.write(session);assert.equal(f.calls[0][0],'mark')})
test('scheduled attendance distinguishes two periods for the same subject on one day', async () => {
  const f = studentFixture()
  f.api.list = async () => [{ ...session, timetableEntryId: 20, attendanceDate: session.date, sessionStatus: 'COMPLETED', attendanceSessionId: 40 }]
  await f.write({ ...session, timetableId: 3, timetableEntryId: 21, timetableSlotId: 8 })
  assert.equal(f.calls[0][1].timetableEntryId, 21)
  assert.equal(f.calls[0][1].timetableSlotId, 8)
  await assert.rejects(f.write({ ...session, timetableEntryId: 20 }), /already exists/)
  assert.equal(f.calls.filter(([action]) => action === 'create').length, 1)
})
test('resuming a partially marked open session submits only unmarked students', async () => {
  const f = studentFixture()
  f.api.list = async () => [{ ...session, attendanceDate: session.date, sessionStatus: 'OPEN', attendanceSessionId: 41 }]
  f.api.getStudents = async () => ({ students: [
    { studentId: 11, attendanceDetailId: 50, attendanceStatus: 'PRESENT' },
    { studentId: 12, attendanceStatus: 'UNMARKED' },
  ] })
  await f.write({ ...session, records: [...session.records, { studentId: 12, status: 'Absent' }] })
  assert.deepEqual(f.calls[0][2].students, [{ studentId: 12, attendanceStatus: 'ABSENT', remarks: null }])
})
test('completing missing marks reopens the same session and retries a failed write without reopening again', async () => {
  const f = studentFixture()
  const saved = { ...session, attendanceDate: session.date, sessionStatus: 'COMPLETED', attendanceSessionId: 41 }
  f.api.list = async () => [saved]
  f.api.getStudents = async () => ({ sessionStatus: saved.sessionStatus, students: [
    { studentId: 11, attendanceDetailId: 50, attendanceStatus: 'PRESENT' },
    { studentId: 12, attendanceStatus: 'UNMARKED' },
  ] })
  f.api.updateStatus = async (id, payload) => { f.calls.push(['status', id, payload]); saved.sessionStatus = payload.sessionStatus }
  const mark = f.api.mark
  let fail = true
  f.api.mark = async (...args) => {
    if (fail) { fail = false; throw Error('Mark offline') }
    return mark(...args)
  }
  const draft = { ...session, resumeSessionId: 41, records: [...session.records, { studentId: 12, status: 'Absent' }] }
  await assert.rejects(f.write({ ...draft, records: [{ studentId: 11, status: 'Absent' }, draft.records[1]] }), /cannot be overwritten/)
  assert.deepEqual(f.calls, [])
  await assert.rejects(f.write(draft), /Mark offline/)
  await f.write(draft)
  assert.deepEqual(f.calls, [
    ['status', 41, { sessionStatus: 'OPEN' }],
    ['mark', 41, { students: [{ studentId: 12, attendanceStatus: 'ABSENT', remarks: null }], markUnlistedAsAbsent: false, completeSession: true }],
  ])
})
test('completing missing marks never creates a replacement if the session disappeared', async () => {
  const f = studentFixture()
  await assert.rejects(f.write({ ...session, resumeSessionId: 41 }), /session changed/)
  assert.deepEqual(f.calls, [])
})
test('student missing create identity blocks blind retry',async()=>{const f=studentFixture();let count=0;f.api.create=async()=>{count++;return {}};await assert.rejects(f.write(session),/did not include/);await assert.rejects(f.write(session),/Verify the previous/);assert.equal(count,1)})
test('student backend validation rejection allows corrected retry',async()=>{const f=studentFixture();let count=0;f.api.create=async()=>{if(++count===1)throw Object.assign(Error('Invalid faculty'),{status:400});return {id:41}};await assert.rejects(f.write(session),/Invalid faculty/);await f.write({...session,facultyId:10});assert.equal(count,2)})
function facultyFixture(){const calls=[];const api={createAttendance:async()=>{calls.push('create');return {id:51}},updateAttendance:async()=>calls.push('update'),checkIn:async()=>calls.push('in'),checkOut:async()=>calls.push('out')};return {api,calls,write:createFacultyAttendanceWriter(api)}}
const faculty={facultyId:9,date:'2026-11-05',payload:{attendanceDate:'2026-11-05',checkIn:'09:12',checkOut:'17:04'},status:'Present'}
test('faculty check-out failure retries only incomplete step with actual saved identity',async()=>{const f=facultyFixture();let fail=true;f.api.checkOut=async id=>{assert.equal(id,51);f.calls.push('out');if(fail){fail=false;throw Error('Clock offline')}};await assert.rejects(f.write(faculty),/Clock offline/);await f.write(faculty);assert.deepEqual(f.calls,['create','in','out','out'])})
test('faculty acknowledged save refresh retry does not repeat writes',async()=>{const f=facultyFixture();await f.write(faculty);await f.write(faculty);assert.deepEqual(f.calls,['create','in','out'])})
test('faculty missing identity blocks repeated create and can recover from real refreshed identity',async()=>{const f=facultyFixture();f.api.createAttendance=async()=>{f.calls.push('create');return {}};await assert.rejects(f.write(faculty),/without an identity/);await assert.rejects(f.write(faculty),/Verify this date/);await f.write({...faculty,id:51});assert.deepEqual(f.calls,['create','update','in','out'])})
test('faculty existing attendance update failure remains retryable',async()=>{const f=facultyFixture();let fail=true;f.api.updateAttendance=async()=>{f.calls.push('update');if(fail){fail=false;throw Error('Update denied')}};await assert.rejects(f.write({...faculty,id:51}),/Update denied/);await f.write({...faculty,id:51});assert.deepEqual(f.calls,['update','update','in','out'])})
