import { useContext, useMemo } from 'react'
import { API_BASE_URL, authenticatedRequest, blobRequest, profileApi } from '../../../api/apiEndpoints.js'
import AcademicContext from '../../../context/AcademicContext.jsx'
import { getCampusSelection } from '../../../utils/campusSelection.js'

const list = value => {
  if (!Array.isArray(value)) throw new Error('The college service returned an invalid faculty list.')
  return value
}
const asId = value => String(value ?? '')
const localDay = () => new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(new Date())
const byId = rows => [...new Map(rows.map(row => [row.id, row])).values()]

export function useLiveFacultyService() {
  const { selectedCollegeId, selectedAcademicYearId } = useContext(AcademicContext) || {}
  return useMemo(() => createLiveFacultyService({
    collegeId: selectedCollegeId, academicYearId: selectedAcademicYearId,
  }), [selectedCollegeId, selectedAcademicYearId])
}

export function createLiveFacultyService({ collegeId, academicYearId } = {}) {
  const urlFor = path => {
    const query = new URLSearchParams()
    if (collegeId) query.set('collegeId', collegeId)
    if (academicYearId) query.set('academicYearId', academicYearId)
    const campusId = getCampusSelection(collegeId)
    if (campusId) query.set('campusId', campusId)
    return `${API_BASE_URL}/api/v1/teaching-faculty/me/${path}?${query}`
  }
  const read = async (path, method = 'GET', options) => {
    const response = await authenticatedRequest(urlFor(path), { method, ...options })
    return response?.data
  }
  const getTimetable = async () => {
    const weekly = list(await read('timetable'))
    return { weekly, today: weekly.filter(row => row.day === localDay()) }
  }
  const getStudents = async () => {
    const students = list(await read('students')).map(row => ({
      ...row, id: asId(row.studentId), name: row.fullName, sectionId: asId(row.sectionId),
      courseId: asId(row.courseId), branchId: asId(row.branchId), branch: row.branchName,
      subjectAttendance: {}, marks: {}, monthlyAttendance: [], electives: [], documents: [],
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
    async getExams() {
      const [exams, schedule] = await Promise.all([read('exams'), read('exam-schedules')])
      return {
        exams: byId(list(exams).map(row => ({ ...row, id: row.examId, name: row.examName }))),
        schedule: list(schedule).map(row => ({ ...row, time: [row.startTime, row.endTime].filter(Boolean).join(' – ') })),
      }
    },
    async getDashboardSnapshot() {
      const [summary, faculty, timetable] = await Promise.all([
        read('dashboard'), profileApi.getProfile(),
        getTimetable().catch(error => {
          if (error.status === 403) return { today: [] }
          throw error
        }),
      ])
      if (!summary) throw new Error('Faculty dashboard data is unavailable.')
      return {
        faculty, academicYear: summary.academicYear, kpis: summary, todayClasses: timetable.today,
        pendingActions: [], upcomingExams: [], upcomingMeetings: [], shortageAlerts: [],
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
