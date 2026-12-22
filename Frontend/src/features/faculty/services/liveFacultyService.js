import { useContext, useMemo } from 'react'
import { API_BASE_URL, authenticatedRequest, blobRequest, profileApi } from '../../../api/apiEndpoints.js'
import AcademicContext from '../../../context/AcademicContext.jsx'
import { getCampusSelection } from '../../../utils/campusSelection.js'

const list = value => {
  if (!Array.isArray(value)) throw new Error('The college service returned an invalid faculty list.')
  return value
}
const asId = value => String(value ?? '')
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const localDay = (date = new Date()) => new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(date)
const todayDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date)
const dateValue = value => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value).slice(0, 10) : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date)
}
const displayDate = value => value ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(value)) : 'Date to be announced'
const byId = rows => [...new Map(rows.map(row => [row.id, row])).values()]
const examRoomName = row => {
  const room = [row.room, row.roomName, row.room_name, row.classroomName, row.classroom_name,
    row.classroomCode, row.classroom_code, row.venue, row.classroom]
    .find(value => value !== undefined && value !== null && value !== '')
  if (Array.isArray(room)) {
    const names = room.map(value => typeof value === 'object'
      ? value.classroomName || value.classroom_name || value.roomName || value.room_name || value.classroomCode || value.classroom_code || value.roomCode || value.name
      : value).filter(Boolean)
    return names.join(', ') || 'Room to be announced'
  }
  if (room && typeof room === 'object') {
    return room.classroomName || room.classroom_name || room.roomName || room.room_name || room.classroomCode || room.classroom_code || room.roomCode || room.name || 'Room to be announced'
  }
  return String(room || 'Room to be announced')
}
const timeMinutes = value => {
  const match = String(value || '').match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i)
  if (!match) return null
  let hours = Number(match[1]) % 12
  if (match[3]?.toUpperCase() === 'PM') hours += 12
  return hours * 60 + Number(match[2])
}

export function getUpcomingClasses(weekly = [], now = new Date(), limit = 4) {
  const today = todayDate(now)
  const [year, month, day] = today.split('-').map(Number)
  const base = new Date(Date.UTC(year, month - 1, day))
  const clockParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number)
  const currentMinutes = clockParts[0] * 60 + clockParts[1]
  const candidates = []

  for (const row of weekly) {
    const rawDay = String(row.day ?? row.dayOfWeek ?? row.day_of_week ?? '').trim().toLowerCase()
    const targetDay = weekdays.findIndex(value => value.toLowerCase() === rawDay)
    if (targetDay < 0) continue
    const start = row.startTime ?? row.start_time ?? String(row.slotTime || '').split(/\s+[–-]\s+/)[0]
    const startMinute = timeMinutes(start)
    for (let offset = 0; offset < 14; offset += 1) {
      const occurrence = new Date(base.getTime() + offset * 86400000)
      if (occurrence.getUTCDay() !== targetDay || (offset === 0 && startMinute != null && startMinute <= currentMinutes)) continue
      const date = occurrence.toISOString().slice(0, 10)
      const end = row.endTime ?? row.end_time
      candidates.push({
        ...row,
        id: `${asId(row.id ?? row.timetableEntryId ?? row.timetable_entry_id)}-${date}`,
        dateKey: date,
        date: displayDate(date),
        time: row.slotTime || [start, end].filter(Boolean).join(' – ') || 'Time to be announced',
        subjectName: row.subjectName || row.subjectTitle || row.subject || 'Scheduled class',
        sectionName: row.sectionName || row.section || '',
        room: row.room || row.roomName || row.classroom || 'Room to be announced',
        sortTime: startMinute ?? 0,
      })
      break
    }
  }
  return candidates.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.sortTime - b.sortTime).slice(0, limit)
}

export function useLiveFacultyService() {
  const { selectedCollegeId, selectedAcademicYearId } = useContext(AcademicContext) || {}
  return useMemo(() => createLiveFacultyService({
    collegeId: selectedCollegeId, academicYearId: selectedAcademicYearId,
  }), [selectedCollegeId, selectedAcademicYearId])
}

export function createLiveFacultyService({ collegeId, academicYearId } = {}) {
  // Faculty self-service endpoints derive ownership from the signed-in user.
  // Avoid adding a remembered campus unless a caller explicitly asks for it:
  // stale or cross-college selections make these reads fail with 403.
  const urlFor = (path, { includeCampus = false } = {}) => {
    const query = new URLSearchParams()
    if (collegeId) query.set('collegeId', collegeId)
    if (academicYearId) query.set('academicYearId', academicYearId)
    const campusId = includeCampus ? getCampusSelection(collegeId) : null
    if (campusId) query.set('campusId', campusId)
    return `${API_BASE_URL}/api/v1/teaching-faculty/me/${path}?${query}`
  }
  const read = async (path, method = 'GET', options, scope) => {
    const response = await authenticatedRequest(urlFor(path, scope), { method, ...options })
    return response?.data
  }
  const writeAssignment = (path, method, body) => read(path, method, body === undefined ? undefined : {
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const getTimetable = async () => {
    const weekly = list(await read('timetable'))
    const today = localDay().toLowerCase()
    return { weekly, today: weekly.filter(row => String(row.day ?? row.dayOfWeek ?? row.day_of_week ?? '').toLowerCase() === today) }
  }
  const getStudents = async () => {
    const students = list(await read('students')).map(row => ({
      ...row, id: asId(row.studentId), name: row.fullName, sectionId: asId(row.sectionId),
      courseId: asId(row.courseId), branchId: asId(row.branchId), branch: row.branchName,
    }))
    const sections = byId(students.map(row => ({
      id: row.sectionId, name: row.sectionName, courseId: row.courseId, courseName: row.courseName,
      branchId: row.branchId, branchName: row.branchName, semesterId: row.semesterId, semesterName: row.semesterName,
    })))
    return { students, sections }
  }
  const getSubjects = async () => {
    const allocations = list(await read('allocations')).map(row => ({
      ...row, id: asId(row.allocationId), subjectId: asId(row.subjectId), sectionId: asId(row.sectionId),
    }))
    const subjects = byId(allocations.map(row => ({
      ...row, id: row.subjectId, code: row.subjectCode, name: row.subjectName, type: row.subjectType,
    })))
    for (const subject of subjects) {
      const assigned = allocations.filter(row => row.subjectId === subject.id)
      subject.sections = [...new Set(assigned.map(row => row.sectionId))]
      subject.totalHoursPerWeek = assigned.reduce((sum, row) => sum + Number(row.periodsPerWeek || 0), 0)
    }
    return {
      subjects, allocations,
      workload: { totalHoursPerWeek: allocations.reduce((sum, row) => sum + Number(row.periodsPerWeek || 0), 0) },
    }
  }
  return {
    getStudents, getSubjects, getTimetable,
    async getAssignments() { return list(await read('assignments', 'GET', { cache: 'no-store' })) },
    getAssignment: id => read(`assignments/${id}`),
    saveAssignment(id, assignment) {
      const { allocationId, title, description, instructions, type, startDate, dueDate, submissionDeadline,
        maxMarks, priority, difficulty, status, allowResubmission, studentIds } = assignment
      return writeAssignment(id ? `assignments/${id}` : 'assignments', id ? 'PUT' : 'POST', {
        allocationId: Number(allocationId), title, description, instructions, type, startDate, dueDate, submissionDeadline,
        maxMarks, priority, difficulty, status, allowResubmission, studentIds: studentIds.map(Number),
      })
    },
    changeAssignmentStatus: (id, status) => writeAssignment(`assignments/${id}/status`, 'PATCH', { status }),
    deleteAssignment: id => writeAssignment(`assignments/${id}`, 'DELETE'),
    getAssignmentGrading: () => read('assignments/grading'),
    saveAssignmentGrading: criteria => writeAssignment('assignments/grading', 'PUT', criteria),
    saveAssignmentSubmission(id, studentId, submission) {
      const { status, submittedAt, marks, grade, gradeOverride, feedback } = submission
      return writeAssignment(`assignments/${id}/submissions/${studentId}`, 'PUT', {
        status, submittedAt: submittedAt || null, marks: marks === '' ? null : Number(marks),
        grade: grade || null, gradeOverride: marks !== '' && Boolean(gradeOverride), feedback,
      })
    },
    uploadAssignmentFile(id, file, studentId) {
      const body = new FormData()
      body.append('file', file)
      if (studentId) body.append('studentId', studentId)
      return read(`assignments/${id}/files`, 'POST', { body })
    },
    deleteAssignmentFile: (id, fileId) => read(`assignments/${id}/files/${fileId}`, 'DELETE'),
    downloadAssignmentFile: (id, fileId) => blobRequest(urlFor(`assignments/${id}/files/${fileId}/download`)),
    async getExams() {
      const [exams, schedule] = await Promise.all([read('exams'), read('exam-schedules')])
      const examRows = list(exams).map(row => ({ ...row,
        id: row.examId ?? row.id,
        name: row.examName ?? row.name,
        type: row.examTypeName ?? row.examType ?? row.type,
        startDate: row.startDate ?? row.examDate,
        endDate: row.endDate ?? row.examDate,
        academicYear: row.academicYear ?? row.academicYearName,
        semester: row.semester ?? row.semesterName ?? row.semesterNumber,
        branch: row.branchName ?? row.branch,
        section: row.sectionName ?? row.section,
        status: row.status ?? row.statusName ?? (row.statusValue === 1 ? 'Active' : row.statusValue === 0 ? 'Inactive' : undefined),
      }))
      return {
        exams: byId(examRows),
        schedule: list(schedule).map(row => ({ ...row,
          id: row.examScheduleId ?? row.exam_schedule_id ?? row.id,
          subjectCode: row.subjectCode ?? row.subject_code,
          subjectName: row.subjectName ?? row.subject_name,
          date: row.date ?? row.examDate ?? row.scheduledDate,
          time: row.time || [row.startTime ?? row.start_time, row.endTime ?? row.end_time].filter(Boolean).join(' – '),
          semester: row.semester ?? row.semesterName ?? row.semesterNumber,
          room: row.room ?? row.roomName ?? row.classroomName ?? row.classroom_name ?? row.allocatedRooms,
          invigilator: row.invigilator ?? row.invigilatorName ?? row.invigilators,
          branch: row.branchName ?? row.branch,
          section: row.sectionName ?? row.section,
        })),
      }
    },
    async getElectives() {
      return list(await read('electives')).map(row => ({
        ...row,
        id: asId(row.id ?? row.selectionId),
        approvalId: asId(row.approvalId),
        status: String(row.status ?? row.approvalStatus ?? 'Pending').toLowerCase() === 'approved' ? 'Approved'
          : String(row.status ?? row.approvalStatus ?? '').toLowerCase() === 'rejected' ? 'Rejected' : 'Pending',
      }))
    },
    async getEvents() {
      // College events are intentionally not campus-filtered by the self-service procedure.
      return list(await read('events')).map(row => ({
        ...row,
        id: asId(row.id ?? row.eventId),
        title: row.title || row.eventName || 'Campus event',
        date: row.startAt || row.date,
        endAt: row.endAt || row.endDate,
        location: row.location || row.venue,
        registered: ['REGISTERED', 'APPROVED', 'CONFIRMED', 'PAID'].includes(String(row.registrationStatus || '').toUpperCase()),
      }))
    },
    updateElectiveApproval(id, status, remarks = '') {
      if (!/^\d+$/.test(String(id)) || !['Approved', 'Rejected'].includes(status)) throw new Error('Choose a valid elective selection and decision.')
      return authenticatedRequest(`${API_BASE_URL}/api/v1/electives/selections/${encodeURIComponent(id)}/approval`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalStatus: status.toUpperCase(), remarks: String(remarks).trim() || null }),
      })
    },
    async getMeetingsAndEvents() {
      const [meetings, events] = await Promise.all([
        read('meetings'),
        read('events'),
      ])
      return {
        meetings: list(meetings).map(row => {
          const startTime = row.startTime ?? row.start_time ?? ''
          const endTime = row.endTime ?? row.end_time ?? ''
          return {
            ...row,
            id: asId(row.id ?? row.meetingId ?? row.meeting_id),
            title: row.title || row.meetingTitle || row.meeting_title || 'Meeting',
            date: row.date || row.meetingDate || row.meeting_date || row.scheduledAt || row.startAt || row.start_at || '',
            startTime,
            endTime,
            time: row.time || [startTime, endTime].filter(Boolean).join(' – '),
            venue: row.venue || row.location || row.room || '',
            myAttendance: row.invitationStatus || row.invitation_status || row.myAttendance || 'Awaiting response',
          }
        }),
        events: list(events).map(row => ({
          ...row,
          id: asId(row.id ?? row.eventId),
          date: row.date || row.startAt,
          location: row.location || row.venue,
          registered: ['REGISTERED', 'APPROVED', 'CONFIRMED', 'PAID'].includes(String(row.registrationStatus || '').toUpperCase()),
          registrationsCount: Number(row.registrationsCount) || 0,
          schedule: Array.isArray(row.schedule) ? row.schedule : [],
          participants: Array.isArray(row.participants) ? row.participants : [],
          gallery: Array.isArray(row.gallery) ? row.gallery : [],
        })),
      }
    },
    respondToMeeting(id, status) {
      return writeAssignment(`meetings/${encodeURIComponent(id)}/response`, 'PATCH', { status })
    },
    async getDashboardSnapshot() {
      const [summary, faculty, timetable, examsResult, meetingsResult, assignmentsResult, studentsResult, electivesResult] = await Promise.all([
        read('dashboard'), profileApi.getProfile().catch(error => {
          if (error.status === 403) return null
          throw error
        }),
        getTimetable().catch(error => {
          if (error.status === 403) return { today: [], weekly: [] }
          throw error
        }),
        this.getExams().catch(() => ({ exams: [], schedule: [] })),
        this.getMeetingsAndEvents().catch(() => ({ meetings: [], events: [] })),
        this.getAssignments().catch(() => []),
        this.getStudents().catch(() => ({ students: [] })),
        this.getElectives().catch(() => []),
      ])
      if (!summary) throw new Error('Faculty dashboard data is unavailable.')
      const today = todayDate()
      const examNames = new Map(examsResult.exams.map(row => [asId(row.id), row.name || row.examName || 'Examination']))
      const upcomingSchedules = examsResult.schedule
        .map(row => {
          const date = dateValue(row.examDate || row.scheduledDate || row.date || row.startDate)
          return { ...row, date, id: asId(row.id ?? row.examScheduleId ?? row.exam_schedule_id ?? row.scheduleId ?? row.schedule_id), subjectName: row.subjectName || row.subject_name || row.examName || row.exam_name || examNames.get(asId(row.examId ?? row.exam_id)) || 'Examination', time: row.time || [row.startTime || row.start_time, row.endTime || row.end_time].filter(Boolean).join(' – ') || 'Time to be announced', room: examRoomName(row) }
        })
        .filter(row => row.date >= today && !/draft|cancel|unpublished/i.test(String(row.status || row.publicationStatus || '')))
        .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
      const upcomingExams = await Promise.all(upcomingSchedules.map(async row => {
        if (row.room === 'Room to be announced' && row.id) {
          try {
            const query = new URLSearchParams({ examScheduleId: row.id })
            const response = await authenticatedRequest(`${API_BASE_URL}/api/v1/exam-schedules/hall-allocations?${query}`, { method: 'GET' })
            const allocations = response?.data?.data ?? response?.data
            if (Array.isArray(allocations)) {
              const names = [...new Set(allocations
                .filter(allocation => ![false, 0, '0', 'Inactive', 'INACTIVE'].includes(allocation.status))
                .map(examRoomName)
                .filter(name => name !== 'Room to be announced'))]
              if (names.length) row.room = names.join(', ')
            }
          } catch {
            // The schedule remains visible; its room label stays in the fallback state.
          }
        }
        return { ...row, date: displayDate(row.date) }
      }))
      const upcomingMeetings = meetingsResult.meetings
        .map(row => {
          const date = dateValue(row.date || row.startAt || row.start_at || row.meetingDate || row.meeting_date || row.scheduledAt)
          return { ...row, date, id: asId(row.id ?? row.meetingId ?? row.meeting_id), title: row.title || row.meetingTitle || row.meeting_title || 'Meeting', time: row.time || [row.startTime || row.start_time, row.endTime || row.end_time].filter(Boolean).join(' – ') || 'Time to be announced', venue: row.venue || row.location || row.room || 'Venue to be announced' }
        })
        .filter(row => row.date >= today && !/cancel|declined|rejected/i.test(String(row.status || row.invitationStatus || row.invitation_status || '')))
        .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
        .map(row => ({ ...row, date: displayDate(row.date) }))
      const pendingActions = assignmentsResult
        .filter(row => !/completed|closed|cancelled/i.test(String(row.status || '')))
        .filter(row => row.dueDate || /pending|draft|active|open/i.test(String(row.status || '')))
        .slice(0, 3)
        .map(row => ({ id: asId(row.id ?? row.assignmentId), title: row.title || 'Assignment needs attention', description: row.dueDate ? `Due ${displayDate(row.dueDate)}` : 'Review assignment details', actionLabel: 'Review', actionUrl: '/faculty-portal/assignments' }))
      const electiveActions = electivesResult.filter(row => row.status === 'Pending').slice(0, 3 - pendingActions.length)
        .map(row => ({ id: `elective-${row.id}`, title: 'Elective approval needed', description: row.studentName || row.subjectName || 'A student is waiting for your decision', actionLabel: 'Review', actionUrl: '/faculty-portal/electives' }))
      const shortageAlerts = studentsResult.students
        .map(row => ({ id: asId(row.id), name: row.name || row.fullName || 'Student', rollNumber: row.rollNumber || row.registrationNumber || '', sectionName: row.sectionName || '', attendancePct: Number(row.overallAttendance ?? row.attendancePct ?? row.attendancePercentage) }))
        .filter(row => Number.isFinite(row.attendancePct) && row.attendancePct < 75)
        .sort((a, b) => a.attendancePct - b.attendancePct).slice(0, 4)
      return {
        faculty, academicYear: summary.academicYear, kpis: summary, todayClasses: timetable.today,
        pendingActions: [...pendingActions, ...electiveActions], upcomingExams, upcomingMeetings,
        upcomingClasses: getUpcomingClasses(timetable.weekly), shortageAlerts,
      }
    },
    async getNotifications() { return list(await read('notifications')).map(row => ({ ...row, read: Boolean(Number(row.read)) })) },
    async getDocuments() {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
      return list(await read('documents')).map(row => ({
        ...row, uploadedOn: row.uploadedAt,
        status: row.validUntil && row.validUntil < today ? 'Expired' : Number(row.isVerified) ? 'Verified' : 'Pending verification',
      }))
    },
    markNotificationRead: id => read(`notifications/${encodeURIComponent(id)}/read`, 'PATCH'),
    markAllNotificationsRead: () => read('notifications/read-all', 'PATCH'),
    async getStudyMaterials() { return list(await read('materials')) },
    uploadStudyMaterial({ title, subjectId, visibleSections, file }) {
      const body = new FormData()
      body.append('title', title)
      body.append('subjectId', subjectId)
      body.append('file', file)
      visibleSections.forEach(id => body.append('visibleSections', id))
      if (academicYearId) body.append('academicYearId', academicYearId)
      const campusId = getCampusSelection(collegeId)
      if (campusId) body.append('campusId', campusId)
      return read('materials', 'POST', { body })
    },
    updateStudyMaterial(id, { title, visibleSections }) {
      return read(`materials/${encodeURIComponent(id)}`, 'PUT', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, visibleSections: visibleSections.map(Number),
          academicYearId: Number(academicYearId) || null, campusId: Number(getCampusSelection(collegeId)) || null,
        }),
      })
    },
    async deleteStudyMaterial(id) { await read(`materials/${encodeURIComponent(id)}`, 'DELETE'); return true },
    downloadStudyMaterial: id => blobRequest(urlFor(`materials/${encodeURIComponent(id)}/download`)),
  }
}
