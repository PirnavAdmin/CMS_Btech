const identity = value => Number.isSafeInteger(Number(value)) && Number(value)>0
const statusValue = {Present:'PRESENT',Absent:'ABSENT',Late:'LATE',Excused:'LEAVE'}
// Only acknowledged identities and operation progress are retained; records remain API-owned.
export function createStudentAttendanceWriter(api,onRecorded=()=>{}) {
 const progress=new Map(),locks=new Set()
 return async session=>{
  for(const field of ['academicYearId','semesterId','sectionId','subjectId','facultyId'])if(!identity(session[field]))throw Error('Select a valid '+field+' before saving attendance.')
  if(session.collegeId!=null && !identity(session.collegeId))throw Error('Select a valid college before saving attendance.')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(session.date || '') || (Number.isNaN(Date.parse(session.date+'T00:00:00Z')) || new Date(session.date+'T00:00:00Z').toISOString().slice(0,10)!==session.date))throw Error('Select a valid attendance date.')
  const records=session.records || []
  if(!records.length || records.some(row=>!identity(row.studentId)||!statusValue[row.status]))throw Error('Load and explicitly mark every student before saving attendance.')
  if(new Set(records.map(row=>String(row.studentId))).size!==records.length)throw Error('The attendance roster contains duplicate student identities.')
  const timetable = Object.fromEntries(['timetableEntryId', 'timetableId', 'timetableSlotId']
    .filter(field => identity(session[field])).map(field => [field, Number(session[field])]))
  const resumeId = session.resumeSessionId
  if (resumeId != null && !identity(resumeId)) throw Error('The existing attendance session could not be identified.')
  const key=[session.collegeId,session.academicYearId,session.semesterId,session.sectionId,session.date,timetable.timetableEntryId || 'manual',session.subjectId,session.facultyId].join(':')
  if(locks.has(key))throw Error('Attendance for this class is already being saved.')
  const state=progress.get(key)||{};progress.set(key,state);locks.add(key)
  try {
   if(state.completed && !resumeId)throw Error('Attendance for this class has already been saved. Open the existing session for corrections.')
   if(resumeId && state.id && Number(state.id)!==Number(resumeId))throw Error('The attendance session changed. Reload the roster before saving.')
   if(!state.id){
    const existing=await api.list({...(session.collegeId?{collegeId:session.collegeId}:{}),academicYearId:session.academicYearId,semesterId:session.semesterId,sectionId:session.sectionId,subjectId:session.subjectId,fromDate:session.date,toDate:session.date})
    const match=existing.find(row=>String(row.sectionId)===String(session.sectionId)
      && String(row.attendanceDate || row.date).slice(0,10)===session.date
      && (timetable.timetableEntryId
        ? Number(row.timetableEntryId) === timetable.timetableEntryId
        : !row.timetableEntryId && !row.timetableSlotId && String(row.subjectId) === String(session.subjectId)
          && (!row.facultyId || String(row.facultyId) === String(session.facultyId))))
    const matchId = match?.attendanceSessionId || match?.sessionId || match?.id
    if(resumeId && Number(matchId)!==Number(resumeId))throw Error('The attendance session changed. Reload the roster before saving.')
    if(match){
     if(match.facultyId && String(match.facultyId)!==String(session.facultyId))throw Error('The session is assigned to another faculty member. Open the existing session to review it.')
     const status = String(match.sessionStatus).toUpperCase()
     if(status!=='OPEN' && !(resumeId && status==='COMPLETED'))throw Error('Attendance for this section, date, and subject already exists. Open the existing session to make corrections.')
     state.id=matchId;state.saved=match
    }
    if(!state.id){
     if(state.uncertain)throw Error('Verify the previous session in the register before creating again; its identity was not confirmed.')
     state.uncertain=true
     let saved;try{saved=await api.create({academicYearId:Number(session.academicYearId),semesterId:Number(session.semesterId),sectionId:Number(session.sectionId),subjectId:Number(session.subjectId),facultyId:Number(session.facultyId),attendanceDate:session.date,remarks:session.remarks || null,...timetable,...(session.collegeId?{collegeId:Number(session.collegeId)}:{})})
     }catch(reason){if(Number(reason.status)>=400 && Number(reason.status)<500)state.uncertain=false;throw reason}
     state.saved=saved;state.id=saved.attendanceSessionId || saved.sessionId || saved.id
     if(!identity(state.id))throw Error('Session was created, but the API response did not include attendanceSessionId. Verify the register before creating again.')
    }
   }
   if(!identity(state.id))throw Error('The saved session identity is unavailable. Verify the register before retrying.')
   const college = resumeId ? { collegeId: session.collegeId } : undefined
   const response=await api.getStudents(state.id, college),roster=Array.isArray(response.students)?response.students:[]
   if(!roster.length)throw Error('The session has no students in its backend roster. Check section assignments before retrying.')
   const marks=new Map(records.map(row=>[String(row.studentId),row]))
   if(roster.length!==marks.size || roster.some(row=>!marks.has(String(row.studentId ?? row.id))))throw Error('The backend roster changed. Reload and explicitly mark all assigned students before retrying.')
   const pending = roster.flatMap(row => {
    const record = marks.get(String(row.studentId ?? row.id))
    const attendanceStatus = statusValue[record.status]
    if (row.attendanceDetailId) {
     if (row.attendanceStatus !== attendanceStatus) throw Error('Previously saved marks cannot be overwritten through this attendance workflow.')
     return []
    }
    return [{ studentId: Number(record.studentId), attendanceStatus, remarks: record.remarks || null }]
   })
   const sessionStatus = String(response.sessionStatus ?? state.saved?.sessionStatus ?? '').toUpperCase()
   if(resumeId && !['OPEN','COMPLETED'].includes(sessionStatus))throw Error('The attendance session is no longer available for marking.')
   if(resumeId && sessionStatus==='COMPLETED' && pending.length) {
    await api.updateStatus(state.id, { sessionStatus: 'OPEN' }, college)
    state.saved = { ...state.saved, sessionStatus: 'OPEN' }
   }
   const marked = pending.length
    ? await api.mark(state.id, { students: pending, markUnlistedAsAbsent: false, completeSession: true }, college)
    : resumeId && sessionStatus==='COMPLETED'
      ? { sessionStatus }
      : await api.updateStatus(state.id, { sessionStatus: 'COMPLETED' }, college)
   const result={...state.saved,...marked,attendanceSessionId:state.id};state.completed=true;onRecorded(result);return result
  } finally{locks.delete(key)}
 }
}
