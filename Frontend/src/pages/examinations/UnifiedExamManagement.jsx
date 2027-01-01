import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DashboardLayout from '../../layouts/DashboardLayout'
import PageHeader from '../../components/PageHeader'
import { ProjectSelect } from '../../components/SearchableSelect'
import ViewDialog from '../../components/ViewDialog'
import CompactSummary from '../../components/CompactSummary'
import FilterPanel from '../../components/FilterPanel'
import ExportMenu from '../../components/ExportMenu'
import { FiAlertCircle, FiBookOpen, FiCalendar, FiChevronLeft, FiChevronRight, FiClipboard, FiEdit2, FiEye, FiMapPin, FiPlus, FiSearch, FiTrash2, FiUsers } from 'react-icons/fi'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { sectionAssignmentApi } from '../../api/apiEndpoints'
import academicService from '../../services/academicService'
import { call, list, record, requireId, rows, unwrap, dateOnly } from '../../services/scopedModulesService'
import { predefinedExamTypes, ensureExamTypeId } from '../../services/examinationWorkspaceService'
import { showSuccess } from '../../utils/toast'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { DEMO_DATA_NOTE, DEMO_EXAMS, DEMO_FACULTY, DEMO_HALLS, DEMO_SCHEDULES, DEMO_STUDENTS, DEMO_SUBJECTS } from '../staff-portal/examinationDemoData.js'
import './UnifiedExamManagement.css'

const mergeSemesterRecords = (...collections) => {
  const semesters = new Map()
  for (const collection of collections) {
    for (const value of Array.isArray(collection) ? collection : []) {
      const row = normalizeSemester(value)
      if (!row) continue
      const previous = semesters.get(String(row.id)) || {}
      semesters.set(String(row.id), {
        ...previous,
        ...row,
        id: String(row.id),
        semesterId: String(row.id),
        courseId: row.courseId || previous.courseId || '',
        branchId: row.branchId || previous.branchId || '',
        academicYearId: row.academicYearId || previous.academicYearId || '',
        name: row.name || previous.name,
      })
    }
  }
  return [...semesters.values()]
}

const emptySubject = () => ({ key: crypto.randomUUID(), subjectId: '', faculty: '', instructions: '', maximumMarks: 100, passingMarks: 40, examDate: '', startTime: '', endTime: '', duration: '' })
const emptyRoomForm = () => ({ scheduleId: '', buildingId: '', classroomId: '', students: '', invigilatorFacultyId: '', seatStartNumber: '', seatEndNumber: '' })
function courseDurationYears(course) {
  const years = Number(course?.durationYears ?? course?.durationValue ?? course?.duration ?? course?.courseDuration)
  return Number.isSafeInteger(years) && years > 0 ? years : 0
}

function normalizeCourse(value) {
  const row = record(value)
  const id = row.courseId ?? row.id ?? row.CourseId ?? row.course_id
  if (id == null || String(id).trim() === '') return null
  return { ...row, id: String(id), courseId: String(id), name: row.name ?? row.courseName ?? row.course_name ?? `Course ${id}` }
}

function normalizeBranch(value) {
  const row = record(value)
  const id = row.branchId ?? row.id ?? row.BranchId ?? row.branch_id
  if (id == null || String(id).trim() === '') return null
  const courseId = row.courseId ?? row.CourseId ?? row.course_id ?? row.course?.courseId ?? row.course?.id
  return { ...row, id: String(id), branchId: String(id), courseId: courseId == null ? '' : String(courseId), name: row.name ?? row.branchName ?? row.branch_name ?? `Department ${id}` }
}

function normalizeSemester(value) {
  const row = record(value)
  const id = row.semesterId ?? row.id ?? row.SemesterId ?? row.semester_id
  if (id == null || String(id).trim() === '') return null
  const courseId = row.courseId ?? row.CourseId ?? row.course_id ?? row.course?.courseId ?? row.course?.id
  const branchId = row.branchId ?? row.BranchId ?? row.branch_id ?? row.branch?.branchId ?? row.branch?.id
  const academicYearId = row.academicYearId ?? row.AcademicYearId ?? row.academic_year_id
  const semesterNumber = row.semesterNumber ?? row.SemesterNumber ?? row.semester_number ?? row.number
  const yearNumber = row.yearNumber ?? row.YearNumber ?? row.year_number
  return {
    ...row,
    id: String(id),
    semesterId: String(id),
    courseId: courseId == null ? '' : String(courseId),
    branchId: branchId == null ? '' : String(branchId),
    academicYearId: academicYearId == null ? '' : String(academicYearId),
    semesterNumber,
    yearNumber,
    name: row.name ?? row.semesterName ?? row.semester_name ?? (semesterNumber != null ? `Semester ${semesterNumber}` : `Semester ${id}`),
  }
}
function studyYear(semester) {
  const year = Number(semester.yearNumber)
  if (Number.isInteger(year) && year > 0) return String(year)
  const number = Number(semester.semesterNumber)
  return Number.isInteger(number) && number > 0 ? String(Math.ceil(number / 2)) : ''
}
function studyYearLabel(year) {
  const number = Number(year)
  const suffix = number % 100 >= 11 && number % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[number % 10] || 'th')
  return `${year}${suffix} Year`
}
const allocationRoomName = row => row.classroomName || row.roomName || row.roomNumber || 'Room'
const timeOnly = value => {
  const text = String(value ?? '').trim()
  const matches = [...text.matchAll(/(?:^|T|\s)(\d{1,2}:\d{2})(?::\d{2}(?:\.\d+)?)?(?=$|Z|[+-]\d{2}:?\d{2}|\s)/g)]
  if (matches.length) return matches[matches.length - 1][1].padStart(5, '0')
  const clock = text.match(/^(\d{1,2}:\d{2})(?::\d{2})?$/)
  return clock ? clock[1].padStart(5, '0') : ''
}
const durationMinutes = (startTime, endTime) => {
  const startTimeValue = timeOnly(startTime)
  const endTimeValue = timeOnly(endTime)
  if (!startTimeValue || !endTimeValue) return ''
  const start = startTimeValue.split(':').map(Number)
  const end = endTimeValue.split(':').map(Number)
  if (start.length !== 2 || end.length !== 2 || start.some(Number.isNaN) || end.some(Number.isNaN)) return ''
  const startValue = start[0] * 60 + start[1]
  const endValue = end[0] * 60 + end[1]
  return endValue > startValue ? endValue - startValue : ''
}
const isActive = row => !['false', '0', 'inactive'].includes(String(row.statusValue ?? row.status).toLowerCase())
const sessionId = row => String(row.examScheduleId ?? row.scheduleId ?? '')
function sessionCoverage(schedule, allocations) {
  const assigned = allocations.filter(row => isActive(row) && sessionId(row) === sessionId(schedule))
    .reduce((total, row) => total + (Number(row.allocatedStudents ?? row.studentCount) || 0), 0)
  const count = schedule.enrolledStudentCount
  const enrolled = count == null || count === '' ? null : Number(count)
  return { assigned, enrolled: Number.isSafeInteger(enrolled) && enrolled >= 0 ? enrolled : null }
}
const day = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const addDays = (value, count) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}
const mondayOf = value => addDays(value, -((new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7))
const formatWorkspaceDate = value => value ? new Intl.DateTimeFormat('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${value}T00:00:00Z`)) : '—'
const timeInMinutes = value => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}
const activeAllocation = allocation => ![false, 0, '0', 'inactive', 'cancelled', 'canceled'].includes(
  typeof allocation?.status === 'string' ? allocation.status.toLowerCase() : allocation?.status,
)
const timetableLabel = exam => `Subject timetable for ${exam.examName || exam.examCode || exam.examId || exam.id || 'examination'}`
const roomAllocationStatus = (examSchedules, allocations, unavailable = false) => {
  if (unavailable) return 'Unavailable'
  if (!examSchedules.length) return 'Not Allocated'
  const scheduleIds = new Set(examSchedules.map(row => String(row.scheduleId ?? row.examScheduleId ?? row.id)))
  const allocated = new Set(allocations.filter(activeAllocation).map(row => String(row.examScheduleId ?? row.scheduleId)))
  const count = [...scheduleIds].filter(id => allocated.has(id)).length
  return count === scheduleIds.size ? 'Room Allocated' : count ? 'Partially Allocated' : 'Not Allocated'
}
const timesOverlap = (start, end, otherStart, otherEnd) =>
  start !== null && end !== null && otherStart !== null && otherEnd !== null && start < otherEnd && otherStart < end
const examStatusLabel = exam => {
  const value = exam?.statusValue ?? exam?.status
  if (value === true || value === 1 || value === '1') return 'Active'
  if (value === false || value === 0 || value === '0' || value == null || value === '' || String(value).toLowerCase() === 'inactive') return 'Draft'
  const normalized = String(value).toLowerCase()
  return ({ active: 'Active', scheduled: 'Scheduled', ongoing: 'Ongoing', completed: 'Completed', cancelled: 'Cancelled', canceled: 'Cancelled', draft: 'Draft', published: 'Published', 'registration open': 'Registration Open', 'registration closed': 'Registration Closed' })[normalized] || String(value)
}
const isActiveExam = exam => examStatusLabel(exam).toLowerCase() !== 'draft'
const scheduleInstructionParts = value => {
  const lines = String(value || '').split(/\r?\n/)
  const facultyLine = lines.find(line => /^Faculty:\s*/i.test(line))
  const instructions = lines.filter(line => !/^Faculty:\s*/i.test(line)).join('\n').replace(/^Instructions:\s*/i, '').trim()
  return { faculty: facultyLine ? facultyLine.replace(/^Faculty:\s*/i, '').trim() : '', instructions }
}

function normalizeAcademicYear(value) {
  const row = record(value)
  const id = row.id ?? row.academicYearId ?? row.academicYearID ?? row.AcademicYearId ?? row.AcademicYearID ?? row.yearId ?? row.yearID
  const name = row.name ?? row.academicYearName ?? row.academicYearTitle ?? row.AcademicYearName ?? row.AcademicYearTitle ?? row.yearName ?? row.title
  if (id == null || !String(id).trim()) return null
  return { ...row, id: String(id), academicYearId: String(id), name: String(name || `Academic Year ${id}`) }
}

function mergeAcademicYears(...collections) {
  const byId = new Map()
  for (const collection of collections) {
    for (const value of collection || []) {
      const row = normalizeAcademicYear(value)
      if (!row) continue
      const previous = byId.get(row.id)
      byId.set(row.id, previous ? { ...previous, ...row, name: row.name || previous.name } : row)
    }
  }
  return [...byId.values()]
}

function currentExamYear(academic) {
  const year = academic.currentAcademicYear
  if (!academic.selectedCollegeId || !year) return null
  const owner = year.collegeId ?? year.CollegeId ?? year.college_id
  if (owner != null && String(owner) !== String(academic.selectedCollegeId)) return null
  if (!(year.isCurrent === true || year.isActive === true || Number(year.status) === 1 || String(year.status).toLowerCase() === 'active')) return null
  return normalizeAcademicYear(year)
}

export default function UnifiedExamManagement({
  embedded = false,
  initialTab = '',
  hideWorkspaceTabs = false,
  hidePageHeader = false,
  pageTitle = 'Examination Operations',
  pageSubtitle = 'Manage examinations, schedules, halls and examination-day workflows.',
} = {}) {
  const academic = useAcademic()
  const { canAction } = useScreenAccess()
  const preview = isPortalPreview()
  const [demoMode, setDemoMode] = useState(preview)
  const canCreate = preview || demoMode || canAction('/examination-setup/examination-list', 'create')
  const canEdit = preview || demoMode || canAction('/examination-setup/examination-list', 'edit')
  const canDelete = preview || demoMode || canAction('/examination-setup/examination-list', 'delete')
  const [lookups, setLookups] = useState({ examTypes: [], courses: [], branches: [], semesters: [], sections: [], subjects: [], classrooms: [], academicYears: [] })
  const [courseDurationLookup, setCourseDurationLookup] = useState(null)
  const [exams, setExams] = useState([])
  const [schedules, setSchedules] = useState([])
  const [allocations, setAllocations] = useState([])
  // The workspace allocation list is the canonical source for cross-session
  // room conflict and seating checks. Keep the merged name used by those
  // checks available after the incoming-branch merge removed its fetch state.
  const roomExamAllocations = allocations
  const [roomAllocationList, setRoomAllocationList] = useState(null)
  const [allocationRevision, setAllocationRevision] = useState(0)
  const [faculty, setFaculty] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [showExamForm, setShowExamForm] = useState(false)
  const [editingExam, setEditingExam] = useState(null)
  const [removedScheduleIds, setRemovedScheduleIds] = useState([])
  const [viewingExam, setViewingExam] = useState(null)
  const [examToDelete, setExamToDelete] = useState(null)
  const [deletingExam, setDeletingExam] = useState(false)
  const [deletionError, setDeletionError] = useState('')
  const deletionLock = useRef(false)
  const keepExam = useRef(null)
  const directoryHeading = useRef(null)
  const [confirmCreate, setConfirmCreate] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [relatedLoadErrors, setRelatedLoadErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [workspaceTab, setWorkspaceTab] = useState(() => initialTab || 'examinations')
  const [statusFilter, setStatusFilter] = useState('all')
  const [examTypeFilter, setExamTypeFilter] = useState('all')
  const [academicYearFilter, setAcademicYearFilter] = useState('all')
  const [courseFilter, setCourseFilter] = useState('all')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [semesterFilter, setSemesterFilter] = useState('all')
  const [filterDraft, setFilterDraft] = useState({ examType: 'all', academicYear: 'all', status: 'all', course: 'all', department: 'all', semester: 'all' })
  const [requestedExamPage, setExamPage] = useState(1)
  const [draft, setDraft] = useState(() => initialDraft(academic, preview))
  const [subjects, setSubjects] = useState([])
  const [editingSubject, setEditingSubject] = useState(null)
  const [subjectLookup, setSubjectLookup] = useState(null)
  const [sectionLookup, setSectionLookup] = useState(null)
  const [roomExam, setRoomExam] = useState(null)
  const allocationLock = useRef(false)
  const roomSelect = useRef(null)
  const keepAllocation = useRef(null)
  const [roomForm, setRoomForm] = useState(emptyRoomForm)
  const [editingAllocation, setEditingAllocation] = useState(null)
  const [removingAllocation, setRemovingAllocation] = useState(null)
  const [roomError, setRoomError] = useState('')
  const [roomNotice, setRoomNotice] = useState('')
  const [roomSaving, setRoomSaving] = useState(false)
  const [scheduleDate, setScheduleDate] = useState(day)
  const [schedulePeriod, setSchedulePeriod] = useState('week')
  const [schedulePresentation, setSchedulePresentation] = useState('calendar')
  const [scheduleQuery, setScheduleQuery] = useState('')
  const [scheduleExamFilter, setScheduleExamFilter] = useState('all')
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState('all')
  const [scheduleHallFilter, setScheduleHallFilter] = useState('all')
  const [seatingScheduleId, setSeatingScheduleId] = useState('')
  const [studentRoster, setStudentRoster] = useState({ key: '', state: 'idle', rows: [], error: '' })
  const [studentRosterRevision, setStudentRosterRevision] = useState(0)

  const reload = useCallback(async () => {
    if (!preview && !academic.selectedCollegeId) {
      setExams([])
      setSchedules([])
      setFaculty([])
      setAllocations([])
      setLookups({ examTypes: [], courses: [], branches: [], semesters: [], sections: [], subjects: [], classrooms: [], academicYears: [] })
      setDemoMode(false)
      setLoadError('Select a college to load examination records.')
      setRelatedLoadErrors([])
      setLoading(false)
      return
    }
    if (preview) {
      setExams(DEMO_EXAMS)
      setSchedules(DEMO_SCHEDULES)
      setFaculty(DEMO_FACULTY)
      setLookups({
        examTypes: [],
        courses: [{ id: 'btech-cse', name: 'B.Tech Computer Science', durationYears: 4 }, { id: 'btech-ece', name: 'B.Tech Electronics & Communication', durationYears: 4 }],
        branches: [{ id: 'branch-cse', courseId: 'btech-cse', name: 'Computer Science & Engineering' }, { id: 'branch-ece', courseId: 'btech-ece', name: 'Electronics & Communication' }],
        semesters: [{ id: '5', courseId: 'btech-cse', branchId: 'branch-cse', semesterNumber: 5, name: 'Semester V' }, { id: '5-ece', courseId: 'btech-ece', branchId: 'branch-ece', semesterNumber: 5, name: 'Semester V' }],
        sections: [{ id: 'cse-a', sectionId: 'cse-a', name: 'CSE-A' }, { id: 'ece-a', sectionId: 'ece-a', name: 'ECE-A' }],
        subjects: DEMO_SUBJECTS,
        classrooms: DEMO_HALLS.map((hall, index) => ({ classroomId: `demo-room-${index + 1}`, id: `demo-room-${index + 1}`, roomNumber: hall.roomName, buildingBlock: hall.roomName.split(' · ')[0], capacity: hall.capacity })),
        academicYears: [{ id: '2026', name: '2026–27' }],
      })
      setAllocations(DEMO_SCHEDULES.map((schedule, index) => ({ examHallAllocationId: `demo-allocation-${index + 1}`, examScheduleId: schedule.scheduleId, scheduleId: schedule.scheduleId, examId: schedule.examId, classroomId: `demo-room-${index + 1}`, roomName: schedule.roomName, allocatedStudents: schedule.enrolledStudentCount, status: 'Active' })))
      setDemoMode(true)
      setLoadError('')
      setRelatedLoadErrors([])
      setLoading(false)
      return
    }
    setLoading(true)
    setRelatedLoadErrors([])
    const relatedFailures = []
    const related = async (label, load, fallback) => {
      try { return await load() } catch (error) {
        console.error('[Exam Management] Related request failed', { resource: label, requestPath: error.requestPath, status: error.status, message: error.message })
        relatedFailures.push(label)
        return fallback
      }
    }
    let requestStage = 'examination lookups, examinations, and examination types'
    let collegeId = academic.selectedCollegeId
    let academicYearId = academic.selectedAcademicYearId || undefined
    try {
      collegeId = requireId(academic.selectedCollegeId, 'college')
      academicYearId = academic.selectedAcademicYearId ? requireId(academic.selectedAcademicYearId, 'academic year') : undefined
      const [lookupResponse, examRows, typeRows] = await Promise.all([
        related('Academic lookups', () => call('exams/lookups', { query: { collegeId, academicYearId: currentExamYear(academic)?.id || academicYearId, includeSubjects: false } }), { data: {} }),
        list('exams', { collegeId, academicYearId }),
        related('Examination types', () => list('exam-types', { collegeId }), []),
      ])
      const lookupData = record(unwrap(lookupResponse) || {})
      const examTypes = typeRows.map(record)
      const availableSemesterRecords = mergeSemesterRecords(lookupData.semesters, academic.semesters)
      const expectedSemesterCount = Math.max(0, ...(lookupData.courses || []).map(course => courseDurationYears(course) * 2))
      const semesterRows = availableSemesterRecords.length && (!expectedSemesterCount || availableSemesterRecords.length >= expectedSemesterCount)
        ? []
        : await related('Semester records', async () => {
          const records = await academicService.getSemesters(null, false)
          if (!Array.isArray(records) || records.loadError) throw new Error('Semester records could not be loaded.')
          return records
        }, [])
      const semesterRecords = mergeSemesterRecords(availableSemesterRecords, semesterRows)
      setLookups({
        ...lookupData,
        examTypes,
        courses: (lookupData.courses || []).map(normalizeCourse).filter(Boolean),
        branches: (lookupData.branches || []).map(normalizeBranch).filter(Boolean),
        semesters: semesterRecords,
        sections: (lookupData.sections || []).map(value => {
          const row = record(value)
          const id = row.sectionId ?? row.id ?? row.SectionId ?? row.section_id
          const name = row.name ?? row.sectionName ?? row.section_name ?? row.code ?? row.sectionCode
          return id == null ? null : { ...row, id: String(id), sectionId: String(id), name: String(name || `Section ${id}`) }
        }).filter(Boolean),
        subjects: (lookupData.subjects || []).map(record),
        classrooms: (lookupData.classrooms || []).map(record),
        academicYears: mergeAcademicYears(lookupData.academicYears, academic.academicYears, [academic.selectedAcademicYear, academic.currentAcademicYear]),
      })
      const normalizedExams = examRows.map(record)
      setExams(normalizedExams)
      // Load each examination's saved timetable from the same existing child
      // endpoint used when schedules are created. The global schedule view
      // does not consistently include the parent exam ID, so filtering it by
      // examId could hide valid subjects and disable the Allocate Rooms action.
      const subjectLookup = (lookupData.subjects || []).map(record)
      requestStage = 'saved subject timetables'
      const scheduleGroups = await Promise.all(normalizedExams.map(async exam => {
        const examId = exam.examId ?? exam.id
        if (!examId) return []
        const examSchedules = await related(timetableLabel(exam), () => list(`exams/${requireId(examId, 'examination')}/schedules`, { collegeId }), [])
        return examSchedules.map(schedule => {
          const scheduleId = schedule.scheduleId ?? schedule.examScheduleId ?? schedule.id
          const subjectId = schedule.subjectId ?? schedule.subject?.subjectId ?? schedule.subject?.id
          const subject = subjectLookup.find(item => String(item.subjectId ?? item.id) === String(subjectId))
          return {
            ...schedule,
            scheduleId,
            examScheduleId: schedule.examScheduleId ?? scheduleId,
            examId: schedule.examId ?? schedule.examinationId ?? examId,
            subjectName: schedule.subjectName || schedule.subject?.subjectName || schedule.subject?.name || subject?.subjectName || subject?.name || 'Subject',
            subjectCode: schedule.subjectCode || schedule.subject?.subjectCode || schedule.subject?.code || subject?.subjectCode || subject?.code || '',
            examDate: schedule.examDate ?? schedule.scheduledDate ?? schedule.date,
            startTime: schedule.startTime ?? schedule.examStartTime ?? '',
            endTime: schedule.endTime ?? schedule.examEndTime ?? '',
          }
        })
      }))
      setSchedules(scheduleGroups.flat())
      requestStage = 'room allocation records'
      const hallRows = await related('Room allocations', () => list('exam-schedules/hall-allocations', { collegeId }), [])
      setAllocations(hallRows.map(record))
      const facultyRows = await related('Faculty directory', async () => {
        const facultyRows = []
        let facultyPage = 1
        let facultyPageCount = 1
        do {
          requestStage = `faculty directory (page ${facultyPage})`
          const facultyResponse = await call('faculty', { query: { collegeId, status: 1, pageNumber: facultyPage, pageSize: 100 } })
          facultyRows.push(...rows(facultyResponse))
          facultyPageCount = Number(facultyResponse?.pagination?.totalPages || 1)
          facultyPage += 1
        } while (facultyPage <= facultyPageCount)
        return facultyRows
        }, [])
      setFaculty(facultyRows.map(record))
      setRelatedLoadErrors(relatedFailures)
      setLoadError('')
      setDemoMode(false)
      if (!draft.academicYearId && academicYearId) setDraft(value => ({ ...value, academicYearId: String(academicYearId) }))
    } catch (requestError) {
      const message = requestError?.backendMessage || requestError?.message || String(requestError || 'Unknown request error')
      console.error('[Exam Management] Data request failed', { stage: requestStage, requestPath: requestError?.requestPath || null, collegeId, academicYearId, status: requestError?.status ?? requestError?.response?.status, backendMessage: requestError?.backendMessage || null, correlationId: requestError?.correlationId || null, validationErrors: requestError?.validationErrors || null, response: requestError?.response?.data ?? requestError?.data ?? null, error: requestError })
      setExams([])
      setSchedules([])
      setFaculty([])
      setAllocations([])
      setLookups({ examTypes: [], courses: [], branches: [], semesters: [], sections: [], subjects: [], classrooms: [], academicYears: [] })
      setDemoMode(false)
      setLoadError(`Examination records could not be loaded: ${message}`)
      setRelatedLoadErrors([])
    }
    finally { setLoading(false) }
  }, [preview, academic.selectedCollegeId, academic.selectedAcademicYearId, academic.academicYears, academic.semesters, academic.selectedAcademicYear, academic.currentAcademicYear])

  useEffect(() => { reload() }, [reload])
  useEffect(() => {
    if (editingExam) return
    const yearId = currentExamYear(academic)?.id || academic.selectedAcademicYearId || (demoMode ? '2026' : '')
    setDraft(value => value.academicYearId === yearId ? value : { ...value, academicYearId: yearId, semesterId: '', sectionId: '' })
  }, [academic.selectedCollegeId, academic.currentAcademicYear, academic.selectedAcademicYearId, editingExam, demoMode])

  const loadExamAllocations = useCallback(async examId => {
    return (await list(`exam-schedules/examinations/${examId}/hall-allocations`)).map(allocation => ({
      ...allocation,
      examScheduleId: allocation.examScheduleId ?? allocation.scheduleId,
      classroomId: allocation.classroomId ?? allocation.roomId,
      examDate: allocation.examDate ?? allocation.schedule?.examDate,
      startTime: allocation.startTime ?? allocation.schedule?.startTime,
      endTime: allocation.endTime ?? allocation.schedule?.endTime,
      buildingName: allocation.buildingName || allocation.building?.buildingName || allocation.building?.name,
      roomNumber: allocation.roomNumber || allocation.classroomNumber || allocation.classroom?.roomNumber || allocation.roomCode,
      classroomName: allocation.classroomName || allocation.roomName || allocation.classroom?.roomName || allocation.classroom?.name,
      classroomCapacity: allocation.classroomCapacity ?? allocation.roomCapacity ?? allocation.capacity ?? allocation.classroom?.capacity,
      allocatedStudents: allocation.allocatedStudents ?? allocation.studentCount,
      invigilatorFacultyId: allocation.invigilatorFacultyId ?? allocation.invigilatorId ?? allocation.facultyId ?? allocation.invigilatorFaculty?.facultyId ?? allocation.invigilatorFaculty?.id ?? (typeof allocation.invigilator === 'object' ? (allocation.invigilator.facultyId ?? allocation.invigilator.id) : allocation.invigilator) ?? null,
      invigilatorName: allocation.invigilatorName || allocation.facultyName || allocation.invigilator?.fullName || allocation.invigilator?.name || (typeof allocation.invigilator === 'string' ? allocation.invigilator : ''),
    }))
  }, [])

  const roomExamId = roomExam?.examId
  useEffect(() => {
    if (!roomExamId) return undefined
    if (demoMode) {
      setRoomAllocationList({ examId: roomExamId, revision: allocationRevision, rows: allocations.filter(row => String(row.examId) === String(roomExamId)) })
      return undefined
    }
    let current = true
    loadExamAllocations(roomExamId).then(rows => {
      if (current) setRoomAllocationList({ examId: roomExamId, revision: allocationRevision, rows })
    }).catch(requestError => {
      if (current) setRoomAllocationList({ examId: roomExamId, revision: allocationRevision, error: requestError.message || 'Unable to load saved room allocations.' })
    })
    return () => { current = false }
  }, [roomExamId, allocationRevision, loadExamAllocations, demoMode, allocations])

  useEffect(() => {
    if (editingAllocation) roomSelect.current?.focus()
  }, [editingAllocation])

  const today = day()
  const filteredExams = useMemo(() => exams.filter(exam => {
    const matchesQuery = `${exam.examName || ''} ${exam.examCode || ''} ${exam.academicYear || exam.academicYearName || ''} ${exam.courseName || ''} ${exam.branchName || ''} ${exam.semesterName || ''} ${exam.examTypeName || ''}`.toLowerCase().includes(query.toLowerCase())
    const status = examStatusLabel(exam).toLowerCase()
    const start = dateOnly(exam.startDate), end = dateOnly(exam.endDate)
    const matchesStatus = statusFilter === 'all' ||
      statusFilter === status ||
      (statusFilter === 'upcoming' && isActiveExam(exam) && start && start > today) ||
      (statusFilter === 'ongoing' && isActiveExam(exam) && start && end && start <= today && end >= today) ||
      (statusFilter === 'completed' && (status === 'completed' || (isActiveExam(exam) && end && end < today)))
    const matchesType = examTypeFilter === 'all' || String(exam.examTypeId) === examTypeFilter
    const matchesYear = academicYearFilter === 'all' || String(exam.academicYearId) === academicYearFilter
    const matchesCourse = courseFilter === 'all' || String(exam.courseId) === courseFilter
    const matchesDepartment = departmentFilter === 'all' || String(exam.branchId) === departmentFilter
    const matchesSemester = semesterFilter === 'all' || String(exam.semesterId) === semesterFilter
    return matchesQuery && matchesStatus && matchesType && matchesYear && matchesCourse && matchesDepartment && matchesSemester
  }), [exams, query, statusFilter, examTypeFilter, academicYearFilter, courseFilter, departmentFilter, semesterFilter, today])
  const examPageSize = 8
  const examPageCount = Math.max(1, Math.ceil(filteredExams.length / examPageSize))
  const examPage = Math.min(requestedExamPage, examPageCount)
  const visibleExams = filteredExams.slice((examPage - 1) * examPageSize, examPage * examPageSize)
  const counts = exams.reduce((result, exam) => {
    const status = examStatusLabel(exam).toLowerCase()
    const start = dateOnly(exam.startDate)
    const end = dateOnly(exam.endDate)
    if (status === 'draft') result.draft += 1
    else if (status === 'cancelled' || status === 'canceled') return result
    else if (status === 'completed' || (isActiveExam(exam) && end && end < today)) result.completed += 1
    else if (isActiveExam(exam) && start && start > today) result.upcoming += 1
    else if (isActiveExam(exam) && start && end && start <= today && end >= today) result.ongoing += 1
    return result
  }, { upcoming: 0, ongoing: 0, completed: 0, draft: 0 })
  const appliedFilterCount = [statusFilter, examTypeFilter, academicYearFilter, courseFilter, departmentFilter, semesterFilter].filter(value => value !== 'all').length
  const summaryValue = value => loadError ? '—' : loading ? '…' : value
  const examExportColumns = [
    { label: 'Exam Name', value: row => row.examName },
    { label: 'Exam Code', value: row => row.examCode },
    { label: 'Department', value: row => row.branchName || '' },
    { label: 'Semester', value: row => row.semesterName || '' },
    { label: 'Subjects', value: row => schedules.filter(schedule => String(schedule.examId) === String(row.examId)).length },
    { label: 'Start Date', value: row => dateOnly(row.startDate) },
    { label: 'End Date', value: row => dateOnly(row.endDate) },
    { label: 'Status', value: row => examStatusLabel(row) },
  ]
  const openExamSummary = (status) => {
    setWorkspaceTab('examinations')
    setQuery('')
    setStatusFilter(status || 'all')
    setExamTypeFilter('all')
    setAcademicYearFilter('all')
    setCourseFilter('all')
    setDepartmentFilter('all')
    setSemesterFilter('all')
    setExamPage(1)
  }
  const examinationSummary = [
    { label: 'Total Examinations', value: summaryValue(exams.length), active: statusFilter === 'all', onClick: () => openExamSummary('all') },
    { label: 'Upcoming Examinations', value: summaryValue(counts.upcoming), tone: 'upcoming', active: statusFilter === 'upcoming', onClick: () => openExamSummary('upcoming') },
    { label: 'Ongoing Examinations', value: summaryValue(counts.ongoing), tone: 'active', active: statusFilter === 'ongoing', onClick: () => openExamSummary('ongoing') },
    { label: 'Completed Examinations', value: summaryValue(counts.completed), active: statusFilter === 'completed', onClick: () => openExamSummary('completed') },
    { label: 'Draft Examinations', value: summaryValue(counts.draft), active: statusFilter === 'draft', onClick: () => openExamSummary('draft') },
  ]
  const examSubjects = schedules.filter(row => String(row.examId ?? row.examinationId) === String(roomExam?.examId ?? roomExam?.id))
  useEffect(() => {
    if (!roomExam || roomForm.scheduleId || !examSubjects.length) return
    const firstScheduleId = examSubjects[0].scheduleId ?? examSubjects[0].examScheduleId
    setRoomForm(value => ({ ...value, scheduleId: String(firstScheduleId) }))
  }, [roomExam, roomForm.scheduleId, examSubjects])
  const selectedRoomSchedule = examSubjects.find(row => String(row.scheduleId ?? row.examScheduleId) === String(roomForm.scheduleId))
  const currentRoomList = roomAllocationList?.examId === roomExamId && roomAllocationList?.revision === allocationRevision ? roomAllocationList : null
  const roomAllocations = currentRoomList?.rows ?? []
  const roomListReady = Boolean(currentRoomList && !currentRoomList.error)
  const roomBuildings = [...new Set(lookups.classrooms.map(room => String(room.buildingBlock || room.building || '').trim()).filter(Boolean))]
  const scheduleRecords = useMemo(() => schedules.map(schedule => {
    const examId = schedule.examId ?? schedule.examinationId
    const exam = exams.find(row => String(row.examId) === String(examId))
    const savedAllocation = allocations.find(row => String(row.examScheduleId ?? row.scheduleId) === String(schedule.scheduleId ?? schedule.examScheduleId ?? schedule.id) && activeAllocation(row))
    const classroomId = schedule.classroomId ?? schedule.roomId ?? savedAllocation?.classroomId ?? savedAllocation?.roomId
    const classroom = lookups.classrooms.find(row => String(row.classroomId ?? row.id) === String(classroomId))
    const assignedFaculty = scheduleInstructionParts(schedule.instructions).faculty
    const allocatedFaculty = faculty.find(row => String(row.facultyId ?? row.id) === String(savedAllocation?.invigilatorFacultyId ?? savedAllocation?.facultyId ?? ''))
    return {
      ...schedule,
      scheduleId: schedule.scheduleId ?? schedule.examScheduleId ?? schedule.id,
      examId,
      examName: schedule.examName || exam?.examName || 'Examination',
      examCode: schedule.examCode || exam?.examCode || '',
      examStatus: exam ? examStatusLabel(exam) : '',
      examDate: dateOnly(schedule.examDate ?? schedule.scheduledDate ?? schedule.date),
      classroomId,
      roomName: schedule.roomName || schedule.classroomName || savedAllocation?.classroomName || savedAllocation?.roomName || classroom?.roomName || classroom?.classroomName || classroom?.name || '',
      facultyName: schedule.facultyName || assignedFaculty || savedAllocation?.invigilatorName || savedAllocation?.facultyName || allocatedFaculty?.fullName || allocatedFaculty?.facultyName || allocatedFaculty?.name || '',
    }
  }), [schedules, exams, allocations, lookups.classrooms, faculty])
  const scheduleWeekStart = mondayOf(scheduleDate)
  const weekDates = Array.from({ length: 7 }, (_, index) => addDays(scheduleWeekStart, index))
  const scheduleDates = schedulePeriod === 'day' ? [scheduleDate] : weekDates
  const scheduleRangeStart = schedulePeriod === 'day' ? scheduleDate : scheduleWeekStart
  const scheduleRangeEnd = schedulePeriod === 'day' ? scheduleDate : weekDates[6]
  const scheduleStatusOptions = [...new Set(scheduleRecords.map(row => row.status).filter(Boolean))]
    .sort((left, right) => String(left).localeCompare(String(right)))
  const scheduleHallOptions = [...new Map(scheduleRecords.filter(row => row.roomName)
    .map(row => [String(row.classroomId ?? row.roomName), row.roomName])).entries()]
  const filteredScheduleRecords = useMemo(() => {
    const normalizedQuery = scheduleQuery.trim().toLowerCase()
    return scheduleRecords.filter(row => {
      if (!row.examDate || row.examDate < scheduleRangeStart || row.examDate > scheduleRangeEnd) return false
      if (scheduleExamFilter !== 'all' && String(row.examId) !== scheduleExamFilter) return false
      if (scheduleStatusFilter !== 'all' && String(row.status) !== scheduleStatusFilter) return false
      if (scheduleHallFilter !== 'all' && String(row.classroomId ?? row.roomName) !== scheduleHallFilter) return false
      const searchable = [row.examName, row.examCode, row.subjectName, row.subjectCode, row.sectionName, row.facultyName, row.roomName]
        .filter(Boolean).join(' ').toLowerCase()
      return !normalizedQuery || searchable.includes(normalizedQuery)
    }).sort((left, right) => `${left.examDate} ${left.startTime || ''}`.localeCompare(`${right.examDate} ${right.startTime || ''}`))
  }, [scheduleRecords, scheduleQuery, scheduleExamFilter, scheduleStatusFilter, scheduleHallFilter, scheduleRangeStart, scheduleRangeEnd])
  const allocationRecords = useMemo(() => allocations.map(allocation => {
    const scheduleId = allocation.examScheduleId ?? allocation.scheduleId
    const schedule = scheduleRecords.find(row => String(row.scheduleId) === String(scheduleId))
    const exam = exams.find(row => String(row.examId) === String(schedule?.examId ?? allocation.examId))
    const classroomId = allocation.classroomId ?? allocation.roomId
    const classroom = lookups.classrooms.find(row => String(row.classroomId ?? row.id) === String(classroomId))
    return {
      ...allocation,
      examScheduleId: scheduleId,
      schedule,
      exam,
      classroomCapacity: allocation.classroomCapacity ?? allocation.roomCapacity ?? allocation.capacity ?? allocation.classroom?.capacity ?? classroom?.capacity ?? classroom?.roomCapacity,
      classroomName: allocation.classroomName || allocation.classroom?.roomName || allocation.classroom?.name || classroom?.roomName || classroom?.classroomName || classroom?.name || '',
      roomName: allocation.classroomName || allocation.roomName || allocation.classroom?.roomName || allocation.classroom?.name || classroom?.roomName || classroom?.classroomName || classroom?.name || '',
      buildingName: allocation.buildingName || allocation.building?.buildingName || allocation.building?.name || classroom?.buildingName || classroom?.buildingBlock || '',
      invigilatorName: allocation.invigilatorName || allocation.facultyName || allocation.invigilator?.fullName || allocation.invigilator?.name || '',
      classroomId,
      examDate: dateOnly(allocation.examDate ?? schedule?.examDate),
      startTime: allocation.startTime || schedule?.startTime || '',
      endTime: allocation.endTime || schedule?.endTime || '',
    }
  }), [allocations, scheduleRecords, exams, lookups.classrooms])
  const [hallSearch, setHallSearch] = useState('')
  const filteredAllocationRecords = useMemo(() => {
    const normalizedQuery = hallSearch.trim().toLowerCase()
    return allocationRecords.filter(row => !normalizedQuery || [
      row.exam?.examName, row.exam?.examCode, row.schedule?.subjectName, row.schedule?.subjectCode,
      row.roomName, row.buildingName, row.invigilatorName,
    ].filter(Boolean).join(' ').toLowerCase().includes(normalizedQuery))
  }, [allocationRecords, hallSearch])
  useEffect(() => {
    if (!schedules.length) return
    const firstScheduleId = schedules[0].scheduleId ?? schedules[0].examScheduleId ?? schedules[0].id
    if (!seatingScheduleId || !schedules.some(row => String(row.scheduleId ?? row.examScheduleId ?? row.id) === String(seatingScheduleId))) {
      setSeatingScheduleId(String(firstScheduleId ?? ''))
    }
  }, [schedules, seatingScheduleId])
  const allocationDataUnavailable = relatedLoadErrors.includes('Room allocations')
  const schedulesDataUnavailable = relatedLoadErrors.some(label => label.startsWith('Subject timetable for '))
  const selectedSeatingSchedule = scheduleRecords.find(row => String(row.scheduleId) === String(seatingScheduleId))
  const seatingAllocationRecords = selectedSeatingSchedule
    ? allocationRecords.filter(row => String(row.examScheduleId ?? row.scheduleId) === String(selectedSeatingSchedule.scheduleId) && activeAllocation(row))
    : []
  const rosterSchedule = roomExam ? selectedRoomSchedule : workspaceTab === 'seating' ? selectedSeatingSchedule : null
  const rosterSectionId = rosterSchedule?.sectionId ?? roomExam?.sectionId ?? ''
  const hasRosterSection = rosterSectionId !== '' && rosterSectionId !== null && rosterSectionId !== undefined
  const rosterKey = `${academic.selectedCollegeId}:${hasRosterSection ? rosterSectionId : 'unavailable'}`
  const activeRoster = studentRoster.key === rosterKey ? studentRoster : { key: rosterKey, state: 'idle', rows: [], error: '' }
  useEffect(() => {
    if (!roomExam && workspaceTab !== 'seating') return
    const key = rosterKey
    if (!rosterSchedule) {
      setStudentRoster({ key, state: 'unavailable', rows: [], error: 'Select a scheduled subject to load its assigned students.' })
      return
    }
    if (!rosterSectionId) {
      setStudentRoster({ key, state: 'unavailable', rows: [], error: 'This scheduled subject has no linked section. Student-level seating validation is unavailable.' })
      return
    }
    if (demoMode) {
      setStudentRoster({ key, state: 'ready', rows: DEMO_STUDENTS.filter(student => String(student.sectionId) === String(rosterSectionId)), error: '' })
      return
    }
    let active = true
    setStudentRoster({ key, state: 'loading', rows: [], error: '' })
    sectionAssignmentApi.listBySection(rosterSectionId)
      .then(rosterRows => {
        if (!Array.isArray(rosterRows)) throw new Error('The student assignment service returned an invalid roster.')
        if (active) setStudentRoster({ key, state: 'ready', rows: rosterRows, error: '' })
      })
      .catch(error => {
        if (active) setStudentRoster({ key, state: 'error', rows: [], error: error.message || 'Unable to load students assigned to this section.' })
      })
    return () => { active = false }
  }, [roomExam, workspaceTab, rosterSchedule, rosterSectionId, rosterKey, academic.selectedCollegeId, studentRosterRevision, demoMode])
  const roomAllocationRecordId = row => row.examHallAllocationId ?? row.id
  const scheduleAllocations = [...new Map([...allocations, ...roomAllocations]
    .map(row => [String(row.examHallAllocationId ?? row.id ?? `${row.examScheduleId}:${row.classroomId}`), row])).values()]
  const allocatedForRosterSchedule = rosterSchedule ? scheduleAllocations.filter(row =>
    String(row.examScheduleId ?? row.scheduleId) === String(rosterSchedule.scheduleId) && activeAllocation(row)
      && (!editingAllocation || String(roomAllocationRecordId(row)) !== String(roomAllocationRecordId(editingAllocation))),
  ) : []
  const hasCompleteAllocationCounts = allocatedForRosterSchedule.every(row => {
    const count = row.allocatedStudents ?? row.studentCount
    return count !== null && count !== undefined && count !== '' && Number.isInteger(Number(count)) && Number(count) >= 0
  })
  const allocatedStudentCount = hasCompleteAllocationCounts
    ? allocatedForRosterSchedule.reduce((total, row) => total + Number(row.allocatedStudents ?? row.studentCount), 0)
    : null
  const rosterStudentCount = activeRoster.state === 'ready' ? activeRoster.rows.length : null
  const remainingStudentCount = rosterStudentCount === null || allocatedStudentCount === null
    ? null
    : Math.max(0, rosterStudentCount - allocatedStudentCount)
  const roomAvailability = useMemo(() => {
    if (!selectedRoomSchedule || !roomExam) return []

    const date = dateOnly(selectedRoomSchedule.examDate)
    const start = timeInMinutes(selectedRoomSchedule.startTime)
    const end = timeInMinutes(selectedRoomSchedule.endTime)
    const conflicts = new Set([...allocations, ...roomAllocations].filter(allocation => {
      if (!activeAllocation(allocation)) return false
      const currentAllocationId = editingAllocation ? String(editingAllocation.examHallAllocationId ?? editingAllocation.id ?? '') : ''
      if (currentAllocationId && String(allocation.examHallAllocationId ?? allocation.id ?? '') === currentAllocationId) return false
      const otherSchedule = scheduleRecords.find(row => String(row.scheduleId) === String(allocation.examScheduleId ?? allocation.scheduleId))
      if (dateOnly(allocation.examDate ?? allocation.schedule?.examDate ?? otherSchedule?.examDate) !== date) return false
      const otherStart = timeInMinutes(allocation.startTime ?? allocation.schedule?.startTime ?? otherSchedule?.startTime)
      const otherEnd = timeInMinutes(allocation.endTime ?? allocation.schedule?.endTime ?? otherSchedule?.endTime)
      return timesOverlap(start, end, otherStart, otherEnd)
    }).map(allocation => String(allocation.classroomId ?? allocation.roomId)))

    return lookups.classrooms.map(room => {
      const classroomId = room.classroomId ?? room.id
      const roomNumber = room.roomNumber ?? room.roomCode ?? room.classroomCode ?? room.code ?? ''
      const roomName = room.roomName ?? room.classroomName ?? room.name ?? roomNumber ?? 'Room'
      const buildingBlock = String(room.buildingBlock ?? room.building ?? '').trim()
      const rawCapacity = room.capacity ?? room.roomCapacity
      const capacity = Number(rawCapacity)
      const hasCapacity = rawCapacity !== null && rawCapacity !== undefined && rawCapacity !== '' && Number.isInteger(capacity) && capacity > 0
      const conflict = conflicts.has(String(classroomId))
      return {
        ...room,
        classroomId,
        roomNumber,
        roomName,
        buildingBlock,
        capacity: hasCapacity ? capacity : null,
        isAvailable: !conflict && hasCapacity,
        unavailableReason: conflict ? 'Booked for an overlapping examination.' : !hasCapacity ? 'Room capacity is unavailable; allocation cannot be validated.' : '',
      }
    }).filter(room => room.classroomId != null)
  }, [selectedRoomSchedule, roomExam, lookups.classrooms, allocations, roomAllocations, scheduleRecords, editingAllocation?.examHallAllocationId])
  const availableRooms = roomAvailability.filter(room => room.isAvailable && (!roomForm.buildingId || room.buildingBlock === roomForm.buildingId))
  const occupiedRooms = roomAvailability.filter(room => !room.isAvailable && (!roomForm.buildingId || room.buildingBlock === roomForm.buildingId))
  const selectedRoom = roomAvailability.find(room => String(room.classroomId) === String(roomForm.classroomId))
  const selectedInvigilatorConflict = (() => {
    if (!roomForm.invigilatorFacultyId || !selectedRoomSchedule) return null
    const examDate = dateOnly(selectedRoomSchedule.examDate)
    const start = timeInMinutes(selectedRoomSchedule.startTime)
    const end = timeInMinutes(selectedRoomSchedule.endTime)
    return scheduleAllocations.find(allocation => {
      if (!activeAllocation(allocation)) return false
      const currentAllocationId = editingAllocation ? String(roomAllocationRecordId(editingAllocation) ?? '') : ''
      if (currentAllocationId && String(roomAllocationRecordId(allocation) ?? '') === currentAllocationId) return false
      const assignedFacultyId = allocation.invigilatorFacultyId ?? allocation.facultyId ?? allocation.invigilator?.facultyId
      if (String(assignedFacultyId ?? '') !== String(roomForm.invigilatorFacultyId)) return false
      const otherSchedule = scheduleRecords.find(row => String(row.scheduleId) === String(allocation.examScheduleId ?? allocation.scheduleId))
      const otherDate = dateOnly(allocation.examDate ?? allocation.schedule?.examDate ?? otherSchedule?.examDate)
      if (!otherDate || !examDate) return true
      if (otherDate !== examDate) return false
      const otherStart = timeInMinutes(allocation.startTime ?? allocation.schedule?.startTime ?? otherSchedule?.startTime)
      const otherEnd = timeInMinutes(allocation.endTime ?? allocation.schedule?.endTime ?? otherSchedule?.endTime)
      if (start === null || end === null || otherStart === null || otherEnd === null) return true
      return timesOverlap(start, end, otherStart, otherEnd)
    })
  })()
  const invigilatorConflictMessage = selectedInvigilatorConflict
    ? 'This invigilator has an overlapping assignment, or the existing assignment does not include enough date/time data to verify availability.'
    : ''
  const filteredBranches = lookups.branches.filter(row =>
    !draft.courseId || String(row.courseId ?? row.course?.courseId ?? row.course?.id ?? '') === String(draft.courseId)
  )
  const selectedCourse = lookups.courses.find(row => String(row.id ?? row.courseId) === String(draft.courseId))
  const lookupDuration = courseDurationYears(selectedCourse)
  const courseScope = selectedCourse ? [academic.selectedCollegeId, draft.courseId].join('/') : ''
  const fetchedDuration = courseDurationLookup?.scope === courseScope ? courseDurationLookup : null
  const durationYears = lookupDuration || fetchedDuration?.years || 0
  const hasDepartment = Boolean(selectedCourse && filteredBranches.some(row => String(row.id ?? row.branchId) === String(draft.branchId)))
  const allCourseSemesters = draft.courseId && draft.branchId ? lookups.semesters.filter(row =>
    String(row.courseId ?? '') === String(draft.courseId) &&
    String(row.branchId ?? '') === String(draft.branchId) &&
    (!row.academicYearId || String(row.academicYearId) === String(draft.academicYearId)) &&
    (!durationYears || Number(studyYear(row)) <= durationYears)
  ) : []
  const scopedSemesters = allCourseSemesters.filter(row => !draft.year || studyYear(row) === String(draft.year))
  const selectedStudyYear = hasDepartment && Number(draft.year) > 0 && Number(draft.year) <= durationYears ? draft.year : ''
  const yearPlaceholder = !hasDepartment ? 'Select course and department first'
    : durationYears ? 'Select year'
      : fetchedDuration ? 'Course duration unavailable' : 'Loading course duration…'
  const filterDepartments = lookups.branches.filter(row => filterDraft.course === 'all' || String(row.courseId ?? '') === filterDraft.course)
  const filterSemesters = lookups.semesters.filter(row => (filterDraft.course === 'all' || !row.courseId || String(row.courseId) === filterDraft.course) && (filterDraft.department === 'all' || !row.branchId || String(row.branchId) === filterDraft.department))
  const sectionScope = [academic.selectedCollegeId, draft.academicYearId, draft.courseId, draft.branchId, draft.semesterId].join('/')
  const filteredSections = []
  const sectionNames = new Map()
  if (sectionLookup?.scope === sectionScope) {
    sectionLookup.rows.forEach(row => {
      const name = String(row.name || row.sectionName || '').trim().replace(/\s+/g, ' ')
      if (!name) return
      const key = name.toLowerCase().replace(/^section\s+/, '')
      if (!sectionNames.has(key) || String(row.id ?? row.sectionId) === String(draft.sectionId)) sectionNames.set(key, { ...row, displayName: `Section ${name.replace(/^section\s+/i, '')}` })
    })
    filteredSections.push(...sectionNames.values())
  }
  const selectedAcademicYearOption = normalizeAcademicYear(academic.selectedAcademicYear)
    || lookups.academicYears.find(row => String(row.id ?? row.academicYearId) === String(academic.selectedAcademicYearId))
    || (academic.selectedAcademicYearId ? { id: String(academic.selectedAcademicYearId), academicYearId: String(academic.selectedAcademicYearId), name: `Academic Year ${academic.selectedAcademicYearId}` } : null)
  const activeFormAcademicYear = currentExamYear(academic) || selectedAcademicYearOption
  const subjectCollegeId = academic.selectedCollegeId
  const { academicYearId, courseId, branchId, semesterId } = draft
  const subjectScope = [subjectCollegeId, academicYearId, courseId, branchId, semesterId].join('/')
  const subjectEditorOpen = Boolean(editingSubject)
  const canLoadSubjects = Boolean((subjectCollegeId || demoMode) && academicYearId && courseId && branchId && semesterId)
  const currentSubjectLookup = subjectLookup?.scope === subjectScope ? subjectLookup : null
  const filteredSubjects = currentSubjectLookup?.rows ?? []

  useEffect(() => {
    if (!demoMode) return
    setSectionLookup({ scope: sectionScope, rows: lookups.sections })
    if (subjectEditorOpen) setSubjectLookup({ scope: subjectScope, rows: lookups.subjects.filter(item => String(item.courseId) === String(courseId) && String(item.branchId) === String(branchId) && String(item.semesterId) === String(semesterId)) })
  }, [demoMode, sectionScope, subjectScope, subjectEditorOpen, courseId, branchId, semesterId, lookups.sections, lookups.subjects])

  useEffect(() => {
    if (demoMode || !showExamForm || !courseScope || lookupDuration) return
    const request = new AbortController()
    call(`courses/${courseId}`, { signal: request.signal, suppressApiFailureNotice: true })
      .then(response => {
        if (!request.signal.aborted) setCourseDurationLookup({ scope: courseScope, years: courseDurationYears(record(unwrap(response))) })
      })
      .catch(() => {
        if (!request.signal.aborted) setCourseDurationLookup({ scope: courseScope, years: 0 })
      })
    return () => request.abort()
  }, [demoMode, showExamForm, courseScope, courseId, lookupDuration])

  useEffect(() => {
    if (demoMode || !subjectCollegeId || !academicYearId || !courseId || !branchId || !semesterId) return
    const request = new AbortController()
    setSectionLookup(null)
    call('exams/lookups', { query: { collegeId: subjectCollegeId, academicYearId, courseId, branchId, semesterId, includeSubjects: false }, signal: request.signal })
      .then(response => {
        const result = unwrap(response)?.sections
        if (!Array.isArray(result)) throw new Error('The server returned an invalid section list.')
        if (!request.signal.aborted) setSectionLookup({ scope: sectionScope, rows: result.map(record) })
      })
      .catch(error => { if (!request.signal.aborted) setSectionLookup({ scope: sectionScope, rows: [], error: error.message || 'Unable to load sections.' }) })
    return () => request.abort()
  }, [sectionScope, subjectCollegeId, academicYearId, courseId, branchId, semesterId])

  useEffect(() => {
    if (demoMode || !subjectEditorOpen || !canLoadSubjects) return
    const request = new AbortController()
    call('exams/lookups', {
      query: { collegeId: subjectCollegeId, academicYearId, courseId, branchId, semesterId },
      signal: request.signal,
    }).then(response => {
      const result = unwrap(response)?.subjects
      if (!Array.isArray(result)) throw new Error('The server returned an invalid subject list.')
      if (!request.signal.aborted) setSubjectLookup({ scope: subjectScope, rows: result.map(record) })
    }).catch(error => {
      if (!request.signal.aborted) setSubjectLookup({ scope: subjectScope, error: error.message || 'Unable to load subjects.' })
    })
    return () => request.abort()
  }, [subjectEditorOpen, canLoadSubjects, subjectScope, subjectCollegeId, academicYearId, courseId, branchId, semesterId])
  const examTypeOptions = [
    ...predefinedExamTypes.filter(name => name !== 'Others').map(name => {
      const found = lookups.examTypes.find(row => String(row.name || '').trim().toLowerCase() === name.toLowerCase())
      return { value: found ? String(found.examTypeId ?? found.id) : `__predefined__:${name}`, label: name }
    }),
    ...lookups.examTypes.filter(row => !predefinedExamTypes.some(name => name.toLowerCase() === String(row.name || '').trim().toLowerCase())).map(row => ({ value: String(row.examTypeId ?? row.id), label: row.name })),
    { value: '__others__', label: 'Others' },
  ]

  useEffect(() => { setExamPage(1) }, [query, statusFilter, examTypeFilter, academicYearFilter, courseFilter, departmentFilter, semesterFilter])

  function applyFilters() {
    setStatusFilter(filterDraft.status)
    setExamTypeFilter(filterDraft.examType)
    setAcademicYearFilter(filterDraft.academicYear)
    setCourseFilter(filterDraft.course)
    setDepartmentFilter(filterDraft.department)
    setSemesterFilter(filterDraft.semester)
  }

  function clearFilters() {
    const cleared = { status: 'all', examType: 'all', academicYear: 'all', course: 'all', department: 'all', semester: 'all' }
    setQuery('')
    setFilterDraft(cleared)
    setStatusFilter(cleared.status)
    setExamTypeFilter(cleared.examType)
    setAcademicYearFilter(cleared.academicYear)
    setCourseFilter(cleared.course)
    setDepartmentFilter(cleared.department)
    setSemesterFilter(cleared.semester)
  }

  function openNewExam() {
    if (!canCreate && !preview) return
    setEditingExam(null)
    setRemovedScheduleIds([])
    setDraft(initialDraft(academic, demoMode))
    setSubjects([])
    setEditingSubject(null)
    setFieldErrors({})
    setError('')
    setConfirmError('')
    setConfirmCreate(false)
    setShowExamForm(true)
  }

  function openEditExam(exam) {
    if (!canEdit) return
    const savedSchedules = schedules.filter(row => String(row.examId ?? row.examinationId) === String(exam.examId))
    setEditingExam(exam)
    setRemovedScheduleIds([])
    setDraft({
      ...initialDraft(academic, demoMode),
      examName: exam.examName || '',
      examCode: exam.examCode || '',
      academicYearId: String(exam.academicYearId ?? ''),
      examTypeId: String(exam.examTypeId ?? ''),
      courseId: String(exam.courseId ?? ''),
      branchId: String(exam.branchId ?? ''),
      year: '',
      semesterId: String(exam.semesterId ?? ''),
      sectionId: String(exam.sectionId ?? savedSchedules[0]?.sectionId ?? ''),
      startDate: dateOnly(exam.startDate),
      endDate: dateOnly(exam.endDate),
      description: exam.description || '',
    })
    setSubjects(savedSchedules.map(row => {
      const { faculty: assignedFaculty, instructions } = scheduleInstructionParts(row.instructions)
      return {
        key: String(row.scheduleId ?? row.examScheduleId),
        scheduleId: row.scheduleId ?? row.examScheduleId,
        subjectId: String(row.subjectId ?? ''),
        subjectName: row.subjectName || '',
        subjectCode: row.subjectCode || '',
        faculty: assignedFaculty,
        instructions,
        maximumMarks: row.maximumMarks ?? 100,
        passingMarks: row.passingMarks ?? 40,
        examDate: dateOnly(row.examDate),
        startTime: row.startTime || '',
        endTime: row.endTime || '',
        duration: row.duration ?? '',
      }
    }))
    setFieldErrors({})
    setError('')
    setConfirmError('')
    setConfirmCreate(false)
    setShowExamForm(true)
  }

  function setDetail(key, value) {
    const scopeChanged = key === 'courseId' || key === 'branchId'
    const yearChangedSemester = key === 'year' && Boolean(value && draft.semesterId) &&
      !allCourseSemesters.some(row => String(row.id ?? row.semesterId) === String(draft.semesterId) && studyYear(row) === String(value))
    const resetSemester = scopeChanged || yearChangedSemester
    const selectedSemesterYear = key === 'semesterId' && value
      ? studyYear(allCourseSemesters.find(row => String(row.id ?? row.semesterId) === String(value)) || {})
      : ''
    setDraft(current => ({
      ...current,
      [key]: value,
      ...(key === 'courseId' ? { branchId: '' } : {}),
      ...(scopeChanged ? { year: '' } : {}),
      ...(selectedSemesterYear ? { year: selectedSemesterYear } : {}),
      ...(resetSemester ? { semesterId: '' } : {}),
      ...(resetSemester || key === 'semesterId' || key === 'academicYearId' ? { sectionId: '' } : {}),
    }))
    setFieldErrors(current => {
      const next = { ...current }
      delete next[key]
      if (key === 'startDate' || key === 'endDate') { delete next.startDate; delete next.endDate }
      if (key === 'courseId') delete next.branchId
      if (resetSemester) { delete next.semesterId; delete next.sectionId }
      if (key === 'semesterId') delete next.sectionId
      return next
    })
    setConfirmError('')
    if (resetSemester || key === 'semesterId') {
      setRemovedScheduleIds(ids => [...new Set([...ids, ...subjects.map(subject => subject.scheduleId).filter(Boolean)])])
      setSubjects([])
    }
  }
  function openSubject(subject = emptySubject()) {
    setSubjectLookup(null)
    setEditingSubject({
      ...subject,
      startTime: timeOnly(subject.startTime),
      endTime: timeOnly(subject.endTime),
      duration: durationMinutes(subject.startTime, subject.endTime) || subject.duration || '',
      key: subject.key || crypto.randomUUID(),
    })
  }
  function removeSubject(subject) {
    if (subject.scheduleId) setRemovedScheduleIds(ids => ids.includes(subject.scheduleId) ? ids : [...ids, subject.scheduleId])
    setSubjects(items => items.filter(item => item.key !== subject.key))
    setFieldErrors(errors => Object.fromEntries(Object.entries(errors).filter(([key]) => key !== 'subjects' && !key.startsWith('subject.'))))
  }
  function saveSubject(event) {
    event.preventDefault()
    if (!(editingExam ? canEdit : canCreate)) {
      setError(`You do not have permission to ${editingExam ? 'edit' : 'create'} examinations.`)
      return
    }
    const selected = filteredSubjects.find(row => String(row.id ?? row.subjectId) === String(editingSubject.subjectId))
    if (!selected) { setError('Select a subject from the available subject list.'); return }
    if (String(editingSubject.instructions || '').length > 1000) { setError('Subject instructions must be 1000 characters or fewer.'); return }
    if (!editingSubject.examDate || !editingSubject.startTime || !editingSubject.endTime || editingSubject.endTime <= editingSubject.startTime) { setError('Enter a valid exam date, start time and later end time.'); return }
    if (dateOnly(editingSubject.examDate) < draft.startDate || dateOnly(editingSubject.examDate) > draft.endDate) { setError('Subject exam date must fall within the examination period.'); return }
    if (subjects.some(row => String(row.subjectId) === String(editingSubject.subjectId) && row.key !== editingSubject.key)) { setError('This subject is already added to the examination.'); return }
    const duration = durationMinutes(editingSubject.startTime, editingSubject.endTime)
    if (!duration) { setError('End time must be later than start time.'); return }
    setSubjects(current => current.some(row => row.key === editingSubject.key) ? current.map(row => row.key === editingSubject.key ? { ...editingSubject, duration, subjectName: selected.name || selected.subjectName, subjectCode: selected.code || selected.subjectCode } : row) : [...current, { ...editingSubject, duration, subjectName: selected.name || selected.subjectName, subjectCode: selected.code || selected.subjectCode }])
    setFieldErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'subjects' && !key.startsWith('subject.'))))
    setEditingSubject(null); setError(''); setConfirmError('')
  }

  function openCreateConfirmation(event) {
    event.preventDefault()
    if (savingRef.current) return
    if (!(editingExam ? canEdit : canCreate)) {
      setError(`You do not have permission to ${editingExam ? 'edit' : 'create'} examinations.`)
      return
    }
    const nextErrors = {}
    const required = [
      ['examName', 'Enter an examination name.'],
      ['examCode', 'Enter an examination code.'],
      ['academicYearId', 'Select an academic year.'],
      ['examTypeId', 'Select an examination type.'],
      ['courseId', 'Select a course.'],
      ['branchId', 'Select a department / branch.'],
      ['semesterId', 'Select a semester.'],
      ['startDate', 'Select an examination start date.'],
      ['endDate', 'Select an examination end date.'],
    ]
    required.forEach(([key, message]) => { if (!String(draft[key] ?? '').trim()) nextErrors[key] = message })
    if (draft.examTypeId === '__others__' && !String(draft.customExamTypeName || '').trim()) nextErrors.customExamTypeName = 'Enter the custom examination type.'
    const hasOption = (options, value, keys) => options.some(option => keys.some(key => String(option[key]) === String(value)))
    if (!demoMode && draft.academicYearId && (editingExam ? !hasOption(lookups.academicYears, draft.academicYearId, ['id', 'academicYearId']) : draft.academicYearId !== currentExamYear(academic)?.id)) nextErrors.academicYearId = 'Select the current academic year for this college.'
    if (draft.courseId && !hasOption(lookups.courses, draft.courseId, ['id', 'courseId'])) nextErrors.courseId = 'Choose a course from the list.'
    if (draft.branchId && !hasOption(filteredBranches, draft.branchId, ['id', 'branchId'])) nextErrors.branchId = 'Choose a department that belongs to the selected course.'
    if (draft.semesterId && !hasOption(scopedSemesters, draft.semesterId, ['id', 'semesterId'])) nextErrors.semesterId = 'Choose a semester that belongs to the selected course and department.'
    if (draft.examTypeId && !examTypeOptions.some(option => option.value === draft.examTypeId)) nextErrors.examTypeId = 'Choose an examination type from the list.'
    if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) nextErrors.endDate = 'End date must be on or after the start date.'
    if (String(draft.description || '').length > 500) nextErrors.description = 'Description must be 500 characters or fewer.'
    if (!subjects.length) nextErrors.subjects = 'Add at least one subject and timetable entry.'
    subjects.forEach((subject, index) => {
      let message = ''
      if (!subject.subjectId) message = 'Select a subject.'
      else if (!subject.examDate || !subject.startTime || !subject.endTime) message = 'Add the subject exam date, start time and end time.'
      else if (subject.endTime <= subject.startTime) message = 'End time must be later than start time.'
      else if ((draft.startDate && dateOnly(subject.examDate) < draft.startDate) || (draft.endDate && dateOnly(subject.examDate) > draft.endDate)) message = 'Subject date must be within the examination period.'
      else if (Number(subject.maximumMarks) < 1 || Number(subject.passingMarks) < 0 || Number(subject.passingMarks) > Number(subject.maximumMarks)) message = 'Check the subject maximum and passing marks.'
      if (message) nextErrors[`subject.${index}`] = `${subject.subjectName || `Subject ${index + 1}`}: ${message}`
    })
    setFieldErrors(nextErrors)
    setConfirmError('')
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => document.querySelector('.uem-exam-form [aria-invalid="true"]')?.focus())
      return
    }
    setConfirmCreate(true)
  }

  async function saveExam(event, status) {
    event.preventDefault(); if (savingRef.current || saving) return
    if (!(editingExam ? canEdit : canCreate)) {
      setError(`You do not have permission to ${editingExam ? 'edit' : 'create'} examinations.`)
      return
    }
    savingRef.current = true
    setSaving(true); setError(''); setNotice(''); setConfirmError('')
    let savedExamId
    try {
      if (!draft.examName.trim() || !draft.examCode.trim()) throw new Error('Enter an examination name and code.')
      if (!demoMode && !editingExam && (!currentExamYear(academic) || draft.academicYearId !== currentExamYear(academic).id)) throw new Error('Configure the current academic year for this college before saving.')
      if (!draft.startDate || !draft.endDate || draft.endDate < draft.startDate) throw new Error('Enter a valid examination date range.')
      if (status && !subjects.length) throw new Error('Add at least one subject and timetable entry before creating the examination.')
      if (demoMode) {
        const examId = editingExam?.examId || `demo-exam-${Date.now()}`
        const exam = {
          ...(editingExam || {}), examId, examName: draft.examName.trim(), examCode: draft.examCode.trim(),
          academicYearId: draft.academicYearId || '2026', courseId: draft.courseId, branchId: draft.branchId,
          semesterId: draft.semesterId, sectionId: draft.sectionId, examTypeId: draft.examTypeId,
          startDate: draft.startDate, endDate: draft.endDate, description: draft.description.trim(),
          status: status ? 'Scheduled' : 'Draft', statusName: status ? 'Scheduled' : 'Draft',
        }
        const nextSchedules = subjects.map((subject, index) => ({
          ...subject, scheduleId: subject.scheduleId || `${examId}-schedule-${index + 1}`, examId,
          examName: exam.examName, examDate: subject.examDate, scheduledDate: subject.examDate,
          status: status ? 'Scheduled' : 'Draft', sectionId: draft.sectionId,
        }))
        setExams(current => editingExam ? current.map(item => String(item.examId) === String(examId) ? exam : item) : [exam, ...current])
        setSchedules(current => [...current.filter(item => String(item.examId ?? item.examinationId) !== String(examId)), ...nextSchedules])
        setConfirmCreate(false); setShowExamForm(false); setEditingExam(null); setSubjects([]); setRemovedScheduleIds([]); setFieldErrors({})
        setNotice(status ? 'Demonstration examination created locally.' : 'Demonstration examination saved as a local draft.')
        return
      }
      const typeChoice = String(draft.examTypeId || '')
      if (typeChoice === '__others__' && !String(draft.customExamTypeName || '').trim()) throw new Error('Enter a custom examination type.')
      const typeName = typeChoice === '__others__' ? draft.customExamTypeName : typeChoice.startsWith('__predefined__:') ? typeChoice.slice('__predefined__:'.length) : null
      const examTypeId = typeName ? await ensureExamTypeId(academic.selectedCollegeId, typeName) : requireId(typeChoice, 'exam type')
      if (String(draft.description || '').length > 500) throw new Error('Description must be 500 characters or fewer.')
      const examPayload = { collegeId: requireId(academic.selectedCollegeId, 'college'), academicYearId: requireId(draft.academicYearId, 'academic year'), courseId: requireId(draft.courseId, 'course'), branchId: requireId(draft.branchId, 'department'), semesterId: requireId(draft.semesterId, 'semester'), examTypeId, examCode: draft.examCode.trim(), examName: draft.examName.trim(), description: draft.description.trim() || null, startDate: draft.startDate, endDate: draft.endDate, status }
      const isEditing = Boolean(editingExam?.examId)
      const created = unwrap(await call(isEditing ? `exams/${requireId(editingExam.examId, 'examination')}` : 'exams', { method: isEditing ? 'PUT' : 'POST', body: examPayload }))
      savedExamId = isEditing ? editingExam.examId : created?.examId ?? created?.data?.examId
      if (!savedExamId) throw new Error('Examination was created, but the server did not return its ID.')
      for (const subject of subjects) {
        const instructionLines = [
          subject.faculty?.trim() ? `Faculty: ${subject.faculty.trim()}` : '',
          subject.instructions?.trim() ? `Instructions: ${subject.instructions.trim()}` : '',
        ].filter(Boolean)
        const instructions = instructionLines.join('\n')
        if (instructions.length > 1000) throw new Error('Subject instructions and assigned faculty details must fit within 1000 characters.')
        const scheduleBody = { subjectId: requireId(subject.subjectId, 'subject'), sectionId: draft.sectionId ? Number(draft.sectionId) : null, examDate: subject.examDate, startTime: subject.startTime, endTime: subject.endTime, instructions: instructions || null, status }
        const scheduleUrl = `exams/${savedExamId}/schedules${subject.scheduleId ? `/${requireId(subject.scheduleId, 'schedule')}` : ''}`
        await call(scheduleUrl, { method: subject.scheduleId ? 'PUT' : 'POST', body: scheduleBody })
      }
      for (const scheduleId of removedScheduleIds) await call(`exams/${savedExamId}/schedules/${requireId(scheduleId, 'schedule')}`, { method: 'DELETE' })
      if (status) {
        setConfirmCreate(false)
        showSuccess(isEditing ? 'Examination updated successfully' : 'Examination created successfully')
      } else setNotice('Examination saved as draft.')
      setDraft(initialDraft(academic, demoMode)); setSubjects([]); setEditingExam(null); setRemovedScheduleIds([]); setShowExamForm(false); await reload()
      setFieldErrors({})
    } catch (requestError) {
      const message = savedExamId ? `The examination was saved, but a subject schedule could not be saved: ${requestError.message}` : requestError.message || 'Unable to save the examination.'
      if (status) setConfirmError(message)
      else setError(message)
    } finally { savingRef.current = false; setSaving(false) }
  }
  function resetForm() { setDraft(initialDraft(academic, demoMode)); setSubjects([]); setEditingSubject(null); setError(''); setConfirmError(''); setFieldErrors({}) }

  const summaryBranch = lookups.branches.find(row => String(row.id ?? row.branchId) === String(draft.branchId))
  const summarySemester = lookups.semesters.find(row => String(row.id ?? row.semesterId) === String(draft.semesterId))
  const summaryAcademicYear = lookups.academicYears.find(row => String(row.id ?? row.academicYearId) === String(draft.academicYearId))
  const summaryExamType = examTypeOptions.find(option => option.value === draft.examTypeId)?.label
  function openDeleteExam(exam) {
    if (!canDelete || (!academic.selectedCollegeId && !demoMode) || deletionLock.current) return
    setDeletionError('')
    setExamToDelete({ exam, collegeId: academic.selectedCollegeId || 'demo' })
  }

  function closeDeleteExam() {
    if (deletionLock.current) return
    setExamToDelete(null)
    setDeletionError('')
  }

  async function deleteExam(examToOpen) {
    if (examToOpen) { openDeleteExam(examToOpen); return }
    if (!canDelete || !examToDelete || deletionLock.current) return
    const { exam, collegeId } = examToDelete
    if (!demoMode && String(collegeId) !== String(academic.selectedCollegeId)) {
      setDeletionError('The selected college changed. Close this dialog and select the examination again.')
      return
    }
    deletionLock.current = true
    setDeletingExam(true)
    setDeletionError('')
    setNotice('')
    try {
      if (demoMode) {
        setExams(current => current.filter(item => String(item.examId) !== String(exam.examId)))
        setSchedules(current => current.filter(item => String(item.examId ?? item.examinationId) !== String(exam.examId)))
        setAllocations(current => current.filter(item => String(item.examId) !== String(exam.examId)))
        setNotice(`${exam.examName} was removed from local demonstration data.`)
        setExamToDelete(null)
        return
      }
      const examId = requireId(exam.examId, 'examination')
      await call(`exams/${examId}`, { method: 'DELETE', query: { collegeId } })
      setNotice(`${exam.examName} was deleted.`)
      await reload()
      setExamToDelete(null)
      requestAnimationFrame(() => directoryHeading.current?.focus({ preventScroll: true }))
    } catch (requestError) {
      setDeletionError(requestError?.backendMessage || requestError?.message || 'Unable to delete the examination. Please try again.')
    } finally {
      deletionLock.current = false
      setDeletingExam(false)
    }
  }
  async function allocateRoom(event) {
    event.preventDefault(); if (!roomExam || roomSaving || allocationLock.current) return
    allocationLock.current = true
    if (!canEdit) {
      setRoomError('You do not have permission to manage examination room allocations.')
      return
    }
    setRoomSaving(true); setRoomError(''); setRoomNotice('')
    try {
      const schedule = examSubjects.find(row => String(row.scheduleId ?? row.examScheduleId) === String(roomForm.scheduleId))
      if (!schedule) throw new Error('Select a scheduled subject.')
      if (schedulesDataUnavailable) throw new Error('Subject timetable data is unavailable. Retry the examination records before allocating a room.')
      if (allocationDataUnavailable) throw new Error('Existing room allocations could not be loaded, so room and invigilator conflicts cannot be checked.')
      if (!demoMode && !hasRosterSection) throw new Error('This subject has no linked section; student seating validation is unavailable.')
      if (!demoMode && activeRoster.state !== 'ready') throw new Error(activeRoster.error || 'Wait for the assigned student roster to load before allocating seats.')
      if (!demoMode && !activeRoster.rows.length) throw new Error('No students are assigned to this section; a seating allocation cannot be created.')
      const room = roomAvailability.find(row => String(row.classroomId) === String(roomForm.classroomId))
      if (!room) throw new Error('Select a room.')
      if (!room.isAvailable) throw new Error('This room is no longer available for the selected date and time. Refresh the room list and choose another room.')
      if (!Number.isInteger(room.capacity) || room.capacity < 1) throw new Error('Room capacity is unavailable; the allocation cannot be validated.')
      const studentCount = Number(roomForm.students)
      if (!Number.isInteger(studentCount) || studentCount < 1) throw new Error('Enter a whole number of students for this room.')
      if (studentCount > room.capacity) throw new Error('The selected room capacity is insufficient.')
      const hasSeatStart = String(roomForm.seatStartNumber || '').trim() !== ''
      const hasSeatEnd = String(roomForm.seatEndNumber || '').trim() !== ''
      if (hasSeatStart !== hasSeatEnd) throw new Error('Enter both the first and last seat number, or leave both empty.')
      const seatStartNumber = hasSeatStart ? Number(roomForm.seatStartNumber) : null
      const seatEndNumber = hasSeatEnd ? Number(roomForm.seatEndNumber) : null
      if (hasSeatStart && (!Number.isInteger(seatStartNumber) || !Number.isInteger(seatEndNumber) || seatStartNumber < 1 || seatEndNumber < seatStartNumber)) throw new Error('Seat numbers must be positive whole numbers, with the last seat at or after the first.')
      if (hasSeatStart && seatEndNumber - seatStartNumber + 1 !== studentCount) throw new Error('The seat range must contain the same number of seats as the student count.')
      if (demoMode) {
        const next = {
          examHallAllocationId: editingAllocation?.examHallAllocationId || `demo-allocation-${Date.now()}`,
          examScheduleId: roomForm.scheduleId, scheduleId: roomForm.scheduleId, examId: roomExam.examId,
          classroomId: room.classroomId, roomName: room.roomName, classroomName: room.roomName,
          buildingName: room.buildingBlock, roomNumber: room.roomNumber, classroomCapacity: room.capacity,
          allocatedStudents: studentCount, invigilatorFacultyId: roomForm.invigilatorFacultyId || null, seatStartNumber, seatEndNumber,
          invigilatorName: faculty.find(person => String(person.facultyId ?? person.id) === String(roomForm.invigilatorFacultyId))?.fullName || '',
          status: 'Active', examDate: schedule.examDate, startTime: schedule.startTime, endTime: schedule.endTime,
          subjectName: schedule.subjectName,
        }
        const updated = editingAllocation
          ? allocations.map(item => String(item.examHallAllocationId) === String(editingAllocation.examHallAllocationId) ? next : item)
          : [...allocations, next]
        setAllocations(updated)
        setRoomAllocationList({ examId: roomExam.examId, revision: allocationRevision, rows: updated.filter(item => String(item.examId) === String(roomExam.examId)) })
        setEditingAllocation(null); setRoomForm(value => ({ ...value, classroomId: '', students: '', invigilatorFacultyId: '', seatStartNumber: '', seatEndNumber: '' }))
        setRoomNotice(editingAllocation ? 'Demonstration room allocation updated locally.' : 'Demonstration room allocated locally.')
        return
      }
      if (!demoMode && allocatedStudentCount === null) throw new Error('Existing allocation student counts are unavailable, so the remaining section capacity cannot be validated.')
      if (!demoMode && studentCount + allocatedStudentCount > activeRoster.rows.length) throw new Error('This allocation exceeds the number of students assigned to the selected section.')
      if (roomAllocations.some(row => activeAllocation(row)
        && String(row.examScheduleId ?? row.scheduleId) === String(roomForm.scheduleId)
        && String(row.classroomId ?? row.roomId) === String(roomForm.classroomId)
        && (!editingAllocation || String(roomAllocationRecordId(row) ?? '') !== String(roomAllocationRecordId(editingAllocation) ?? '')))) {
        throw new Error('This room is already allocated to the selected subject. Choose another room.')
      }
      if (roomForm.invigilatorFacultyId && !faculty.some(person => String(person.facultyId ?? person.id) === String(roomForm.invigilatorFacultyId))) {
        throw new Error('The selected invigilator is not in the available faculty directory.')
      }
      if (selectedInvigilatorConflict) throw new Error(invigilatorConflictMessage)
      const body = { examScheduleId: Number(roomForm.scheduleId), classroomId: Number(roomForm.classroomId), allocatedStudents: studentCount, invigilatorFacultyId: roomForm.invigilatorFacultyId ? Number(roomForm.invigilatorFacultyId) : null, seatStartNumber, seatEndNumber, status: true }
      const url = editingAllocation ? `exam-schedules/hall-allocations/${editingAllocation.examHallAllocationId}` : 'exam-schedules/hall-allocations'
      await call(url, { method: editingAllocation ? 'PUT' : 'POST', body })
      const wasEditing = Boolean(editingAllocation)
      setEditingAllocation(null)
      setRoomForm(value => ({ ...value, classroomId: '', students: '', invigilatorFacultyId: '', seatStartNumber: '', seatEndNumber: '' }))
      setRoomError('')
      setRoomNotice(wasEditing ? 'Room allocation updated.' : 'Room allocated successfully.')
      setNotice(wasEditing ? 'Room allocation updated.' : 'Room allocated.')
      setAllocationRevision(value => value + 1)
      await reload()
    } catch (requestError) { setRoomNotice(''); setRoomError(requestError.message || 'Unable to allocate this room.') }
    finally { allocationLock.current = false; setRoomSaving(false) }
  }

  async function removeAllocation(allocation) {
    if (!canEdit) return
    if (allocation) { setRemovingAllocation(allocation); setRoomError(''); return }
    if (!removingAllocation) return
    setRoomSaving(true)
    try {
      if (demoMode) {
        const remaining = allocations.filter(item => String(item.examHallAllocationId) !== String(removingAllocation.examHallAllocationId))
        setAllocations(remaining)
        setRoomAllocationList({ examId: roomExam.examId, revision: allocationRevision, rows: remaining.filter(item => String(item.examId) === String(roomExam.examId)) })
        setRemovingAllocation(null); setRoomNotice('Demonstration room allocation removed locally.'); setNotice('Room allocation removed locally.')
        return
      }
      await call(`exam-schedules/hall-allocations/${removingAllocation.examHallAllocationId}`, { method: 'DELETE' })
      setRemovingAllocation(null)
      setRoomError('')
      setRoomNotice('Room allocation removed.')
      setNotice('Room allocation removed.')
      const removedId = String(removingAllocation.examHallAllocationId)
      setAllocations(current => current.filter(item => String(item.examHallAllocationId) !== removedId))
      setRoomAllocationList(current => current?.examId === roomExam.examId
        ? { ...current, rows: current.rows.filter(item => String(item.examHallAllocationId) !== removedId) }
        : current)
      setAllocationRevision(value => value + 1)
      await reload()
    }
    catch (requestError) { setRoomError(requestError.message || 'Unable to remove this room allocation.') }
    finally { setRoomSaving(false) }
  }

  function editAllocation(allocation) {
    if (!canEdit) return
    setEditingAllocation(allocation)
    const classroom = lookups.classrooms.find(item => String(item.classroomId ?? item.id) === String(allocation.classroomId ?? allocation.roomId))
    const savedInvigilatorName = allocation.invigilatorName || allocation.facultyName || allocation.invigilator?.fullName || allocation.invigilator?.name || (typeof allocation.invigilator === 'string' ? allocation.invigilator : '')
    const facultyId = person => person.facultyId ?? person.faculty_id ?? person.id ?? person.userId ?? person.user_id
    const facultyName = person => person.fullName || person.facultyName || person.faculty_name || person.name || `${person.firstName || ''} ${person.lastName || ''}`.trim()
    const matchingFaculty = savedInvigilatorName ? faculty.find(person => facultyName(person).trim().toLowerCase() === String(savedInvigilatorName).trim().toLowerCase()) : null
    const invigilatorId = allocation.invigilatorFacultyId ?? allocation.invigilatorId ?? allocation.facultyId ?? allocation.invigilatorFaculty?.facultyId ?? allocation.invigilatorFaculty?.id ?? (typeof allocation.invigilator === 'object' ? facultyId(allocation.invigilator) : allocation.invigilator) ?? facultyId(matchingFaculty || {})
    setRoomForm({ scheduleId: String(allocation.examScheduleId ?? allocation.scheduleId), buildingId: String(allocation.buildingName ?? classroom?.buildingBlock ?? classroom?.building ?? '').trim(), classroomId: String(allocation.classroomId ?? allocation.roomId), students: String(allocation.allocatedStudents ?? ''), invigilatorFacultyId: invigilatorId != null && invigilatorId !== '' ? String(invigilatorId) : '', seatStartNumber: allocation.seatStartNumber == null ? '' : String(allocation.seatStartNumber), seatEndNumber: allocation.seatEndNumber == null ? '' : String(allocation.seatEndNumber) })
    setRoomError(''); setRoomNotice('')
  }

  function closeRoomAllocation() {
    if (roomSaving) return
    setRoomExam(null)
    setEditingAllocation(null)
    setRemovingAllocation(null)
    setRoomError('')
    setRoomNotice('')
  }

  const pageContent = <main className="uem-page">
    {hidePageHeader ? <div className="uem-embedded-summary"><CompactSummary label="Examination summary" items={examinationSummary} /></div> : <PageHeader title={pageTitle} subtitle={pageSubtitle} compactSummary={<CompactSummary label="Examination summary" items={examinationSummary} />} />}
    {preview && <p className="uem-preview-notice" role="status">Local demonstration workspace. Create, edit, delete, and hall allocation actions update this browser session only.</p>}
    {error && <p className="uem-alert" role="alert">{error}</p>}{notice && <p className="uem-success" role="status">{notice}</p>}
    {!hideWorkspaceTabs && <nav className="uem-workspace-tabs" role="tablist" aria-label="Examination operations">
      {[
        ['overview', 'Overview'],
        ['examinations', 'Examinations'],
        ['schedule', 'Schedule & calendar'],
        ['halls', 'Hall allocations'],
        ['seating', 'Student seating'],
      ].map(([id, label]) => <button
        key={id}
        type="button"
        role="tab"
        id={`uem-tab-${id}`}
        aria-selected={workspaceTab === id}
        aria-controls={`uem-panel-${id}`}
        className={workspaceTab === id ? 'is-active' : ''}
        onClick={() => setWorkspaceTab(id)}
      >{label}</button>)}
    </nav>}
      {workspaceTab === 'overview' && <section className="uem-overview" id="uem-panel-overview" role="tabpanel" aria-labelledby={!hideWorkspaceTabs ? 'uem-tab-overview' : undefined} aria-label={hideWorkspaceTabs ? 'Examination overview' : undefined}>
        {loadError || relatedLoadErrors.length > 0 ? <div className="uem-load-error" role="alert">
          <FiAlertCircle className="uem-load-error__icon" aria-hidden="true" />
          <div className="uem-load-error__copy"><strong>Examination overview unavailable</strong><p>Live examination information could not be loaded. No summary values or operations have been inferred.</p></div>
          <button type="button" className="uem-load-error__retry" onClick={reload} disabled={loading}>{loading ? 'Retrying…' : 'Retry'}</button>
        </div> : <>
          <div className="uem-overview-metrics">
            {examinationSummary.map(item => <article className="uem-overview-metric" key={item.label}><span>{item.label}</span><strong>{item.value}</strong></article>)}
          </div>
          <div className="uem-overview-grid">
            <section className="uem-overview-card">
              <header><div><h2>Upcoming examinations</h2><p>Saved examination cycles that have not started.</p></div>{!hideWorkspaceTabs && <button type="button" className="uem-secondary" onClick={() => setWorkspaceTab('examinations')}>View examinations</button>}</header>
              {loading ? <p className="uem-overview-empty" role="status">Loading examinations…</p> : exams.filter(exam => isActiveExam(exam) && dateOnly(exam.startDate) > today).length ? <div className="uem-overview-records">{exams.filter(exam => isActiveExam(exam) && dateOnly(exam.startDate) > today).sort((a,b) => String(dateOnly(a.startDate)).localeCompare(String(dateOnly(b.startDate)))).slice(0,5).map(exam => <button type="button" key={exam.examId} onClick={() => setViewingExam(exam)}><div><strong>{exam.examName}</strong><span>{exam.examCode || 'No exam code'}</span></div><time>{formatWorkspaceDate(dateOnly(exam.startDate))}</time></button>)}</div> : <p className="uem-overview-empty">No upcoming examinations are available from the live records.</p>}
            </section>
            {!hideWorkspaceTabs && <section className="uem-overview-card">
              <header><div><h2>Quick actions</h2><p>Navigate to supported examination operations.</p></div></header>
              <div className="uem-overview-actions">
                <button type="button" onClick={() => { setWorkspaceTab('examinations'); openNewExam() }} disabled={!canCreate && !preview}><FiPlus aria-hidden="true" /><span><strong>Create examination</strong><small>Open the examination management form</small></span></button>
                <button type="button" onClick={() => setWorkspaceTab('schedule')}><FiCalendar aria-hidden="true" /><span><strong>Schedule review</strong><small>View saved subject sessions</small></span></button>
                <button type="button" onClick={() => setWorkspaceTab('halls')}><FiMapPin aria-hidden="true" /><span><strong>Hall allocations</strong><small>Review venue assignments</small></span></button>
                <button type="button" onClick={() => setWorkspaceTab('seating')}><FiUsers aria-hidden="true" /><span><strong>Seating validation</strong><small>Check returned roster and capacity</small></span></button>
              </div>
            </section>}
          </div>
        </>}
      </section>}
      {workspaceTab === 'schedule' && <section className="uem-operations-panel" id="uem-panel-schedule" role="tabpanel" aria-labelledby={!hideWorkspaceTabs ? 'uem-tab-schedule' : undefined} aria-label={hideWorkspaceTabs ? 'Schedule board' : undefined}>
        <header className="uem-operations-heading">
          <div><h2>Schedule &amp; calendar</h2><p>Browse saved subject sessions for the selected examination period.</p></div>
          <div className="uem-operations-date-nav">
            <button type="button" aria-label={schedulePeriod === 'day' ? 'Previous day' : 'Previous week'} onClick={() => setScheduleDate(value => addDays(value, schedulePeriod === 'day' ? -1 : -7))}><FiChevronLeft /></button>
            <strong>{schedulePeriod === 'day' ? formatWorkspaceDate(scheduleDate) : `${formatWorkspaceDate(scheduleRangeStart)} – ${formatWorkspaceDate(scheduleRangeEnd)}`}</strong>
            <button type="button" aria-label={schedulePeriod === 'day' ? 'Next day' : 'Next week'} onClick={() => setScheduleDate(value => addDays(value, schedulePeriod === 'day' ? 1 : 7))}><FiChevronRight /></button>
            <button type="button" className="uem-secondary" onClick={() => { setScheduleDate(day()); setSchedulePeriod('week') }}>Today</button>
          </div>
        </header>
        <div className="uem-operations-controls">
          <label className="uem-search"><FiSearch aria-hidden="true" /><input aria-label="Search scheduled sessions" placeholder="Search exam, subject, faculty or hall" value={scheduleQuery} onChange={event => setScheduleQuery(event.target.value)} /></label>
          <label>Schedule date<input aria-label="Schedule date" type="date" value={scheduleDate} onChange={event => event.target.value && setScheduleDate(event.target.value)} /></label>
          <label>Examination<select aria-label="Filter schedule by examination" value={scheduleExamFilter} onChange={event => setScheduleExamFilter(event.target.value)}><option value="all">All examinations</option>{exams.map(exam => <option key={exam.examId} value={exam.examId}>{exam.examName}</option>)}</select></label>
          <label>Status<select aria-label="Filter schedule by status" value={scheduleStatusFilter} onChange={event => setScheduleStatusFilter(event.target.value)}><option value="all">All statuses</option>{scheduleStatusOptions.map(status => <option key={status} value={status}>{status}</option>)}</select></label>
          <label>Hall<select aria-label="Filter schedule by hall" value={scheduleHallFilter} onChange={event => setScheduleHallFilter(event.target.value)}><option value="all">All halls</option>{scheduleHallOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <button type="button" className="uem-secondary" onClick={() => { setScheduleDate(day()); setSchedulePeriod('week'); setScheduleQuery(''); setScheduleExamFilter('all'); setScheduleStatusFilter('all'); setScheduleHallFilter('all') }}>Clear filters</button>
        </div>
        <div className="uem-schedule-view-controls">
          <div role="group" aria-label="Schedule period">
            <button type="button" aria-pressed={schedulePeriod === 'day'} className={schedulePeriod === 'day' ? 'is-active' : ''} onClick={() => setSchedulePeriod('day')}>Day view</button>
            <button type="button" aria-pressed={schedulePeriod === 'week'} className={schedulePeriod === 'week' ? 'is-active' : ''} onClick={() => setSchedulePeriod('week')}>Week view</button>
          </div>
          <div role="group" aria-label="Schedule presentation">
            <button type="button" aria-pressed={schedulePresentation === 'calendar'} className={schedulePresentation === 'calendar' ? 'is-active' : ''} onClick={() => setSchedulePresentation('calendar')}>Calendar</button>
            <button type="button" aria-pressed={schedulePresentation === 'list'} className={schedulePresentation === 'list' ? 'is-active' : ''} onClick={() => setSchedulePresentation('list')}>List</button>
          </div>
          <span>{loading ? 'Loading schedule data…' : loadError || schedulesDataUnavailable ? 'Schedule data unavailable' : `${filteredScheduleRecords.length} scheduled session(s)`}</span>
        </div>
        {loadError || schedulesDataUnavailable ? <div className="uem-operations-state" role="alert">
          <FiAlertCircle aria-hidden="true" /><div><strong>Schedule data unavailable</strong><p>Saved subject timetables could not be loaded. No calendar entries are being substituted.</p></div>
          <button type="button" className="uem-secondary" onClick={reload} disabled={loading}>Retry schedule data</button>
        </div> : loading ? <p className="uem-operations-state" role="status">Loading saved schedule data…</p>
          : !filteredScheduleRecords.length ? <div className="uem-empty"><span className="uem-empty-icon"><FiCalendar /></span><strong>No scheduled sessions in this period</strong><span>Choose another date, examination, or filter to see saved sessions.</span></div>
            : schedulePresentation === 'calendar' ? <div className={`uem-calendar-grid ${schedulePeriod === 'day' ? 'is-day' : ''}`} aria-label={`${schedulePeriod} examination calendar`}>
              {scheduleDates.map(date => {
                const rows = filteredScheduleRecords.filter(row => row.examDate === date)
                return <article className={`uem-calendar-day ${date === scheduleDate ? 'is-selected' : ''}`} key={date}>
                  <header><button type="button" onClick={() => { setScheduleDate(date); setSchedulePeriod('day') }}><strong>{formatWorkspaceDate(date)}</strong><span>{rows.length} session(s)</span></button></header>
                  <div className="uem-calendar-events">{rows.length ? rows.map(row => {
                    const exam = exams.find(item => String(item.examId) === String(row.examId))
                    return <button type="button" className="uem-calendar-event" key={row.scheduleId} disabled={!exam} title={exam ? 'Open examination details' : 'Examination details unavailable'} onClick={() => exam && setViewingExam(exam)}>
                      <time>{row.startTime || 'Time unavailable'}{row.endTime ? `–${row.endTime}` : ''}</time>
                      <strong>{row.subjectName || row.subjectCode || 'Scheduled subject'}</strong>
                      <span>{row.examName}{row.roomName ? ` · ${row.roomName}` : ''}</span>
                    </button>
                  }) : <p>No sessions</p>}</div>
                </article>
              })}
            </div> : <div className="uem-table-wrap uem-operations-table-wrap"><table>
              <thead><tr><th>Examination</th><th>Subject</th><th>Section</th><th>Date</th><th>Time</th><th>Hall</th><th>Faculty</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{filteredScheduleRecords.map(row => {
                const exam = exams.find(item => String(item.examId) === String(row.examId))
                return <tr key={row.scheduleId}><td>{row.examName}</td><td>{row.subjectName || row.subjectCode || '—'}</td><td>{row.sectionName || '—'}</td><td>{formatWorkspaceDate(row.examDate)}</td><td>{row.startTime || '—'}–{row.endTime || '—'}</td><td>{row.roomName || '—'}</td><td>{row.facultyName || '—'}</td><td>{row.status || '—'}</td><td><button type="button" className="uem-secondary" disabled={!exam} onClick={() => exam && setViewingExam(exam)}>View</button></td></tr>
              })}</tbody>
            </table></div>}
      </section>}
      {workspaceTab === 'halls' && <section className="uem-operations-panel" id="uem-panel-halls" role="tabpanel" aria-labelledby={!hideWorkspaceTabs ? 'uem-tab-halls' : undefined} aria-label={hideWorkspaceTabs ? 'Hall management' : undefined}>
        <header className="uem-operations-heading">
          <div><h2>Hall allocations</h2><p>Review saved hall allocations and open an examination to manage them.</p></div>
          <label className="uem-search"><FiSearch aria-hidden="true" /><input aria-label="Search hall allocations" placeholder="Search exam, subject, hall or invigilator" value={hallSearch} onChange={event => setHallSearch(event.target.value)} /></label>
        </header>
        {loadError || allocationDataUnavailable ? <div className="uem-operations-state" role="alert">
          <FiAlertCircle aria-hidden="true" /><div><strong>Hall allocation data unavailable</strong><p>Existing allocations could not be loaded. Conflict checks and allocation actions remain unavailable until the data can be retrieved.</p></div>
          <button type="button" className="uem-secondary" onClick={reload} disabled={loading}>Retry allocation data</button>
        </div> : loading ? <p className="uem-operations-state" role="status">Loading saved hall allocations…</p>
          : !filteredAllocationRecords.length ? <div className="uem-empty"><span className="uem-empty-icon"><FiMapPin /></span><strong>{hallSearch ? 'No matching hall allocations' : 'No hall allocations available'}</strong><span>Saved allocations will appear here when the examination service returns them.</span></div>
            : <div className="uem-table-wrap uem-operations-table-wrap"><table>
              <thead><tr><th>Examination</th><th>Subject</th><th>Date</th><th>Time</th><th>Hall</th><th>Capacity</th><th>Students</th><th>Invigilator</th><th>Actions</th></tr></thead>
              <tbody>{filteredAllocationRecords.map(row => {
                const capacity = Number(row.classroomCapacity)
                const hasCapacity = Number.isInteger(capacity) && capacity > 0
                const rawStudents = row.allocatedStudents ?? row.studentCount
                const hasStudentCount = rawStudents !== null && rawStudents !== undefined && rawStudents !== '' && Number.isInteger(Number(rawStudents)) && Number(rawStudents) >= 0
                const students = hasStudentCount ? Number(rawStudents) : null
                const allocationStatus = !hasCapacity ? 'Capacity unavailable' : !hasStudentCount ? 'Count unavailable' : students > capacity ? 'Over capacity' : 'Within capacity'
                return <tr key={roomAllocationRecordId(row) ?? `${row.examScheduleId}:${row.classroomId}`}>
                  <td>{row.exam?.examName || 'Examination details unavailable'}</td><td>{row.schedule?.subjectName || '—'}</td><td>{formatWorkspaceDate(row.examDate)}</td><td>{row.startTime || '—'}–{row.endTime || '—'}</td><td>{row.roomName || '—'}</td><td>{hasCapacity ? capacity : 'Unavailable'}</td><td>{students ?? 'Unavailable'}</td><td>{row.invigilatorName || '—'}</td>
                  <td><span className={`uem-status ${allocationStatus === 'Over capacity' ? 'uem-status--draft' : ''}`}>{allocationStatus}</span>
                    <button type="button" className="uem-secondary" disabled={!canEdit || !row.exam} onClick={() => {
                      setRoomExam(row.exam)
                      editAllocation(row)
                    }}>Manage</button>
                  </td>
                </tr>
              })}</tbody>
            </table></div>}
      </section>}
      {workspaceTab === 'seating' && <section className="uem-operations-panel" id="uem-panel-seating" role="tabpanel" aria-labelledby={!hideWorkspaceTabs ? 'uem-tab-seating' : undefined} aria-label={hideWorkspaceTabs ? 'Seating plans' : undefined}>
        <header className="uem-operations-heading"><div><h2>Student seating validation</h2><p>Validate seat counts against the actual section roster and returned hall capacity.</p></div></header>
        <div className="uem-seating-top-grid">
          <div className="uem-seating-controls">
            <label>Scheduled subject<select aria-label="Select subject for seating validation" value={seatingScheduleId} onChange={event => setSeatingScheduleId(event.target.value)} disabled={loading || !scheduleRecords.length}>
              <option value="">{scheduleRecords.length ? 'Select scheduled subject' : 'No scheduled subjects available'}</option>
              {scheduleRecords.map(row => <option key={row.scheduleId} value={row.scheduleId}>{row.examName} · {row.subjectName || row.subjectCode || 'Subject'} · {formatWorkspaceDate(row.examDate)}</option>)}
            </select></label>
            {selectedSeatingSchedule && <div className="uem-seating-control-details"><p>{selectedSeatingSchedule.sectionName || `Section ${selectedSeatingSchedule.sectionId || 'not linked'}`} · {formatWorkspaceDate(selectedSeatingSchedule.examDate)} · {selectedSeatingSchedule.startTime || 'Time unavailable'}</p><button type="button" className="uem-primary" disabled={!canEdit} onClick={() => { const exam = exams.find(item => String(item.examId ?? item.id) === String(selectedSeatingSchedule.examId)); if (!exam) return; setRoomExam(exam); setEditingAllocation(null); setRoomError(''); setRoomNotice(''); setRoomForm({ ...emptyRoomForm(), scheduleId: String(selectedSeatingSchedule.scheduleId ?? selectedSeatingSchedule.examScheduleId) }) }}>Create / manage seating allocation</button></div>}
          </div>
          <section className="uem-seating-allocation-panel" aria-labelledby="uem-seating-allocation-heading">
            <header><h3 id="uem-seating-allocation-heading">Allocated Rooms</h3><span>{selectedSeatingSchedule ? `${seatingAllocationRecords.length} ${seatingAllocationRecords.length === 1 ? 'room' : 'rooms'}` : 'Select a subject'}</span></header>
            {!selectedSeatingSchedule ? <p className="uem-seating-allocation-empty">Select a scheduled subject to view its room allocations.</p>
              : allocationDataUnavailable ? <p className="uem-seating-allocation-empty" role="status">Room allocation data is unavailable. Retry the data load to view saved rooms.</p>
                : seatingAllocationRecords.length ? <ul className="uem-seating-allocation-list">{seatingAllocationRecords.map(allocation => {
                  const roomName = allocation.roomNumber ? `${allocation.roomNumber} · ` : ''
                  const roomLabel = allocation.classroomName || allocation.roomName || 'Room details unavailable'
                  return <li key={roomAllocationRecordId(allocation) ?? `${allocation.examScheduleId}:${allocation.classroomId}`}>
                    <div className="uem-seating-allocation-details">
                      <strong>{roomName}{roomLabel}</strong>
                      <span>{[allocation.buildingName, `Capacity ${allocation.classroomCapacity ?? 'unavailable'}`, `Students ${allocation.allocatedStudents ?? 'unavailable'}`].join(' · ')}</span>
                      <span>{allocation.seatStartNumber == null || allocation.seatEndNumber == null ? 'Seat range not set' : `Seats ${allocation.seatStartNumber}–${allocation.seatEndNumber}`}{allocation.invigilatorName ? ` · Invigilator ${allocation.invigilatorName}` : ''}</span>
                    </div>
                    <div className="uem-seating-allocation-actions">
                      <button type="button" aria-label={`Edit ${allocationRoomName(allocation)} allocation`} onClick={() => { if (!allocation.exam) return; setRoomExam(allocation.exam); editAllocation(allocation) }} disabled={!canEdit || !allocation.exam}>Edit</button>
                      <button type="button" aria-label={`Remove ${allocationRoomName(allocation)} allocation`} onClick={() => { if (!allocation.exam) return; setRoomExam(allocation.exam); removeAllocation(allocation) }} disabled={!canEdit || !allocation.exam}>Remove</button>
                    </div>
                  </li>
                })}</ul>
                  : <p className="uem-seating-allocation-empty">No rooms allocated for this scheduled subject yet.</p>}
          </section>
        </div>
        {loadError || schedulesDataUnavailable || allocationDataUnavailable ? <div className="uem-operations-state" role="alert">
          <FiAlertCircle aria-hidden="true" /><div><strong>Seating validation unavailable</strong><p>Examination, schedule, or allocation data could not be loaded; no seat counts are inferred.</p></div>
          <button type="button" className="uem-secondary" onClick={reload} disabled={loading}>Retry data</button>
        </div> : !selectedSeatingSchedule ? <div className="uem-empty"><span className="uem-empty-icon"><FiUsers /></span><strong>Select a saved subject schedule</strong><span>Student and allocation checks require an actual scheduled subject.</span></div>
          : !selectedSeatingSchedule.sectionId ? <div className="uem-operations-state" role="status"><FiAlertCircle aria-hidden="true" /><div><strong>Student-level validation unavailable</strong><p>This schedule has no linked section, so an assigned student roster cannot be loaded.</p></div></div>
            : activeRoster.state === 'loading' ? <p className="uem-operations-state" role="status">Loading assigned students…</p>
              : activeRoster.state === 'error' ? <div className="uem-operations-state" role="alert"><FiAlertCircle aria-hidden="true" /><div><strong>Student roster unavailable</strong><p>{activeRoster.error}</p></div><button type="button" className="uem-secondary" onClick={() => setStudentRosterRevision(value => value + 1)}>Retry student roster</button></div>
                : activeRoster.state !== 'ready' ? <p className="uem-operations-state" role="status">Loading student assignment data…</p>
                  : <div className="uem-seating-content">
                    <dl className="uem-seating-summary">
                      <div><dt>Students assigned to section</dt><dd>{activeRoster.rows.length}</dd></div>
                      <div><dt>Students counted in hall allocations</dt><dd>{allocatedStudentCount ?? 'Unavailable'}</dd></div>
                      <div><dt>Students not yet allocated</dt><dd>{remainingStudentCount ?? 'Unavailable'}</dd></div>
                    </dl>
                    {!activeRoster.rows.length && <p className="uem-note" role="status">No students are currently assigned to this section; a seating allocation cannot be created.</p>}
                    <div className="uem-table-wrap uem-operations-table-wrap"><table>
                      <thead><tr><th>Hall</th><th>Capacity</th><th>Students allocated</th><th>Seat range</th><th>Capacity check</th></tr></thead>
                      <tbody>{allocatedForRosterSchedule.map(row => {
                        const hall = lookups.classrooms.find(item => String(item.classroomId ?? item.id) === String(row.classroomId ?? row.roomId))
                        const rawCapacity = row.classroomCapacity ?? row.roomCapacity ?? row.capacity ?? hall?.capacity ?? hall?.roomCapacity
                        const capacity = Number(rawCapacity)
                        const hasCapacity = rawCapacity !== null && rawCapacity !== undefined && rawCapacity !== '' && Number.isInteger(capacity) && capacity > 0
                        const rawStudents = row.allocatedStudents ?? row.studentCount
                        const hasStudentCount = rawStudents !== null && rawStudents !== undefined && rawStudents !== '' && Number.isInteger(Number(rawStudents)) && Number(rawStudents) >= 0
                        const students = hasStudentCount ? Number(rawStudents) : null
                        const label = !hasCapacity ? 'Capacity unavailable' : !hasStudentCount ? 'Count unavailable' : students > capacity ? 'Over capacity' : 'Within capacity'
                        return <tr key={roomAllocationRecordId(row) ?? `${row.examScheduleId}:${row.classroomId}`}>
                          <td>{row.classroomName || row.roomName || hall?.roomName || hall?.classroomName || hall?.name || 'Hall details unavailable'}</td>
                          <td>{hasCapacity ? capacity : 'Unavailable'}</td><td>{students ?? 'Unavailable'}</td><td>{row.seatStartNumber == null || row.seatEndNumber == null ? 'Not set' : `${row.seatStartNumber}-${row.seatEndNumber}`}</td>
                          <td><span className={`uem-status ${label === 'Over capacity' ? 'uem-status--draft' : ''}`}>{label}</span></td>
                        </tr>
                      })}{!allocatedForRosterSchedule.length && <tr><td colSpan="5" className="uem-empty">No saved hall allocation for this scheduled subject.</td></tr>}</tbody>
                    </table></div>
                    <p className="uem-note">Numbered seat ranges can be saved with each hall allocation. The current API does not store a named student-to-seat map.</p>
                  </div>}
      </section>}
    {showExamForm && <ViewDialog title={editingExam ? 'Edit Examination' : 'Create Examination'} subtitle="Enter examination information and schedule its subjects." onClose={() => { if (!saving && !confirmCreate) setShowExamForm(false) }} showExport={false} busy={saving} maxWidth="860px" className="uem-exam-dialog" footerContent={<><button type="button" className="erp-btn erp-btn--secondary" onClick={() => { setConfirmCreate(false); setShowExamForm(false) }} disabled={saving}>Cancel</button><button type="button" className="erp-btn erp-btn--secondary" disabled={saving || !(editingExam ? canEdit : canCreate)} onClick={event => saveExam(event, false)}>Save as Draft</button><button type="submit" form="uem-exam-form" className="erp-btn erp-btn--primary" disabled={saving || !(editingExam ? canEdit : canCreate)}>{editingExam ? 'Save Changes' : 'Create Examination'}</button></>}>
    <form id="uem-exam-form" className="uem-exam-form" noValidate onSubmit={openCreateConfirmation}>
      <section className="uem-form-section">
        <div className="uem-form-section__heading"><div><h2>Examination Information</h2><p>Set the examination identity and academic context.</p></div></div>
        <div className="uem-grid">
          <label className="uem-field"><span>Examination Name <b>*</b></span><input required aria-invalid={Boolean(fieldErrors.examName)} aria-describedby={fieldErrors.examName ? 'uem-error-examName' : undefined} value={draft.examName} onChange={e => setDetail('examName', e.target.value)} placeholder="Enter examination name" />{fieldErrors.examName && <small id="uem-error-examName" className="uem-field-error" role="alert">{fieldErrors.examName}</small>}</label>
          <label className="uem-field"><span>Examination Code <b>*</b></span><input required aria-invalid={Boolean(fieldErrors.examCode)} aria-describedby={fieldErrors.examCode ? 'uem-error-examCode' : undefined} value={draft.examCode} onChange={e => setDetail('examCode', e.target.value)} placeholder="Auto-generated code" />{fieldErrors.examCode && <small id="uem-error-examCode" className="uem-field-error" role="alert">{fieldErrors.examCode}</small>}</label>
          <label className="uem-field"><span>Academic Year <b>*</b></span><select required aria-invalid={Boolean(fieldErrors.academicYearId)} aria-describedby={fieldErrors.academicYearId ? 'uem-error-academicYearId' : undefined} value={draft.academicYearId} onChange={e => setDetail('academicYearId', e.target.value)}>{!draft.academicYearId && <option value="">{academic.loading ? 'Loading academic year…' : 'Select academic year'}</option>}{(editingExam
            ? lookups.academicYears.filter(row => String(row.id) === String(draft.academicYearId))
            : [activeFormAcademicYear || (demoMode ? lookups.academicYears.find(row => String(row.id) === '2026') : null)].filter(Boolean)
          ).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select>{fieldErrors.academicYearId && <small id="uem-error-academicYearId" className="uem-field-error" role="alert">{fieldErrors.academicYearId}</small>}</label>
          <label className="uem-field"><span>Examination Type <b>*</b></span><select required aria-invalid={Boolean(fieldErrors.examTypeId)} aria-describedby={fieldErrors.examTypeId ? 'uem-error-examTypeId' : undefined} value={draft.examTypeId} onChange={e => setDetail('examTypeId', e.target.value)}><option value="">Select examination type</option>{examTypeOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{fieldErrors.examTypeId && <small id="uem-error-examTypeId" className="uem-field-error" role="alert">{fieldErrors.examTypeId}</small>}</label>
          {draft.examTypeId === '__others__' && <label className="uem-field"><span>Custom Examination Type <b>*</b></span><input required aria-invalid={Boolean(fieldErrors.customExamTypeName)} aria-describedby={fieldErrors.customExamTypeName ? 'uem-error-customExamTypeName' : undefined} placeholder="Enter new examination type" value={draft.customExamTypeName || ''} onChange={e => setDetail('customExamTypeName', e.target.value)} />{fieldErrors.customExamTypeName && <small id="uem-error-customExamTypeName" className="uem-field-error" role="alert">{fieldErrors.customExamTypeName}</small>}</label>}
        </div>
      </section>
      <section className="uem-form-section">
        <div className="uem-form-section__heading"><div><h2>Academic Information</h2><p>Select a course first, then choose its department, year, semester and section.</p></div></div>
        <div className="uem-grid">
          <label className="uem-field"><span>Course <b>*</b></span><select required aria-invalid={Boolean(fieldErrors.courseId)} aria-describedby={fieldErrors.courseId ? 'uem-error-courseId' : undefined} value={draft.courseId} onChange={e => setDetail('courseId', e.target.value)}><option value="">{loading && !lookups.courses.length ? 'Loading courses…' : lookups.courses.length ? 'Select course' : 'No courses available'}</option>{lookups.courses.map(row => <option key={row.id ?? row.courseId} value={row.id ?? row.courseId}>{row.name || row.courseName}</option>)}</select>{fieldErrors.courseId && <small id="uem-error-courseId" className="uem-field-error" role="alert">{fieldErrors.courseId}</small>}</label>
          <label className="uem-field"><span>Deb partment <b>*</b></span><select required disabled={!draft.courseId} aria-invalid={Boolean(fieldErrors.branchId)} aria-describedby={fieldErrors.branchId ? 'uem-error-branchId' : undefined} value={draft.branchId} onChange={e => setDetail('branchId', e.target.value)}><option value="">{!draft.courseId ? 'Select course first' : filteredBranches.length ? 'Select department' : 'No departments available for this course'}</option>{draft.courseId && filteredBranches.map(row => <option key={row.id ?? row.branchId} value={row.id ?? row.branchId}>{row.name || row.branchName}</option>)}</select>{fieldErrors.branchId && <small id="uem-error-branchId" className="uem-field-error" role="alert">{fieldErrors.branchId}</small>}</label>
          <label className="uem-field"><span>Year</span><select disabled={!hasDepartment || !durationYears} value={selectedStudyYear} onChange={e => setDetail('year', e.target.value)}><option value="">{yearPlaceholder}</option>{hasDepartment && Array.from({ length: durationYears }, (_, index) => {
            const year = index + 1
            return <option key={year} value={year}>{studyYearLabel(year)}</option>
          })}</select></label>
          <label className="uem-field"><span>Semester <b>*</b></span><select required disabled={!hasDepartment} aria-invalid={Boolean(fieldErrors.semesterId)} aria-describedby={fieldErrors.semesterId ? 'uem-error-semesterId' : undefined} value={draft.semesterId} onChange={e => setDetail('semesterId', e.target.value)}><option value="">{!draft.courseId ? 'Select course first' : !hasDepartment ? 'Select department first' : scopedSemesters.length ? 'Select semester' : 'No semesters configured'}</option>{scopedSemesters.map(row => <option key={row.id ?? row.semesterId} value={row.id ?? row.semesterId}>{row.name || row.semesterName || `Semester ${row.semesterNumber}`}</option>)}</select>{fieldErrors.semesterId && <small id="uem-error-semesterId" className="uem-field-error" role="alert">{fieldErrors.semesterId}</small>}{!scopedSemesters.length && draft.courseId && draft.branchId && <small className="uem-field-hint" role="status">{relatedLoadErrors.includes('Semester records') ? 'Saved semester records could not be loaded. Retry or check Academic Setup.' : 'No saved semesters are configured for this course and academic year. Ask an administrator to add them.'}</small>}</label>
          <label className="uem-field"><span>Section</span><select disabled={!draft.semesterId || sectionLookup?.scope !== sectionScope || Boolean(sectionLookup?.error)} value={draft.sectionId} onChange={e => setDetail('sectionId', e.target.value)}><option value="">{!draft.courseId ? 'Select course first' : !hasDepartment ? 'Select department first' : !draft.semesterId ? 'Select semester first' : sectionLookup?.scope !== sectionScope ? 'Loading sections…' : sectionLookup.error ? 'Unable to load sections' : filteredSections.length ? 'Select section' : 'No sections available'}</option>{filteredSections.map(row => <option key={row.id ?? row.sectionId} value={row.id ?? row.sectionId}>{row.displayName}</option>)}</select>{sectionLookup?.scope === sectionScope && sectionLookup.error && <small className="uem-field-error" role="alert">{sectionLookup.error}</small>}</label>
        </div>
      </section>
      <section className="uem-form-section">
        <div className="uem-form-section__heading"><div><h2>Examination Schedule</h2><p>Define the overall examination date range.</p></div></div>
        <div className="uem-grid uem-grid--schedule">
          <label className="uem-field"><span>Examination Start Date <b>*</b></span><input required type="date" aria-invalid={Boolean(fieldErrors.startDate)} aria-describedby={fieldErrors.startDate ? 'uem-error-startDate' : undefined} value={draft.startDate} onChange={e => setDetail('startDate', e.target.value)} />{fieldErrors.startDate && <small id="uem-error-startDate" className="uem-field-error" role="alert">{fieldErrors.startDate}</small>}</label>
          <label className="uem-field"><span>Examination End Date <b>*</b></span><input required type="date" min={draft.startDate || undefined} aria-invalid={Boolean(fieldErrors.endDate)} aria-describedby={fieldErrors.endDate ? 'uem-error-endDate' : undefined} value={draft.endDate} onChange={e => setDetail('endDate', e.target.value)} />{fieldErrors.endDate && <small id="uem-error-endDate" className="uem-field-error" role="alert">{fieldErrors.endDate}</small>}</label>
          <label className="uem-field uem-field--wide"><span>Examination Description</span><textarea maxLength={500} aria-invalid={Boolean(fieldErrors.description)} aria-describedby={fieldErrors.description ? 'uem-error-description' : undefined} value={draft.description || ''} onChange={e => setDetail('description', e.target.value)} placeholder="Add a description for this examination" />{fieldErrors.description && <small id="uem-error-description" className="uem-field-error" role="alert">{fieldErrors.description}</small>}</label>
        </div>
      </section>
      <section className="uem-subject-section">
        <div className="uem-section-heading"><div className="uem-form-section__heading"><div><h2>Allocate Subjects &amp; Set Timetable</h2><p>Add subjects with an individual exam date and time.</p></div></div><button className="erp-btn erp-btn--secondary" type="button" onClick={() => openSubject()} disabled={!canLoadSubjects}><FiPlus aria-hidden="true" />Add Subject</button></div>
        {fieldErrors.subjects && <p className="uem-field-error uem-subject-error" role="alert">{fieldErrors.subjects}</p>}
        <div className="uem-table-wrap uem-subject-table-wrap"><table><thead><tr><th>Subject</th><th>Code</th><th>Faculty</th><th>Instructions</th><th>Max Marks</th><th>Pass Marks</th><th>Exam Date</th><th>Time</th><th>Duration</th><th>Actions</th></tr></thead><tbody>{subjects.map((row, index) => <Fragment key={row.key}><tr className={fieldErrors[`subject.${index}`] ? 'uem-invalid-row' : ''}><td data-label="Subject">{row.subjectName}</td><td data-label="Code">{row.subjectCode}</td><td data-label="Faculty">{row.faculty || '—'}</td><td data-label="Instructions">{row.instructions || '—'}</td><td data-label="Max Marks">{row.maximumMarks}</td><td data-label="Pass Marks">{row.passingMarks}</td><td data-label="Exam Date">{dateOnly(row.examDate)}</td><td data-label="Time">{row.startTime}–{row.endTime}</td><td data-label="Duration">{row.duration} min</td><td data-label="Actions"><div className="uem-row-actions"><button className="uem-icon-button" type="button" title="Edit subject" aria-label="Edit subject" onClick={() => openSubject(row)}><FiEdit2 /></button><button className="uem-icon-button uem-icon-button--danger" type="button" title="Remove subject" aria-label="Remove subject" onClick={() => removeSubject(row)}><FiTrash2 /></button></div></td></tr>{fieldErrors[`subject.${index}`] && <tr><td colSpan="10" className="uem-field-error uem-subject-row-error" role="alert">{fieldErrors[`subject.${index}`]}</td></tr>}</Fragment>)}{!subjects.length && <tr><td colSpan="10" className="uem-empty"><span className="uem-empty-icon"><FiBookOpen /></span><strong>No subjects added yet</strong><span>Add subjects to build this examination’s timetable.</span></td></tr>}</tbody></table></div>
      </section>
      <div className="uem-form-reset-row"><button type="button" className="uem-text-button" onClick={resetForm} disabled={saving}>Reset all fields</button></div>
    </form>
    </ViewDialog>}
    {confirmCreate &&     <ViewDialog title={editingExam ? 'Confirm Examination Update' : 'Confirm Examination Creation'} icon={FiClipboard} subtitle="Review these details before saving the examination." onClose={() => { if (!savingRef.current) { setConfirmCreate(false); setConfirmError('') } }} showExport={false} busy={saving} maxWidth="620px" className="uem-confirm-dialog" footerContent={<><button className="uem-secondary" type="button" onClick={() => { setConfirmCreate(false); setConfirmError('') }} disabled={saving}>Cancel</button><button className="uem-primary" type="submit" form="uem-confirm-exam-form" disabled={saving || !(editingExam ? canEdit : canCreate)}>{saving ? 'Saving…' : editingExam ? 'Confirm & Save' : 'Confirm & Create'}</button></>}>
      <form id="uem-confirm-exam-form" className="uem-confirm-content" onSubmit={event => saveExam(event, editingExam ? isActiveExam(editingExam) : true)}>
        <p className="uem-confirm-message" id="uem-confirm-description">{editingExam ? 'Are you sure you want to save these examination changes?' : 'Are you sure you want to create this examination?'}</p>
        {confirmError && <p className="uem-alert" role="alert">{confirmError}</p>}
        <dl className="uem-confirm-summary" aria-describedby="uem-confirm-description">
          <div><dt>Examination Name</dt><dd>{draft.examName}</dd></div>
          <div><dt>Academic Year</dt><dd>{summaryAcademicYear?.name || '—'}</dd></div>
          <div><dt>Course / Branch</dt><dd>{selectedCourse?.name || selectedCourse?.courseName || '—'} / {summaryBranch?.name || summaryBranch?.branchName || '—'}</dd></div>
          <div><dt>Semester</dt><dd>{summarySemester?.name || summarySemester?.semesterName || '—'}</dd></div>
          <div><dt>Examination Type</dt><dd>{draft.examTypeId === '__others__' ? draft.customExamTypeName : summaryExamType || '—'}</dd></div>
          <div><dt>Examination Start Date</dt><dd>{draft.startDate || '—'}</dd></div>
          <div><dt>Examination End Date</dt><dd>{draft.endDate || '—'}</dd></div>
          <div><dt>Total Subjects Added</dt><dd>{subjects.length}</dd></div>
        </dl>
      </form>
    </ViewDialog>}
    {workspaceTab === 'examinations' && <section className="uem-directory-card uem-list" id="uem-panel-examinations" role="tabpanel" aria-labelledby={!hideWorkspaceTabs ? 'uem-tab-examinations' : undefined} aria-label={hideWorkspaceTabs ? 'Examinations' : undefined}>
      {demoMode && <p className="uem-demo-note" role="status">{DEMO_DATA_NOTE}</p>}
      <header className="uem-directory-header"><div><h2>All Examinations</h2><p>{loadError ? 'Records unavailable' : loading ? 'Loading examination records…' : `${filteredExams.length} records`}</p></div><div className="uem-directory-actions"><ExportMenu rows={filteredExams} columns={examExportColumns} title="Examinations" filename="examinations" loading={loading || Boolean(loadError)} /><button type="button" className="uem-primary uem-header-create" onClick={openNewExam} disabled={!canCreate && !preview}><FiPlus aria-hidden="true" />Create Examination</button></div></header>
      <FilterPanel className="uem-directory-filter-panel" active={appliedFilterCount > 0} activeCount={appliedFilterCount} hideClear search={<label className="uem-search"><FiSearch aria-hidden="true" /><input aria-label="Search examinations" placeholder="Search by name or examination code" value={query} onChange={e => setQuery(e.target.value)} /></label>} filters={<div className="uem-filter-fields">
        <label>Examination Type<select aria-label="Filter by exam type" value={filterDraft.examType} onChange={e => setFilterDraft(value => ({ ...value, examType: e.target.value }))}><option value="all">All examination types</option>{lookups.examTypes.map(type => <option key={type.examTypeId ?? type.id} value={type.examTypeId ?? type.id}>{type.name}</option>)}</select></label>
        <label>Academic Year<select aria-label="Filter by academic year" value={filterDraft.academicYear} onChange={e => setFilterDraft(value => ({ ...value, academicYear: e.target.value }))}><option value="all">All academic years</option>{lookups.academicYears.map(year => <option key={year.id ?? year.academicYearId} value={year.id ?? year.academicYearId}>{year.name || year.academicYearName}</option>)}</select></label>
        <label>Course / Program<select aria-label="Filter by course" value={filterDraft.course} onChange={e => setFilterDraft(value => ({ ...value, course: e.target.value, department: 'all', semester: 'all' }))}><option value="all">All courses</option>{lookups.courses.map(course => <option key={course.id ?? course.courseId} value={course.id ?? course.courseId}>{course.name || course.courseName}</option>)}</select></label>
        <label>Department<select aria-label="Filter by department" value={filterDraft.department} onChange={e => setFilterDraft(value => ({ ...value, department: e.target.value, semester: 'all' }))}><option value="all">All departments</option>{filterDepartments.map(branch => <option key={branch.id ?? branch.branchId} value={branch.id ?? branch.branchId}>{branch.name || branch.branchName}</option>)}</select></label>
        <label>Semester<select aria-label="Filter by semester" value={filterDraft.semester} onChange={e => setFilterDraft(value => ({ ...value, semester: e.target.value }))}><option value="all">All semesters</option>{filterSemesters.map(semester => <option key={semester.id ?? semester.semesterId} value={semester.id ?? semester.semesterId}>{semester.name || semester.semesterName}</option>)}</select></label>
        <label>Status<select aria-label="Filter by status" value={filterDraft.status} onChange={e => setFilterDraft(value => ({ ...value, status: e.target.value }))}><option value="all">All statuses</option><option value="active">Active</option><option value="scheduled">Scheduled</option><option value="draft">Draft</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="published">Published</option></select></label>
        <div className="uem-filter-actions"><button type="button" className="uem-primary" onClick={applyFilters}>Apply Filters</button><button type="button" className="uem-secondary" onClick={clearFilters}>Clear Filters</button></div>
      </div>} />
      {!loadError && relatedLoadErrors.length > 0 && <div className="uem-load-error" role="alert"><div><strong>Some examination information could not be loaded</strong><p>{relatedLoadErrors.join(', ')}. Saved examinations remain available; retry before editing these details.</p></div><button type="button" className="uem-load-error__retry" disabled={loading} onClick={reload}>Retry related information</button></div>}
      {loadError ? <>
      <div className="uem-load-error" role="alert"><FiAlertCircle className="uem-load-error__icon" aria-hidden="true" /><div className="uem-load-error__copy"><strong>Unable to load examinations</strong><p>We couldn't fetch examination records. Please try again.</p></div><button type="button" className="uem-load-error__retry" onClick={reload} disabled={loading}>{loading ? 'Retrying…' : 'Retry'}</button></div>
      <div className="uem-table-wrap uem-exam-table-wrap"><table><thead><tr><th>Exam Name / Code</th><th>Academic Year</th><th>Department</th><th>Course / Program</th><th>Semester</th><th>Examination Type</th><th>Subjects</th><th>Examination Period</th><th>Room Allocation</th><th>Status</th><th>Actions</th></tr></thead><tbody><tr><td colSpan="11" className="uem-empty"><span className="uem-empty-icon"><FiAlertCircle /></span><strong>Records unavailable</strong><span>Examination records will appear here when the service is available.</span></td></tr></tbody></table></div>
      </> : <>
      <div className="uem-table-wrap uem-exam-table-wrap"><table><thead><tr><th>Exam Name / Code</th><th>Academic Year</th><th>Department</th><th>Course / Program</th><th>Semester</th><th>Examination Type</th><th>Subjects</th><th>Examination Period</th><th>Room Allocation</th><th>Status</th><th>Actions</th></tr></thead><tbody>{loading ? <tr><td colSpan="11" className="uem-empty">Loading examinations…</td></tr> : visibleExams.map(exam => {
        const examSchedules = schedules.filter(row => String(row.examId) === String(exam.examId))
        const roomStatus = roomAllocationStatus(examSchedules, allocations,
          relatedLoadErrors.includes('Room allocations') || relatedLoadErrors.includes(timetableLabel(exam)))
        const statusLabel = examStatusLabel(exam)
        const academicYearName = exam.academicYear || lookups.academicYears.find(year => String(year.id ?? year.academicYearId) === String(exam.academicYearId))?.name || '—'
        const courseName = exam.courseName || lookups.courses.find(course => String(course.id ?? course.courseId) === String(exam.courseId))?.name || '—'
        const examTypeName = exam.examTypeName || lookups.examTypes.find(type => String(type.examTypeId ?? type.id) === String(exam.examTypeId))?.name || '—'
        return <tr key={exam.examId}><td data-label="Exam Name / Code" className="uem-exam-name-cell"><strong>{exam.examName}</strong><small>{exam.examCode}</small></td><td data-label="Academic Year">{academicYearName}</td><td data-label="Department">{exam.branchName || '—'}</td><td data-label="Course / Program">{courseName}</td><td data-label="Semester">{exam.semesterName || '—'}</td><td data-label="Examination Type">{examTypeName}</td><td data-label="Subjects"><span className="uem-count-chip">{examSchedules.length}</span></td><td data-label="Examination Period">{dateOnly(exam.startDate)} – {dateOnly(exam.endDate)}</td><td data-label="Room Allocation"><span className={`uem-status ${roomStatus.toLowerCase().replaceAll(' ', '-')}`}>{roomStatus}</span></td><td data-label="Status"><span className={`uem-status ${['active', 'scheduled'].includes(statusLabel.toLowerCase()) ? 'uem-status--active' : statusLabel.toLowerCase() === 'draft' ? 'uem-status--draft' : ''}`}>{statusLabel}</span></td><td data-label="Actions"><div className="uem-row-actions"><button className="uem-icon-button" type="button" title="View examination" aria-label="View examination" onClick={() => setViewingExam(exam)}><FiEye /></button><button className="uem-icon-button" type="button" title="Edit examination and subject configuration" aria-label="Edit examination" onClick={() => openEditExam(exam)} disabled={!canEdit}><FiEdit2 /></button><button className="uem-icon-button uem-icon-button--allocate" type="button" title={!examSchedules.length ? 'Add and save a subject timetable before allocating rooms' : 'Allocate rooms'} aria-label="Allocate rooms" onClick={() => { setRoomExam(exam); setEditingAllocation(null); setRoomError(''); setRoomNotice(''); setRoomForm({ scheduleId: '', buildingId: '', classroomId: '', students: '', invigilatorFacultyId: '' }) }} disabled={!canEdit || !examSchedules.length}><FiMapPin /></button><button className="uem-icon-button uem-icon-button--danger" type="button" title="Delete examination" aria-label="Delete examination" onClick={() => deleteExam(exam)} disabled={!canDelete}><FiTrash2 /></button></div></td></tr>
      })}{!loading && !filteredExams.length && <tr><td colSpan="11" className="uem-empty"><span className="uem-empty-icon"><FiClipboard /></span><strong>No matching examinations</strong><span>Adjust your filters or create an examination.</span></td></tr>}</tbody></table></div>
      <div className="uem-pagination"><span>Showing {filteredExams.length ? (examPage - 1) * examPageSize + 1 : 0}–{Math.min(examPage * examPageSize, filteredExams.length)} of {filteredExams.length} examinations</span><div><button type="button" aria-label="Previous page" onClick={() => setExamPage(page => Math.max(1, page - 1))} disabled={examPage <= 1}><FiChevronLeft />Previous</button><span>Page <strong>{examPage}</strong> of <strong>{examPageCount}</strong></span><button type="button" aria-label="Next page" onClick={() => setExamPage(page => Math.min(examPageCount, page + 1))} disabled={examPage >= examPageCount}>Next<FiChevronRight /></button></div></div>
      </>}
    </section>}
    {editingSubject && <ViewDialog title="Subject & Timetable" subtitle="Set subject and session details" onClose={()=>setEditingSubject(null)} hideFooter showExport={false}><form className="uem-grid uem-subject-form" onSubmit={saveSubject}>
      <label>Subject Name<select required disabled={!filteredSubjects.length} value={editingSubject.subjectId} onChange={e=>{const found=filteredSubjects.find(row=>String(row.id ?? row.subjectId)===e.target.value);setEditingSubject(v=>({...v,subjectId:e.target.value,subjectName:found?.name,subjectCode:found?.code}))}}><option value="">{!currentSubjectLookup && canLoadSubjects ? "Loading subjects…" : filteredSubjects.length ? "Select subject" : "No subjects available"}</option>{filteredSubjects.map(row=><option key={row.id ?? row.subjectId} value={row.id ?? row.subjectId}>{row.name || row.subjectName}</option>)}</select></label>
      {currentSubjectLookup?.error && <p className="uem-alert" role="alert">{currentSubjectLookup.error}</p>}
      <label>Subject Code<input readOnly value={editingSubject.subjectCode || filteredSubjects.find(row=>String(row.id ?? row.subjectId)===String(editingSubject.subjectId))?.code || ''}/></label>
      <label>Faculty<ProjectSelect value={editingSubject.faculty} onChange={e=>setEditingSubject(v=>({...v,faculty:e.target.value}))}><option value="">Select faculty</option>{faculty.map(person => { const name = person.fullName || person.facultyName || person.name || ''; return <option key={person.facultyId ?? person.id} value={name}>{name}{person.employeeId || person.facultyCode ? ` · ${person.employeeId || person.facultyCode}` : ''}</option> })}</ProjectSelect></label>
      <label className="uem-field--wide">Instructions<textarea rows="3" maxLength="1000" value={editingSubject.instructions || ''} onChange={e=>setEditingSubject(v=>({...v,instructions:e.target.value}))} placeholder="Instructions for this subject examination"/></label>
      <label>Maximum Marks<input type="number" min="1" value={editingSubject.maximumMarks} onChange={e=>setEditingSubject(v=>({...v,maximumMarks:e.target.value}))}/></label>
      <label>Passing Marks<input type="number" min="0" max={editingSubject.maximumMarks} value={editingSubject.passingMarks} onChange={e=>setEditingSubject(v=>({...v,passingMarks:e.target.value}))}/></label>
      <label>Exam Date<input required type="date" min={draft.startDate} max={draft.endDate} value={editingSubject.examDate} onChange={e=>setEditingSubject(v=>({...v,examDate:e.target.value}))}/></label>
      <label>Start Time<input required type="time" value={timeOnly(editingSubject.startTime)} onChange={e=>setEditingSubject(v=>({...v,startTime:e.target.value}))}/></label><label>End Time<input required type="time" value={timeOnly(editingSubject.endTime)} onChange={e=>setEditingSubject(v=>({...v,endTime:e.target.value}))}/></label>
      <label>Duration (minutes)<input readOnly value={durationMinutes(editingSubject.startTime, editingSubject.endTime) || editingSubject.duration || ''}/></label>
      <footer><button className="uem-primary" type="submit" disabled={!filteredSubjects.length}>Save Subject</button></footer>
    </form></ViewDialog>}
    {roomExam && <ViewDialog title="Allocate Examination Rooms" subtitle={roomExam.examName} icon={FiMapPin} onClose={closeRoomAllocation} showExport={false} busy={roomSaving} maxWidth="720px" className="uem-room-dialog" footerContent={<>
      <button className="uem-secondary" type="button" onClick={closeRoomAllocation} disabled={roomSaving}>Close</button>
      <button className="uem-primary" type="submit" form="room-allocation-form" disabled={roomSaving || !roomListReady || !selectedRoom || !roomForm.students}>{roomSaving && !removingAllocation ? 'Saving…' : editingAllocation ? 'Update Allocation' : 'Allocate Room'}</button>
    </>}>
      <div className="uem-room-workspace">
        {roomError && !removingAllocation && <p className="uem-alert" role="alert">{roomError}</p>}
        {roomNotice && <p className="uem-success" role="status">{roomNotice}</p>}
        {!examSubjects.length && <p className="uem-alert" role="status">This examination has no saved subject timetable entries yet. Add subject schedules before allocating rooms.</p>}
        <form id="room-allocation-form" className="uem-grid uem-room-form" noValidate onSubmit={allocateRoom}>
          <label className="uem-room-field--subject">Select Subject<select required value={roomForm.scheduleId} onChange={e => setRoomForm(value => ({ ...value, scheduleId: e.target.value, classroomId: '' }))}><option value="">Select scheduled subject</option>{examSubjects.map(row => <option key={row.scheduleId ?? row.examScheduleId} value={row.scheduleId ?? row.examScheduleId}>{row.subjectName} ({row.subjectCode}) · {dateOnly(row.examDate)} · {row.startTime}–{row.endTime}</option>)}</select></label>
          <label>Exam Date<input readOnly value={dateOnly(selectedRoomSchedule?.examDate)}/></label>
          <label>Start Time<input readOnly value={selectedRoomSchedule?.startTime || ''}/></label><label>End Time<input readOnly value={selectedRoomSchedule?.endTime || ''}/></label>
          <label>Building<select value={roomForm.buildingId} onChange={e => setRoomForm(value => ({ ...value, buildingId: e.target.value, classroomId: '' }))} disabled={!roomForm.scheduleId}><option value="">All buildings</option>{roomBuildings.map(building => <option key={building} value={building}>{building}</option>)}</select></label>
          <label className="uem-room-field--room">Room / Hall<select ref={roomSelect} aria-label="Room / Hall" required value={roomForm.classroomId} onChange={e => setRoomForm(value => ({ ...value, classroomId: e.target.value }))} disabled={!roomForm.scheduleId}><option value="">{!roomForm.scheduleId ? 'Choose a scheduled subject first' : availableRooms.length ? 'Choose an available room' : 'No rooms available for this time'}</option>{availableRooms.map(room => <option key={room.classroomId} value={room.classroomId}>{room.roomNumber ? `${room.roomNumber} · ` : ''}{room.roomName} · capacity {room.capacity ?? 'not set'}</option>)}</select><small>{roomForm.scheduleId ? `${availableRooms.length} available room(s) for this session${roomForm.buildingId ? ' in this building' : ''}.` : 'Select a subject to load available rooms.'}</small></label>
          <label>Room Capacity<input readOnly value={roomAvailability.find(room => String(room.classroomId) === String(roomForm.classroomId))?.capacity ?? ''}/></label>
          <label>Number of Students<input required type="number" min="1" max={roomAvailability.find(room => String(room.classroomId) === String(roomForm.classroomId))?.capacity || undefined} value={roomForm.students} onChange={e => setRoomForm(value => ({ ...value, students: e.target.value }))}/></label>
          <label>Invigilator<select value={roomForm.invigilatorFacultyId} onChange={e => setRoomForm(value => ({ ...value, invigilatorFacultyId: e.target.value }))}><option value="">Select invigilator</option>{faculty.map(person => <option key={person.facultyId ?? person.id} value={person.facultyId ?? person.id}>{person.fullName || person.facultyName || person.name}{person.employeeId || person.facultyCode ? ` · ${person.employeeId || person.facultyCode}` : ''}</option>)}</select></label>
          <label>First seat number<input type="number" min="1" step="1" value={roomForm.seatStartNumber} onChange={e => setRoomForm(value => ({ ...value, seatStartNumber: e.target.value }))} placeholder="Optional" /></label>
          <label>Last seat number<input type="number" min={roomForm.seatStartNumber || 1} step="1" value={roomForm.seatEndNumber} onChange={e => setRoomForm(value => ({ ...value, seatEndNumber: e.target.value }))} placeholder="Optional" /><small>Both seat numbers must be entered; the range must match the student count.</small></label>
        </form>
        {selectedRoomSchedule && <div className="uem-room-status-list"><p>Allocated students for this subject: {allocatedStudentCount ?? 'unavailable'}. Room capacity and section roster counts are checked before submission.</p><p><strong>Occupied or unavailable:</strong> {occupiedRooms.length ? occupiedRooms.map(room => `${room.roomName} (${room.conflictExamName ? `${room.conflictExamName}, ${room.conflictStartTime}–${room.conflictEndTime}` : room.unavailableReason || room.roomStatus})`).join(' · ') : 'None for this session.'}</p></div>}
      </div>
    </ViewDialog>}
    {examToDelete && <ViewDialog title="Delete examination?" className="uem-delete-dialog uem-delete-exam-dialog" role="alertdialog"
      descriptionId="uem-delete-exam-description" initialFocusRef={keepExam} icon={FiTrash2} showExport={false} maxWidth="500px"
      busy={deletingExam} onClose={closeDeleteExam}
      footerContent={<>
        <button ref={keepExam} type="button" className="erp-btn erp-btn--secondary" disabled={deletingExam} onClick={closeDeleteExam}>Keep examination</button>
        <button type="button" className="erp-btn erp-btn--danger" disabled={deletingExam || !canDelete} onClick={deleteExam}>{deletingExam ? 'Deleting…' : 'Delete examination'}</button>
      </>}>
      <p id="uem-delete-exam-description">Deleting <strong>{examToDelete.exam.examName}</strong> removes it and its saved subject timetable and exam rules from active records.</p>
      <dl className="uem-confirm-summary">
        <div><dt>Examination code</dt><dd>{examToDelete.exam.examCode || '—'}</dd></div>
        <div><dt>Status</dt><dd>{examStatusLabel(examToDelete.exam)}</dd></div>
        <div><dt>Department</dt><dd>{examToDelete.exam.branchName || '—'}</dd></div>
        <div><dt>Semester</dt><dd>{examToDelete.exam.semesterName || '—'}</dd></div>
      </dl>
      {deletingExam && <p role="status">Deleting the examination. Please wait.</p>}
      {deletionError && <p className="uem-alert" role="alert">{deletionError}</p>}
    </ViewDialog>}
    {removingAllocation && <ViewDialog title="Remove room allocation?" className="uem-delete-dialog" role="alertdialog" descriptionId="uem-remove-allocation-description"
      initialFocusRef={keepAllocation} icon={FiAlertCircle} showExport={false} maxWidth="420px" busy={roomSaving} onClose={() => { setRemovingAllocation(null); setRoomError('') }}
      footerContent={<><button ref={keepAllocation} type="button" className="erp-btn erp-btn--secondary" disabled={roomSaving} onClick={() => { setRemovingAllocation(null); setRoomError('') }}>Keep allocation</button><button type="button" className="erp-btn erp-btn--danger" disabled={roomSaving} onClick={() => removeAllocation()}>{roomSaving ? 'Removing…' : 'Remove allocation'}</button></>}>
      <p id="uem-remove-allocation-description">This will release {allocationRoomName(removingAllocation)} for the scheduled session.</p>
      {roomError && <p className="uem-alert" role="alert">{roomError}</p>}
    </ViewDialog>}
    {viewingExam && <ViewDialog title={viewingExam.examName || 'Examination details'} subtitle={viewingExam.examCode || ''} icon={FiEye} onClose={() => setViewingExam(null)} showExport={false} maxWidth="780px" className="uem-view-dialog" footerContent={<button type="button" className="uem-secondary" onClick={() => setViewingExam(null)}>Close</button>}>
      <dl className="uem-view-meta"><div><dt>Academic Year</dt><dd>{viewingExam.academicYear || lookups.academicYears.find(row => String(row.id ?? row.academicYearId) === String(viewingExam.academicYearId))?.name || '—'}</dd></div><div><dt>Examination Type</dt><dd>{viewingExam.examTypeName || lookups.examTypes.find(row => String(row.examTypeId ?? row.id) === String(viewingExam.examTypeId))?.name || '—'}</dd></div><div><dt>Department</dt><dd>{viewingExam.branchName || '—'}</dd></div><div><dt>Course / Program</dt><dd>{viewingExam.courseName || lookups.courses.find(row => String(row.id ?? row.courseId) === String(viewingExam.courseId))?.name || '—'}</dd></div><div><dt>Semester</dt><dd>{viewingExam.semesterName || '—'}</dd></div><div><dt>Period</dt><dd>{dateOnly(viewingExam.startDate)} – {dateOnly(viewingExam.endDate)}</dd></div><div><dt>Status</dt><dd>{examStatusLabel(viewingExam)}</dd></div><div><dt>Description</dt><dd>{viewingExam.description || '—'}</dd></div></dl>
      <section className="uem-view-schedules"><h3>Subject timetable</h3><div className="uem-table-wrap"><table><thead><tr><th>Subject</th><th>Code</th><th>Date</th><th>Time</th><th>Instructions</th></tr></thead><tbody>{schedules.filter(row => String(row.examId ?? row.examinationId) === String(viewingExam.examId)).map(row => <tr key={row.scheduleId ?? row.examScheduleId}><td>{row.subjectName || '—'}</td><td>{row.subjectCode || '—'}</td><td>{dateOnly(row.examDate)}</td><td>{row.startTime}–{row.endTime}</td><td>{scheduleInstructionParts(row.instructions).instructions || row.instructions || '—'}</td></tr>)}{!schedules.some(row => String(row.examId ?? row.examinationId) === String(viewingExam.examId)) && <tr><td colSpan="5" className="uem-empty">No saved subject timetable entries.</td></tr>}</tbody></table></div></section>
    </ViewDialog>}
  </main>
  return embedded ? pageContent : <DashboardLayout>{pageContent}</DashboardLayout>
}

function initialDraft(academic, demoMode = false) {
  const academicYearId = currentExamYear(academic)?.id || academic.selectedAcademicYearId || (demoMode ? '2026' : '')
  return {
    examName: '', examCode: `EX-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`,
    academicYearId: academicYearId ? String(academicYearId) : '', examTypeId: '', customExamTypeName: '', description: '',
    branchId: '', courseId: '', year: '', semesterId: '', sectionId: '', startDate: '', endDate: '',
  }
}
