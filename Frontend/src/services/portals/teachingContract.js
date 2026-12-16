export const unwrap = value => value?.data ?? value
export function rows(value) {
  const data = unwrap(value)
  if (Array.isArray(data)) return data
  for (const key of ['items', 'records', 'students', 'sessions', 'entries', 'exams', 'requests', 'leaveRequests', 'balances', 'leaveBalances', 'types', 'leaveTypes', 'policies', 'leavePolicies']) if (Array.isArray(data?.[key])) return data[key]
  if (data?.data) return rows(data)
  throw new Error('The backend returned an unexpected list format. Please contact support.')
}
const id = value => String(value ?? '')
const same = (a, b) => id(a) === id(b)
const positive = value => Number.isSafeInteger(Number(value)) && Number(value) > 0
const enabled = value => ![false, 0, '0', 'Inactive', 'inactive', 'false'].includes(value)
export function assessmentOptions(response, assignment) {
  return rows(response).map(row => ({
    ...row,
    examId: row.examId ?? row.ExamId ?? row.exam_id ?? row.id,
    examName: row.examName ?? row.ExamName ?? row.exam_name ?? row.examinationName ?? row.name ?? row.title,
    academicYearId: row.academicYearId ?? row.AcademicYearId ?? row.academic_year_id,
    semesterId: row.semesterId ?? row.SemesterId ?? row.semester_id,
    branchId: row.branchId ?? row.BranchId ?? row.branch_id,
    subjectId: row.subjectId ?? row.SubjectId ?? row.subject_id,
    sectionId: row.sectionId ?? row.SectionId ?? row.section_id,
    maximumMarks: row.maximumMarks ?? row.maxMarks ?? row.MaximumMarks ?? row.max_marks,
    passingMarks: row.passingMarks ?? row.minimumPassingMarks ?? row.PassingMarks ?? row.passing_marks,
  })).filter(row => positive(row.examId) && ['academicYearId', 'semesterId', 'branchId', 'subjectId', 'sectionId'].every(key => !row[key] || !assignment[key] || same(row[key], assignment[key])))
    .map(row => ({ ...row, examName: row.examName || `Examination ${row.examId}` }))
}
export function createTeachingService({ request, getProfile, collegeId, getIdentity = () => '' }) {
  let workspace, revision = 0
  const pendingSessions=new Map(), savingSessions=new Set()
  const scoped = (path, params = {}) => {
    const query = new URLSearchParams(Object.entries({ ...params, collegeId: collegeId() }).filter(([, v]) => v !== undefined && v !== null && v !== ''))
    return `${path}?${query}`
  }
  const get = (path, params) => request(scoped(path, params))
  const facultyTimetable = async facultyId => {
    try { return await get(`/api/v1/timetable-management/views/faculty/${facultyId}`) }
    catch (error) {
      if (error.status !== 404 && error.code !== 'NON_JSON_RESPONSE') throw error
      return get('/api/v1/timetables/view/faculty', { facultyId })
    }
  }
  const send = (path, method, body) => request(scoped(path), { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
  const assignment = allocationId => {
    const row = workspace?.assignments.find(a => same(a.id, allocationId))
    if (!row || !same(workspace.collegeId, collegeId()) || !same(workspace.identity, getIdentity())) throw new Error('Choose a subject assigned to your current faculty account.')
    return row
  }
  const roster = a => workspace.students.filter(s => same(s.sectionId, a.sectionId) && same(s.academicYearId, a.academicYearId))
  const loadSessionRoster=async sessionId=>{const result=unwrap(await get('/api/v1/student-attendance/sessions/'+sessionId+'/students'));return {...result,students:rows(result)}}
  const resolveFacultyIdentity=async college=>{
      if (!positive(college)) throw new Error('Your login is missing a college mapping. Please contact your administrator.')
      const profile = await getProfile()
      let facultyId = profile.facultyId
      // The current shared profile DTO omits facultyId. Resolve only an exact
      // authenticated user/college mapping from a targeted employee search.
      if (!positive(facultyId) && positive(profile.id)) {
        const terms = [...new Set([profile.identifier, profile.email].filter(Boolean))]
        for (const search of terms) {
          const matches = rows(await get('/api/v1/faculty/search', { search, pageNumber: 1, pageSize: 100 })).filter(r => same(r.userId, profile.id) && same(r.collegeId, college))
          if (matches.length > 1) throw new Error('Multiple faculty records are linked to your account. Contact your administrator to correct the mapping.')
          if (matches.length === 1 && positive(matches[0].facultyId)) { facultyId = matches[0].facultyId; break }
        }
      }
      if (!positive(facultyId)) throw new Error('Your login profile is not linked to a faculty record. Ask your administrator to map your user account to your faculty ID.')
    return {profile,facultyId,collegeId:college}
  }

  return {
    async getAuthenticatedIdentity() {
      const requestedCollege = collegeId(), signedInUser = getIdentity()
      const identity = unwrap(await get('/api/v1/teaching-faculty/me/identity'))
      if (!positive(identity?.facultyId) || !positive(identity?.userId) || !positive(identity?.collegeId) ||
          (signedInUser && !same(identity.userId, signedInUser)) ||
          (requestedCollege && !same(identity.collegeId, requestedCollege)) ||
          !same(requestedCollege, identity.collegeId)) {
        throw new Error('Your login is not linked to an active faculty record in this college.')
      }
      return identity
    },
    async getMarksWorkspace() {
      const requestedCollege = collegeId()
      const signedInUser = getIdentity()
      const identity = unwrap(await get('/api/v1/teaching-faculty/me/identity'))
      if (!positive(identity?.facultyId) || !positive(identity?.userId) || !positive(identity?.collegeId) ||
          (signedInUser && !same(identity.userId, signedInUser)) ||
          (requestedCollege && !same(identity.collegeId, requestedCollege))) {
        throw new Error('Your login is not linked to an active faculty record in this college.')
      }

      const allocations = rows(await get('/api/v1/teaching-faculty/me/allocations'))
        .filter(row => same(row.facultyId, identity.facultyId) && same(row.collegeId, identity.collegeId) &&
          enabled(row.status) && positive(row.sectionId) && positive(row.subjectId) && positive(row.academicYearId))
        .map(row => ({
          ...row,
          id: id(row.allocationId ?? row.id),
          academicYearName: row.academicYearName || row.academicYear,
          subjectName: row.subjectName || row.subject,
          sectionName: row.sectionName || row.section,
        }))

      const scopes = [...new Map(allocations.map(row => [`${row.academicYearId}:${row.sectionId}`, {
        academicYearId: row.academicYearId, sectionId: row.sectionId,
      }])).values()]
      const rosters = await Promise.all(scopes.map(async scope => ({
        scope,
        students: rows(await get('/api/v1/teaching-faculty/me/students', scope)),
      })))
      const assignmentsByScope = new Map(allocations.map(row => [`${row.academicYearId}:${row.sectionId}`, row]))
      const students = rosters.flatMap(({ scope, students: rosterRows }) => rosterRows
        .filter(row => same(row.collegeId, identity.collegeId) && same(row.sectionId, scope.sectionId) &&
          same(row.academicYearId, scope.academicYearId) && positive(row.studentId ?? row.id))
        .map(row => ({
          ...row,
          id: id(row.studentId ?? row.id),
          sectionId: id(row.sectionId),
          academicYearId: id(row.academicYearId),
          name: row.fullName || row.studentName || row.name || 'Name unavailable',
          rollNumber: row.rollNumber || row.studentCode || 'Not assigned',
          attendancePercentage: row.attendancePercentage ?? null,
          sectionName: row.sectionName || assignmentsByScope.get(`${scope.academicYearId}:${scope.sectionId}`)?.sectionName,
        })))
      workspace = {
        me: identity,
        facultyId: identity.facultyId,
        collegeId: identity.collegeId,
        identity: signedInUser,
        assignments: allocations,
        students: [...new Map(students.map(row => [`${row.id}:${row.sectionId}:${row.academicYearId}`, row])).values()],
        studentAttendance: false,
        mode: 'live',
      }
      if ((requestedCollege && !same(requestedCollege, identity.collegeId)) || !same(getIdentity(), signedInUser)) throw new Error('Your faculty account changed. Reload Marks Entry.')
      return workspace
    },
    async getFacultyIdentity(){const college=collegeId(),identity=getIdentity();const result=await resolveFacultyIdentity(college);if(!same(college,collegeId())||!same(identity,getIdentity()))throw new Error('Your faculty account changed. Reload attendance.');return result},
    async getSelfAttendanceIdentity() {
      const college = collegeId(), identity = getIdentity()
      const profile = unwrap(await get('/api/v1/faculty-attendance/me/identity'))
      if (!same(college, collegeId()) || !same(identity, getIdentity())) throw new Error('Your faculty account changed. Reload attendance.')
      if (!positive(profile?.facultyId) || !positive(college) || !same(profile.collegeId, college)) {
        throw new Error('Your login profile is not linked to an active faculty record in this college.')
      }
      return { ...profile, facultyId: profile.facultyId, collegeId: profile.collegeId }
    },
    async getSnapshot({ studentAttendance = false, academicYearId } = {}) {
      workspace = null
      const version = ++revision, identity = getIdentity()
      const college = collegeId()
      if (studentAttendance) {
        const [profileResponse, allocationResponse] = await Promise.all([
          get('/api/v1/student-attendance/me/identity'),
          get('/api/v1/student-attendance/me/allocations', { academicYearId }),
        ])
        const profile = unwrap(profileResponse)
        const facultyId = profile?.facultyId
        if (!positive(facultyId) || !same(profile.collegeId, college)) throw new Error('Your login profile is not linked to an active faculty record in this college.')
        const assignments = rows(allocationResponse)
          .filter(row => same(row.facultyId, facultyId) && same(row.collegeId, college) && enabled(row.status) && positive(row.sectionId) && positive(row.subjectId))
          .map(row => ({ ...row, id: id(row.allocationId) }))
        if (!same(college, collegeId()) || !same(identity, getIdentity()) || version !== revision) throw new Error('Account context changed. Reload your workspace.')
        workspace = { me: profile, facultyId, collegeId: college, identity, assignments, studentAttendance, mode: 'live' }
        return workspace
      }
      const {profile,facultyId}=await resolveFacultyIdentity(college)
      const allocations = rows(await get('/api/v1/faculty-subject-allocations', { facultyId })).filter(r => same(r.facultyId, facultyId) && enabled(r.status) && (!r.collegeId || same(r.collegeId, college)))
      const assignments = allocations.filter(r => positive(r.sectionId) && positive(r.subjectId)).map(r => ({ ...r, id: id(r.allocationId ?? r.id), subjectName: r.subjectName || `Subject ${r.subjectId}`, sectionName: r.sectionName || `Section ${r.sectionId}` }))
      const warnings = []
      const sectionIds = [...new Set(assignments.map(r => id(r.sectionId)))]
      const subjectIds = [...new Set(assignments.map(r => id(r.subjectId)))]
      const requests = [facultyTimetable(facultyId), ...sectionIds.map(sectionId => get(`/api/v1/sections/${sectionId}/students`)), ...subjectIds.map(subjectId => get(`/api/v1/subjects/${subjectId}`))]
      const results = await Promise.allSettled(requests)
      const students = [], subjects = new Map()
      let timetable = [], timetableError = ''
      results.forEach((result, i) => {
        if (result.status === 'rejected') {
          const message = `${i === 0 ? 'Timetable' : i <= sectionIds.length ? `Students in section ${sectionIds[i - 1]}` : `Subject ${subjectIds[i - sectionIds.length - 1]}`}: ${result.reason.message}`
          warnings.push(message)
          if (!i) timetableError = message
          return
        }
        try {
          if (i === 0) timetable = rows(result.value).filter(r => same(r.facultyId, facultyId) && (!r.collegeId || same(r.collegeId, college)))
          else if (i <= sectionIds.length) {
            const sectionId = sectionIds[i - 1]
            rows(result.value).filter(r => (!r.sectionId || same(r.sectionId, sectionId)) && (!r.collegeId || same(r.collegeId, college))).forEach(r => students.push({ ...r, id: id(r.studentId ?? r.id), sectionId, name: r.fullName || r.studentName || r.name || 'Name unavailable', rollNumber: r.rollNumber || r.studentCode || 'Not assigned', sectionName: assignments.find(a => same(a.sectionId, sectionId))?.sectionName }))
          } else subjects.set(subjectIds[i - sectionIds.length - 1], unwrap(result.value))
        } catch (error) { warnings.push(`${i === 0 ? 'Timetable' : i <= sectionIds.length ? 'Students' : 'Subject'}: ${error.message}`); if (!i) timetableError = error.message }
      })
      assignments.forEach(a => { const subject = subjects.get(id(a.subjectId)); if (subject) Object.assign(a, { subjectName: subject.subjectName || subject.name || a.subjectName, subjectCode: subject.subjectCode || subject.code || '', credits: subject.credits, subjectType: subject.subjectType || subject.type }) })
      if (!same(college, collegeId()) || !same(identity, getIdentity()) || version !== revision) throw new Error('Account context changed. Reload your workspace.')
      workspace = { me: profile, facultyId, collegeId: college, identity, assignments, students: [...new Map(students.filter(s => positive(s.id)).map(s => [`${s.id}:${s.sectionId}`, s])).values()], timetable, timetableError, warnings, mode: 'live' }
      return workspace
    },
    async getSessions(allocationId, date) {
      const a = assignment(allocationId)
      return rows(await get('/api/v1/student-attendance/sessions', { facultyId: workspace.facultyId, sectionId: a.sectionId, subjectId: a.subjectId, academicYearId: a.academicYearId, fromDate: date, toDate: date })).filter(r => same(r.facultyId, workspace.facultyId) && same(r.sectionId, a.sectionId) && same(r.subjectId, a.subjectId))
    },
    async getClassRoster(allocationId) {
      const a=assignment(allocationId), college=workspace.collegeId
      const response = workspace.studentAttendance
        ? await get('/api/v1/student-attendance/me/students', { sectionId: a.sectionId, academicYearId: a.academicYearId })
        : await get('/api/v1/sections/'+a.sectionId+'/students')
      const data = rows(response)
      assignment(allocationId)
      return data.filter(row=>positive(row.studentId ?? row.id)&&(!row.sectionId||same(row.sectionId,a.sectionId))&&(!row.collegeId||same(row.collegeId,college))).map(row=>({...row,id:id(row.studentId ?? row.id),name:row.fullName || row.studentName || row.name || 'Name unavailable',rollNumber:row.rollNumber || row.studentCode || '—'}))
    },
    async getSessionHistory(allocationId) {
      const a=assignment(allocationId), end=new Date(), start=new Date(end)
      start.setUTCDate(start.getUTCDate()-29)
      const facultyId=workspace.facultyId
      return rows(await get('/api/v1/student-attendance/sessions',{facultyId,sectionId:a.sectionId,subjectId:a.subjectId,academicYearId:a.academicYearId,fromDate:start.toISOString().slice(0,10),toDate:end.toISOString().slice(0,10)})).filter(row=>same(row.facultyId,facultyId)&&same(row.sectionId,a.sectionId)&&same(row.subjectId,a.subjectId))
    },
    async getSessionRoster(allocationId,date,sessionId) {
      assignment(allocationId)
      if(!positive(sessionId) || !(await this.getSessions(allocationId,date)).some(row=>same(row.attendanceSessionId,sessionId)))throw new Error('Select a session assigned to this class and date.')
      assignment(allocationId)
      return loadSessionRoster(sessionId)
    },
    async reopenAttendance(allocationId,date,sessionId) {
      const sessions=await this.getSessions(allocationId,date)
      assignment(allocationId)
      if(!sessions.some(row=>same(row.attendanceSessionId,sessionId)&&row.sessionStatus==='COMPLETED'))throw new Error('Select a completed session for this class.')
      return send('/api/v1/student-attendance/sessions/'+sessionId+'/status','PATCH',{sessionStatus:'OPEN'})
    },
    async saveAttendance({ allocationId, date, records, sessionId }) {
      const a = assignment(allocationId), owner=workspace
      const today = new Date(); today.setHours(23, 59, 59, 999)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || new Date(date) > today) throw new Error('Select a valid attendance date, today or earlier.')
      if (!records?.length || new Set(records.map(r => id(r.studentId))).size !== records.length || records.some(r => !positive(r.studentId) || !['PRESENT', 'ABSENT', 'LATE', 'LEAVE'].includes(r.attendanceStatus))) throw new Error('Mark attendance for every student in the assigned section.')
      const key=[workspace.identity,workspace.collegeId,allocationId,date].join(':')
      if(savingSessions.has(key))throw new Error('Attendance is already being saved.')
      savingSessions.add(key)
      try {
      const sessions = await this.getSessions(allocationId, date)
      if(workspace!==owner)throw new Error('Your class scope changed. Reload the register.')
      const pending=pendingSessions.get(key)
      if(!sessionId && positive(pending))sessionId=pending
      if(!sessionId && pending==='unknown') {
        const open=sessions.filter(row=>row.sessionStatus==='OPEN')
        if(open.length!==1)throw new Error('Verify the previous submission in the session register before retrying.')
        sessionId=open[0].attendanceSessionId
      }
      if (sessionId && !sessions.some(s => same(s.attendanceSessionId, sessionId) && s.sessionStatus === 'OPEN')) throw new Error('This session is no longer open. Reload attendance.')
      if (!sessionId) {
        if (sessions.length) throw new Error('A session already exists for this date. Open the existing session to continue.')
        const currentRoster=await this.getClassRoster(allocationId)
        if(workspace!==owner)throw new Error('Your class scope changed. Reload the register.')
        if(currentRoster.length!==records.length || currentRoster.some(row=>!records.some(mark=>same(mark.studentId,row.id))))throw new Error('Mark attendance for every student in the current section roster.')
        pendingSessions.set(key,'unknown')
        let created;try{created = unwrap(await send('/api/v1/student-attendance/sessions', 'POST', { academicYearId: Number(a.academicYearId), semesterId: Number(a.semesterId), sectionId: Number(a.sectionId), subjectId: Number(a.subjectId), facultyId: Number(workspace.facultyId), attendanceDate: date }))}catch(error){if(error.status>=400 && error.status<500)pendingSessions.delete(key);throw error}
        sessionId = created?.attendanceSessionId
        if(positive(sessionId))pendingSessions.set(key,sessionId)
      }
      if (!positive(sessionId)) throw new Error('The backend did not return a valid attendance session ID.')
      const fresh=await loadSessionRoster(sessionId)
      if(workspace!==owner)throw new Error('Your class scope changed. Reload the register.')
      const ids=new Set(fresh.students.map(row=>id(row.studentId)))
      if(ids.size!==records.length || records.some(row=>!ids.has(id(row.studentId))))throw new Error('The session roster changed. Reload the register and explicitly mark the assigned students.')
      const result=await send(`/api/v1/student-attendance/sessions/${sessionId}/mark`, 'PUT', { students: records, markUnlistedAsAbsent: false, completeSession: true })
      pendingSessions.delete(key);return result
      }finally{savingSessions.delete(key)}
    },
    async getExams(allocationId) { const a = assignment(allocationId); return assessmentOptions(await get('/api/v1/teaching-faculty/me/exams', { academicYearId: a.academicYearId }), a) },
    async getMeetings() { return rows(await get('/api/v1/teaching-faculty/me/meetings')) },
    async respondToMeeting(meetingId, status) {
      if (!positive(meetingId) || !['ACCEPTED', 'DECLINED', 'TENTATIVE'].includes(String(status || '').toUpperCase())) throw new Error('Choose a valid meeting response.')
      return send(`/api/v1/teaching-faculty/me/meetings/${Number(meetingId)}/response`, 'PATCH', { status: String(status).toUpperCase() })
    },
    async getPlacements() {
      const currentCollegeId = collegeId()
      if (!positive(currentCollegeId)) return []
      return rows(await get('/api/v1/placements/faculty/drives', { collegeId: currentCollegeId })).map(row => ({
        ...row,
        id: row.id ?? row.driveId,
        driveName: row.driveName || row.name,
        jobTitle: row.jobTitle || row.role,
        driveStartAt: row.driveStartAt || row.startDate,
        driveEndAt: row.driveEndAt || row.endDate,
        status: row.status || row.driveStatus,
      }))
    },
    async getPlacementMentoring() {
      return rows(await get('/api/v1/teaching-faculty/me/placement-mentoring')).map(row => ({
        ...row,
        id: row.id ?? row.studentId,
        name: row.name ?? row.studentName,
        roll: row.roll ?? row.rollNumber,
        branch: row.branch ?? row.branchName,
        preparationStatus: row.preparationStatus ?? 'NOT_STARTED',
        percentage: row.percentage ?? row.overallPercentage,
        cgpa: row.cgpa ?? row.overallCgpa,
        totalBacklogs: row.totalBacklogs ?? 0,
      }))
    },
    async updatePlacementMentoringStatus(studentId, status) {
      if (!positive(studentId) || !['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED_PREPARATION'].includes(status)) throw new Error('Choose a valid preparation status.')
      return request(scoped(`/api/v1/teaching-faculty/me/placement-mentoring/${studentId}/status`), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
    },
    async getPlacementMentoringExport() {
      return rows(await get('/api/v1/teaching-faculty/me/placement-mentoring/export'))
    },
    async getMarks(allocationId, examId) { const a = assignment(allocationId); if (!positive(examId)) return []; return rows(await get('/api/v1/marks', { examId, sectionId: a.sectionId, subjectId: a.subjectId })).filter(r => same(r.subjectId, a.subjectId) && (!r.sectionId || same(r.sectionId, a.sectionId)) && roster(a).some(s => same(s.id, r.studentId))) },
    async saveMark({ allocationId, examId, studentId, marksObtained, maxMarks }) {
      const a = assignment(allocationId)
      if (!positive(examId) || !roster(a).some(s => same(s.id, studentId))) throw new Error('Select a valid examination and assigned student.')
      if (marksObtained === '' || maxMarks === '' || !Number.isFinite(Number(marksObtained)) || !Number.isFinite(Number(maxMarks)) || Number(maxMarks) <= 0 || Number(marksObtained) < 0 || Number(marksObtained) > Number(maxMarks)) throw new Error('Marks must be between zero and the maximum marks.')
      return send('/api/v1/marks', 'POST', { examId: Number(examId), subjectId: Number(a.subjectId), sectionId: Number(a.sectionId), studentId: Number(studentId), marksObtained: Number(marksObtained), maxMarks: Number(maxMarks) })
    },
    async leaveOptions() {
      const [types, policies] = await Promise.all([get('/api/v1/faculty-leave/types'), get('/api/v1/faculty-leave/policies')])
      const allPolicies = rows(policies)
      return { types: rows(types).filter(r => enabled(r.status) && String(r.status).toLowerCase() !== 'inactive'), policies: allPolicies.filter(r => enabled(r.status) && String(r.status).toLowerCase() !== 'inactive' && ['teaching', 'both'].includes(String(r.applicableTo).toLowerCase())), allPolicies }
    },
    async getLeaveData() {
      const identity = await this.getSelfAttendanceIdentity()
      const currentCollege = collegeId(), accountIdentity = getIdentity()
      workspace = { me: identity, facultyId: identity.facultyId, collegeId: currentCollege, identity: accountIdentity, mode: 'live' }
      const [requestResponse, balanceResponse, options, facultyResponse] = await Promise.all([
        get('/api/v1/faculty-leave/requests'),
        get('/api/v1/faculty-leave/balances', { facultyId: identity.facultyId }),
        this.leaveOptions(),
        get(`/api/v1/faculty/${identity.facultyId}`).catch(() => null),
      ])
      if (!same(currentCollege, collegeId()) || !same(accountIdentity, getIdentity()) || !same(workspace?.facultyId, identity.facultyId)) throw new Error('Your faculty account changed. Reload Leave Management.')
      const faculty = unwrap(facultyResponse)
      const departmentId = faculty?.departmentId ?? faculty?.DepartmentId ?? identity.departmentId ?? identity.DepartmentId
      let departmentRecord = faculty?.department ?? faculty?.Department ?? faculty?.departmentDetails ?? identity.department ?? identity.Department
      if ((!departmentRecord || typeof departmentRecord !== 'object') && departmentId) {
        departmentRecord = await get(`/api/v1/departments/${departmentId}`).catch(() => null)
        departmentRecord = unwrap(departmentRecord)
      }
      if (!same(currentCollege, collegeId()) || !same(accountIdentity, getIdentity()) || !same(workspace?.facultyId, identity.facultyId)) throw new Error('Your faculty account changed. Reload Leave Management.')
      const me = { ...identity, ...(faculty && typeof faculty === 'object' ? faculty : {}),
        departmentName: faculty?.departmentName ?? faculty?.DepartmentName ?? identity.departmentName ?? identity.DepartmentName ?? departmentRecord?.departmentName ?? departmentRecord?.name ?? departmentRecord?.Name ?? (typeof departmentRecord === 'string' ? departmentRecord : ''),
        departmentCode: faculty?.departmentShortCode ?? faculty?.DepartmentShortCode ?? faculty?.departmentCode ?? faculty?.DepartmentCode ?? faculty?.deptCode ?? faculty?.DeptCode ?? faculty?.departmentAbbreviation ?? faculty?.DepartmentAbbreviation ?? identity.departmentShortCode ?? identity.DepartmentShortCode ?? identity.departmentCode ?? identity.DepartmentCode ?? identity.deptCode ?? identity.DeptCode ?? departmentRecord?.departmentShortCode ?? departmentRecord?.DepartmentShortCode ?? departmentRecord?.departmentCode ?? departmentRecord?.DepartmentCode ?? departmentRecord?.deptCode ?? departmentRecord?.DeptCode ?? departmentRecord?.departmentAbbreviation ?? departmentRecord?.DepartmentAbbreviation ?? departmentRecord?.shortCode ?? departmentRecord?.ShortCode ?? departmentRecord?.code ?? departmentRecord?.Code ?? '',
      }
      return { me, requests: rows(requestResponse), balances: rows(balanceResponse), ...options }
    },
    async requestLeave(form) {
      if (!workspace || !same(workspace.collegeId, collegeId()) || !same(workspace.identity, getIdentity())) throw new Error('Reload your faculty workspace.')
      const from = new Date(`${form.from}T00:00:00Z`), to = new Date(`${form.to}T00:00:00Z`)
      if (!Number.isFinite(+from) || !Number.isFinite(+to) || to < from || String(form.reason || '').trim().length < 8) throw new Error('Choose a valid leave period and enter a reason of at least 8 characters.')
      const options = await this.leaveOptions()
      if (!options.types.some(r => same(r.id ?? r.leaveTypeId, form.typeId)) || !options.policies.some(r => same(r.id ?? r.policyId, form.policyId) && String(r.from).slice(0, 10) <= form.from && String(r.to).slice(0, 10) >= form.to)) throw new Error('Choose an active leave type and a policy covering the requested dates.')
      const days = Number(form.days)
      if (!Number.isFinite(days) || days <= 0) throw new Error('Select dates that include at least one working leave day.')
      return send('/api/v1/faculty-leave/requests', 'POST', { facultyId: Number(workspace.facultyId), policyId: form.policyId, leaveTypeId: form.typeId, fromDate: form.from, toDate: form.to, days, reason: form.reason.trim() })
    },
    async cancelLeaveRequest(requestId) {
      if (!workspace || !same(workspace.collegeId, collegeId()) || !same(workspace.identity, getIdentity())) throw new Error('Reload your faculty workspace.')
      if (!positive(requestId)) throw new Error('Choose a valid pending leave request.')
      return request(scoped(`/api/v1/teaching-faculty/me/leave/${Number(requestId)}/cancel`), { method: 'PATCH' })
    },
  }
}