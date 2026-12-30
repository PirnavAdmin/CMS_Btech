import { useEffect, useMemo, useState } from 'react'
import { FiAlertCircle, FiSearch } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { call, list, record, rows as responseRows } from '../../services/scopedModulesService'
import {
  DEMO_DATA_NOTE, DEMO_EXAMS, DEMO_FACULTY, DEMO_HALLS,
  DEMO_MARKS, DEMO_REGISTRATIONS, DEMO_SCHEDULES, DEMO_STUDENT_RESULTS, DEMO_STUDENTS,
} from './examinationDemoData.js'
import './examination-dedicated.css'

const rowId = row => row.examId ?? row.id
const scheduleKey = row => row.examScheduleId ?? row.scheduleId ?? row.id
const withInvigilationAssignments = (schedules, allocations = []) => {
  const bySchedule = new Map(allocations.map(row => [String(row.examScheduleId ?? row.scheduleId), row]))
  return schedules.map(schedule => {
    const allocation = bySchedule.get(String(scheduleKey(schedule)))
    if (!allocation) return schedule
    return {
      ...schedule,
      roomName: schedule.roomName || allocation.classroomName || allocation.roomName || allocation.roomNumber,
      invigilatorFacultyId: schedule.invigilatorFacultyId ?? allocation.invigilatorFacultyId,
      facultyId: schedule.facultyId ?? allocation.facultyId ?? allocation.invigilatorFacultyId,
      invigilatorName: schedule.invigilatorName || allocation.invigilatorName,
      facultyName: schedule.facultyName || allocation.facultyName || allocation.invigilatorName,
    }
  })
}
const display = value => value == null || value === '' ? '—' : String(value)
const statusKey = value => String(value || '').toLowerCase().replace(/[\s_]+/g, '-')
const matches = (row, query, fields) => fields.some(field => String(field.split('.').reduce((value, key) => value?.[key], row) ?? '').toLowerCase().includes(query.trim().toLowerCase()))
const statusOptions = values => ['All', ...new Set(values.map(statusKey).filter(Boolean).map(value => value.replace(/(^|-)(\w)/g, (_, separator, letter) => `${separator}${letter.toUpperCase()}`)))]
const StatusPill = ({ value }) => <span className={`exam-dedicated__status is-${statusKey(value) || 'unknown'}`}>{display(value)}</span>

function useExaminationData(resources) {
  const academic = useAcademic()
  const preview = isPortalPreview()
  const resourceKey = resources.join(',')
  const resourceNames = useMemo(() => resourceKey.split(',').filter(Boolean), [resourceKey])
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}:${resourceKey}:${attempt}`
  const [state, setState] = useState({ key: '', loading: true, error: '', demo: false, exams: [], schedules: [], faculty: [], marks: [], halls: [], allocations: [], registrations: [] })
  useEffect(() => {
    let active = true
    if (preview || !academic.selectedCollegeId) return undefined
    const scope = { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId || undefined }
    const jobs = {
      exams: () => list('exams', scope),
      schedules: async () => {
        const exams = await list('exams', scope)
        const groups = await Promise.all(exams.map(async raw => {
          const exam = record(raw), examId = rowId(exam)
          if (!examId) return []
          const entries = await list(`exams/${examId}/schedules`, { collegeId: scope.collegeId })
          return entries.map(rawSchedule => ({ ...record(rawSchedule), examId, examName: exam.examName || exam.name || 'Examination' }))
        }))
        return { exams: exams.map(record), schedules: groups.flat() }
      },
      faculty: () => list('faculty', scope),
      marks: () => list('marks', scope),
      halls: () => call('exam-schedules/views/hall-summary', { query: { collegeId: scope.collegeId } }).then(responseRows),
      allocations: () => list('exam-schedules/hall-allocations', { collegeId: scope.collegeId }),
      eligibility: async () => {
        const exams = (await list('exams', scope)).map(record)
        const groups = await Promise.all(exams.map(async exam => {
          const examId = rowId(exam)
          if (!examId) return []
          const response = await call(`exams/${encodeURIComponent(examId)}/eligibility`, { query: { collegeId: scope.collegeId } })
          return responseRows(response).map(raw => {
            const row = record(raw)
            return {
              ...row,
              examId,
              examName: row.examName || row.examinationName || exam.examName || exam.name || 'Examination',
              eligibility: row.eligibility || row.eligibilityStatus || row.statusName,
              registrationId: row.registrationId || row.examRegistrationId || row.studentId || row.id,
              registrationStatus: row.registrationStatus || row.registrationState || row.registrationStatusName,
              studentName: row.studentName || row.fullName || row.name,
              rollNumber: row.rollNumber || row.studentCode || row.admissionNumber,
            }
          })
        }))
        return { registrations: groups.flat() }
      },
    }
    Promise.allSettled(resourceNames.map(async name => [name, await jobs[name]()]))
      .then(results => {
        if (!active) return
        const next = { key: requestKey, loading: false, error: '', demo: false, exams: [], schedules: [], faculty: [], marks: [], halls: [], allocations: [], registrations: [] }
        const failures = []
        for (const result of results) {
          if (result.status === 'rejected') {
            failures.push(result.reason?.backendMessage || result.reason?.message || 'A related examination service is unavailable.')
            continue
          }
          const [name, value] = result.value
          if (name === 'schedules') {
            Object.assign(next, value)
          } else if (name === 'eligibility') {
            next.registrations = value.registrations || []
          } else {
            const liveRows = value.map ? value.map(record) : value
            next[name] = liveRows || []
          }
        }
        next.error = [...new Set(failures)].join(' ')
        setState(next)
      })
    return () => { active = false }
  }, [preview, academic.selectedCollegeId, academic.selectedAcademicYearId, requestKey, resourceNames])
  const retry = () => setAttempt(value => value + 1)
  if (preview) return { loading: false, error: '', demo: true, exams: DEMO_EXAMS, schedules: DEMO_SCHEDULES, faculty: DEMO_FACULTY, marks: DEMO_MARKS, halls: DEMO_HALLS, allocations: [], registrations: DEMO_REGISTRATIONS, retry }
  if (!academic.selectedCollegeId) return { loading: false, error: 'Select a college to load examination records.', demo: false, exams: [], schedules: [], faculty: [], marks: [], halls: [], allocations: [], registrations: [], retry }
  return state.key === requestKey ? { ...state, retry } : { loading: true, error: '', exams: [], schedules: [], faculty: [], marks: [], halls: [], allocations: [], registrations: [], retry }
}

function useStudentDirectory() {
  const academic = useAcademic()
  const preview = isPortalPreview()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ scopeKey: '', students: [], loading: true, error: '', demo: false })
  const scopeKey = `${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}:${attempt}`
  useEffect(() => {
    let active = true
    if (preview || !academic.selectedCollegeId) return undefined
    list('students', { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId || undefined })
      .then(students => { if (active) setState({ scopeKey, students: students.map(record), loading: false, error: '', demo: false }) })
      .catch(error => { if (active) setState({ scopeKey, students: [], loading: false, error: error?.backendMessage || error?.message || 'Student directory could not be loaded.', demo: false }) })
    return () => { active = false }
  }, [preview, academic.selectedCollegeId, academic.selectedAcademicYearId, attempt])
  const retry = () => setAttempt(value => value + 1)
  if (preview) return { students: DEMO_STUDENTS, loading: false, error: '', demo: true, retry }
  if (!academic.selectedCollegeId) return { students: [], loading: false, error: 'Select a college to load students.', demo: false, retry }
  if (state.scopeKey !== scopeKey) return { students: [], loading: true, error: '', demo: false, retry }
  return { ...state, retry }
}

function resultRows(response) {
  const value = response?.data ?? response
  const collection = Array.isArray(value) ? value : value?.items ?? value?.results ?? value?.records
  if (Array.isArray(collection)) return collection.map(record)
  return value && typeof value === 'object' && Object.keys(value).length ? [record(value)] : []
}

function DataState({ loading, error, label, onRetry }) {
  if (loading) return <p className="exam-dedicated__state" role="status">Loading {label}…</p>
  if (error) return <p className="exam-dedicated__notice is-error" role="alert">{error} {onRetry && <button type="button" onClick={onRetry}>Retry</button>}</p>
  return null
}

const Heading = ({ eyebrow, title, subtitle, action }) => (
  <header className="exam-dedicated__heading">
    <div><p className="exam-dedicated__eyebrow">{eyebrow}</p><h1>{title}</h1><p>{subtitle}</p></div>
    {action}
  </header>
)

const DemoNote = () => <p className="exam-dedicated__demo-note" role="note">Demo workspace · {DEMO_DATA_NOTE}</p>

const FilterBar = ({ query, setQuery, status, setStatus, placeholder, statuses = ['All', 'Active', 'Pending', 'Completed'], disabled = false, disabledReason }) => (
  <section className="exam-dedicated__toolbar">
    <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search" value={query} onChange={event => setQuery(event.target.value)} placeholder={placeholder} disabled={disabled} title={disabled ? disabledReason : undefined} /></label>
    <label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)} disabled={disabled} title={disabled ? disabledReason : undefined}>{statuses.map(item => <option key={item} value={item.toLowerCase().replace(/[\s_]+/g, '-')}>{item}</option>)}</select></label>
  </section>
)

const Unavailable = ({ dependency, onRetry }) => (
  <div className="exam-dedicated__integration" role="status">
    <FiAlertCircle aria-hidden="true" />
    <div><strong>Integration required</strong><p>{dependency}</p></div>
    {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
  </div>
)

function DetailDialog({ title, values, onClose }) {
  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])
  return <div className="exam-dedicated__modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="exam-dedicated__modal" role="dialog" aria-modal="true" aria-labelledby="exam-detail-title"><header><div><p className="exam-dedicated__eyebrow">EXAMINATION RECORD</p><h2 id="exam-detail-title">{title}</h2></div><button type="button" onClick={onClose} aria-label="Close details">×</button></header><dl>{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{display(value)}</dd></div>)}</dl><footer><button type="button" onClick={onClose}>Close</button></footer></section></div>
}

export function SubjectCourseMappingScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { schedules, loading, error, retry, demo } = useExaminationData(['schedules'])
  const filtered = useMemo(() => schedules.filter(item => matches(item, query, ['examName', 'subjectName', 'subjectCode', 'courseName', 'branchName', 'semesterName'])
    && (status === 'all' || status === 'mapped')), [schedules, query, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION SETUP" title="Subject & Course Mapping" subtitle="Review saved course and subject mappings; create and edit them in the existing timetable workflow." action={<Link className="exam-dedicated__action-link" to="/staff-portal/exam-examinations">Manage mappings</Link>} />
      {demo && <DemoNote />}
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search course, semester or subject" statuses={['All', 'Mapped']} />
      <section className="exam-dedicated__panel">
        <PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Course / branch</th><th>Semester</th><th>Subject</th><th>Session date</th><th>Mapping status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId ?? `${item.examId}-${item.subjectId}`}><td>{display(item.examName)}</td><td>{display(item.courseName || item.branchName || item.courseCode)}</td><td>{display(item.semesterName || item.semesterId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.examDate || item.scheduledDate)}</td><td>Mapped</td></tr>)}</tbody></table></div></PaginatedTableRows>
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No saved subject mappings match the current search and filter.</p>}
        <DataState loading={loading} error={error} label="subject mapping records" onRetry={retry} />
      </section>
    </main>
  )
}

export function ExamRegistrationScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [eligibility, setEligibility] = useState('all')
  const [selected, setSelected] = useState(null)
  const { registrations, loading, error, retry, demo } = useExaminationData(['eligibility'])
  const filtered = registrations.filter(item => matches(item, query, ['studentName', 'rollNumber', 'examName', 'departmentName'])
    && (status === 'all' || statusKey(item.registrationStatus) === status)
    && (eligibility === 'all' || statusKey(item.eligibility) === eligibility))
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION SETUP" title="Exam Registration & Eligibility" subtitle="Review student eligibility and examination registration status." />
      {demo && <DemoNote />}
      <section className="exam-dedicated__toolbar exam-dedicated__toolbar--filters">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search registrations" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search student, roll number or examination" /></label>
        <label><span>Registration</span><select value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="registered">Registered</option><option value="pending-approval">Pending approval</option></select></label>
        <label><span>Eligibility</span><select value={eligibility} onChange={event => setEligibility(event.target.value)}><option value="all">All eligibility</option><option value="eligible">Eligible</option><option value="review-required">Review required</option></select></label>
      </section>
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Student</th><th>Roll number</th><th>Department</th><th>Examination</th><th>Eligibility</th><th>Registration</th><th>Details</th></tr></thead><tbody>{filtered.map((item, index) => <tr key={item.registrationId ?? `${item.examId}-${item.studentId}-${index}`}><td><strong>{display(item.studentName)}</strong></td><td>{display(item.rollNumber)}</td><td>{display(item.departmentName)}</td><td>{display(item.examName)}</td><td><StatusPill value={item.eligibility} /></td><td><StatusPill value={item.registrationStatus} /></td><td><button type="button" onClick={() => setSelected(item)}>View</button></td></tr>)}</tbody></table></div></PaginatedTableRows>
        <DataState loading={loading} error={error} label="eligibility records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No eligibility or registration records match the current filters.</p>}
      </section>
      {selected && <DetailDialog title={selected.studentName} onClose={() => setSelected(null)} values={[["Roll number", selected.rollNumber], ["Department", selected.departmentName], ["Examination", selected.examName], ["Eligibility", selected.eligibility], ["Registration", selected.registrationStatus]]} />}
    </main>
  )
}

export function StudentExamRecordsScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { students, loading: studentsLoading, error: studentsError, retry: retryStudents, demo } = useStudentDirectory()
  const [studentId, setStudentId] = useState('')
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const filteredStudents = useMemo(() => students.filter(item => matches(item, query, ['studentName', 'fullName', 'name', 'rollNumber', 'admissionNumber', 'studentCode'])), [students, query])
  const filtered = useMemo(() => records.filter(item => status === 'all' || statusKey(item.status || item.resultStatus) === status), [records, status])
  const availableStatuses = useMemo(() => statusOptions(records.map(item => item.status || item.resultStatus)), [records])
  const loadRecords = async () => {
    if (!studentId) { setError('Select a student before loading examination history.'); return }
    if (isPortalPreview()) {
      setRecords(DEMO_STUDENT_RESULTS.filter(item => item.studentId === studentId))
      setLoaded(true)
      setError('')
      return
    }
    setLoading(true); setError('')
    try {
      const response = await call(`results/student/${encodeURIComponent(studentId)}`)
      const rows = resultRows(response)
      setRecords(rows); setLoaded(true)
    } catch (requestError) { setRecords([]); setLoaded(true); setError(requestError?.backendMessage || requestError?.message || 'Result history could not be loaded.') }
    finally { setLoading(false) }
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION SETUP" title="Student Exam Records" subtitle="Search student examination history and record details." />
      {demo && <DemoNote />}
      <section className="exam-dedicated__toolbar"><label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search student records" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search student or roll number" /></label><label><span>Student</span><select value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select student</option>{filteredStudents.map(item => <option key={item.studentId ?? item.id} value={item.studentId ?? item.id}>{item.studentName || item.fullName || item.name || `Student ${item.studentId ?? item.id}`} · {item.rollNumber || item.admissionNumber || item.studentCode || item.studentId || item.id}</option>)}</select></label><label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{availableStatuses.map(item => <option key={item} value={item === 'All' ? 'all' : item}>{item}</option>)}</select></label><button type="button" disabled={!studentId || loading || studentsLoading} onClick={loadRecords}>{loading ? 'Loading…' : 'Load student history'}</button></section>
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Marks</th><th>Grade</th><th>Result status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.resultId ?? item.examResultId ?? `${item.examId}-${item.subjectId}`}><td>{display(item.examName || item.examId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.totalMarks)}</td><td>{display(item.grade || item.gradeName)}</td><td><StatusPill value={item.resultStatus || item.status || item.publicationStatus} /></td></tr>)}</tbody></table></div></PaginatedTableRows>
        {(studentsError || error) && <p className="exam-dedicated__notice is-error" role="alert">{studentsError || error} {studentsError && <button type="button" onClick={retryStudents}>Retry students</button>} {error && <button type="button" onClick={loadRecords} disabled={loading || !studentId}>Retry result history</button>}</p>}
        {studentsLoading || loading ? <p className="exam-dedicated__state" role="status">Loading student examination history…</p> : loaded && !filtered.length ? <p className="exam-dedicated__state">No result history is available for the selected student and filter.</p> : !loaded && !studentsError ? <p className="exam-dedicated__state">Select a student and load history from the existing result service.</p> : null}
      </section>
    </main>
  )
}

export function ExamStaffDirectoryScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { faculty, loading, error, retry, demo } = useExaminationData(['faculty'])
  const [selectedStaff, setSelectedStaff] = useState(null)
  const filtered = useMemo(() => faculty.filter(person => {
    const available = String(person.employmentStatus || person.statusName || person.status || 'active').toLowerCase()
    return matches(person, query, ['name', 'fullName', 'facultyName', 'employeeId', 'departmentName', 'designation'])
      && (status === 'all' || (status === 'available' ? !/inactive|unavailable|left|terminated/.test(available) : /inactive|unavailable|left|terminated/.test(available)))
  }), [faculty, query, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="STAFF & DUTIES" title="Faculty / Staff Directory" subtitle="Find staff relevant to examination assignments." />
      {demo && <DemoNote />}
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search name, department or employee ID" statuses={['All', 'Available', 'Unavailable']} />
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Staff member</th><th>Department</th><th>Designation</th><th>Availability</th><th>Employee ID</th><th>Details</th></tr></thead><tbody>{filtered.map(person => <tr key={person.facultyId ?? person.id ?? person.employeeProfileId}><td>{display(person.fullName || person.facultyName || person.name || [person.firstName, person.lastName].filter(Boolean).join(' '))}</td><td>{display(person.departmentName || person.department || person.branchName)}</td><td>{display(person.designationName || person.designation || person.jobTitle)}</td><td><StatusPill value={person.employmentStatus || person.statusName || person.status} /></td><td>{display(person.employeeId || person.employeeCode)}</td><td><button type="button" onClick={() => setSelectedStaff(person)}>View details</button></td></tr>)}</tbody></table></div></PaginatedTableRows>
        <DataState loading={loading} error={error} label="staff records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No staff records match the current search and filters.</p>}
      </section>
      {selectedStaff && <DetailDialog title={selectedStaff.fullName || selectedStaff.facultyName || selectedStaff.name || 'Staff member'} onClose={() => setSelectedStaff(null)} values={[["Employee ID", selectedStaff.employeeId || selectedStaff.employeeCode], ["Department", selectedStaff.departmentName || selectedStaff.department || selectedStaff.branchName], ["Designation", selectedStaff.designationName || selectedStaff.designation || selectedStaff.jobTitle], ["Email", selectedStaff.email || selectedStaff.emailAddress], ["Status", selectedStaff.employmentStatus || selectedStaff.statusName || selectedStaff.status]]} />}
    </main>
  )
}

export function InvigilationAssignmentScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { schedules, allocations, faculty, loading, error, retry, demo } = useExaminationData(['schedules', 'allocations', 'faculty'])
  const { canAction } = useScreenAccess()
  const canEdit = canAction('/examination-setup/examination-list', 'edit')
  const scheduleById = new Map(schedules.map(item => [String(scheduleKey(item)), item]))
  const rows = allocations.map(allocation => {
    const schedule = scheduleById.get(String(allocation.examScheduleId ?? allocation.scheduleId)) || {}
    return { ...schedule, ...allocation, scheduleId: allocation.examScheduleId ?? allocation.scheduleId,
      allocationId: allocation.examHallAllocationId ?? allocation.id,
      roomName: allocation.roomName || allocation.classroomName || allocation.roomNumber || schedule.roomName,
      examName: allocation.examName || schedule.examName, examDate: allocation.examDate || schedule.examDate,
      startTime: allocation.startTime || schedule.startTime, subjectName: allocation.subjectName || schedule.subjectName }
  })
  const [selectedSchedule, setSelectedSchedule] = useState(null)
  const [editing, setEditing] = useState(null)
  const [facultyId, setFacultyId] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const filtered = useMemo(() => rows.filter(item => {
    const assigned = item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId
    return matches(item, query, ['examName', 'roomName', 'classroomName', 'invigilatorName', 'facultyName', 'subjectName'])
      && (status === 'all' || (status === 'assigned' ? Boolean(assigned) : !assigned))
  }), [rows, query, status])
  async function saveAssignment(event) {
    event.preventDefault()
    if (!editing || !canEdit || demo || saving) return
    if (editing.allocationId == null) { setActionError('This hall allocation has no record ID and cannot be updated.'); return }
    setSaving(true); setActionError(''); setActionNotice('')
    try {
      await call(`exam-schedules/hall-allocations/${encodeURIComponent(editing.allocationId)}`, { method: 'PUT', body: {
        examScheduleId: Number(editing.examScheduleId ?? editing.scheduleId),
        classroomId: Number(editing.classroomId ?? editing.roomId),
        allocatedStudents: Number(editing.allocatedStudents ?? editing.studentCount ?? 0),
        invigilatorFacultyId: facultyId ? Number(facultyId) : null,
        seatStartNumber: editing.seatStartNumber ?? null, seatEndNumber: editing.seatEndNumber ?? null,
        status: editing.status === false ? false : true,
      } })
      setActionNotice(facultyId ? 'Invigilator assignment saved.' : 'Invigilator assignment cleared.')
      setEditing(null)
      retry()
    } catch (requestError) {
      setActionError(requestError?.backendMessage || requestError?.message || 'Unable to save the invigilator assignment.')
    } finally { setSaving(false) }
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="STAFF & DUTIES" title="Invigilator Assignment" subtitle="Review assignments saved with examination hall allocations." action={<Link className="exam-dedicated__action-link" to="/staff-portal/exam-halls">Manage hall allocations</Link>} />
      {demo && <DemoNote />}
      {actionNotice && <p className="exam-dedicated__success" role="status">{actionNotice}</p>}
      {actionError && <p className="exam-dedicated__error" role="alert">{actionError}</p>}
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search examination, hall or invigilator" statuses={['All', 'Assigned', 'Unassigned']} />
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table>
        <thead><tr><th>Examination</th><th>Hall</th><th>Date / session</th><th>Invigilator</th><th>Assignment</th><th>Actions</th></tr></thead>
        <tbody>{filtered.map(item => <tr key={item.allocationId ?? item.scheduleId}>
          <td>{display(item.examName)}</td><td>{display(item.roomName || item.classroomName || item.classroomId)}</td>
          <td>{display(item.examDate || item.scheduledDate)} · {display(item.sessionName || item.startTime)}</td>
          <td>{display(item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId)}</td>
          <td><StatusPill value={item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId ? 'Assigned' : 'Unassigned'} /></td>
          <td><button type="button" onClick={() => setSelectedSchedule(item)}>View details</button><button type="button" disabled={!canEdit || demo} onClick={() => { setFacultyId(String(item.invigilatorFacultyId ?? item.facultyId ?? '')); setActionError(''); setEditing(item) }}>Assign faculty</button></td>
        </tr>)}</tbody>
      </table></div></PaginatedTableRows>
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No saved hall allocations match the current assignment filter.</p>}
        <DataState loading={loading} error={error} label="invigilation records" onRetry={retry} />
      </section>
      {selectedSchedule && <DetailDialog title={selectedSchedule.examName || 'Examination duty'} onClose={() => setSelectedSchedule(null)} values={[["Subject", selectedSchedule.subjectName || selectedSchedule.subjectCode], ["Date", selectedSchedule.examDate || selectedSchedule.scheduledDate], ["Time", `${selectedSchedule.startTime || '—'} – ${selectedSchedule.endTime || '—'}`], ["Hall", selectedSchedule.roomName || selectedSchedule.classroomName || selectedSchedule.classroomId], ["Invigilator", selectedSchedule.invigilatorName || selectedSchedule.facultyName || selectedSchedule.invigilatorFacultyId || selectedSchedule.facultyId]]} />}
      {editing && <div className="exam-dedicated__modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setEditing(null) }}><form className="exam-dedicated__modal" role="dialog" aria-modal="true" aria-labelledby="invigilator-assignment-title" onSubmit={saveAssignment}>
        <header><div><p className="exam-dedicated__eyebrow">HALL ALLOCATION</p><h2 id="invigilator-assignment-title">Assign invigilator</h2></div><button type="button" disabled={saving} onClick={() => setEditing(null)} aria-label="Close assignment">×</button></header>
        <p>{display(editing.examName)} · {display(editing.roomName || editing.classroomName || editing.classroomId)}</p>
        <label>Faculty member<select value={facultyId} onChange={event => setFacultyId(event.target.value)}><option value="">Unassign faculty</option>{faculty.map(person => { const id = person.facultyId ?? person.id ?? person.employeeProfileId; const name = person.fullName || person.facultyName || person.name || [person.firstName, person.lastName].filter(Boolean).join(' '); return <option key={id} value={id}>{name}{person.employeeId || person.employeeCode ? ` · ${person.employeeId || person.employeeCode}` : ''}</option> })}</select></label>
        {demo && <p className="exam-dedicated__state">Preview data is read-only.</p>}
        <footer><button type="button" disabled={saving} onClick={() => setEditing(null)}>Cancel</button><button type="submit" disabled={saving || !canEdit || demo || String(editing.invigilatorFacultyId ?? editing.facultyId ?? '') === facultyId}>{saving ? 'Saving…' : facultyId ? 'Save assignment' : 'Clear assignment'}</button></footer>
      </form></div>}
    </main>
  )
}

export function ExaminationDutyScheduleScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState('')
  const { schedules, allocations, loading, error, retry, demo } = useExaminationData(['schedules', 'allocations'])
  const assignedSchedules = withInvigilationAssignments(schedules, allocations)
  const [selectedDuty, setSelectedDuty] = useState(null)
  const dutyStatusFor = item => item.dutyStatus || (item.invigilatorFacultyId || item.facultyId ? 'Assigned' : 'Unassigned')
  const statuses = useMemo(() => statusOptions(assignedSchedules.map(dutyStatusFor)), [assignedSchedules])
  const filtered = useMemo(() => assignedSchedules.filter(item => {
    const itemDate = String(item.examDate || item.scheduledDate || '').slice(0, 10)
    const dutyStatus = dutyStatusFor(item)
    return matches(item, query, ['examName', 'facultyName', 'invigilatorName', 'roomName', 'classroomName', 'subjectName'])
      && (!date || itemDate === date)
      && (status === 'all' || statusKey(dutyStatus) === status)
  }), [assignedSchedules, query, date, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="STAFF & DUTIES" title="Examination Duty Schedule" subtitle="Review faculty duties by date, session and hall." action={<Link className="exam-dedicated__action-link" to="/staff-portal/exam-halls">Manage hall allocations</Link>} />
      {demo && <DemoNote />}
      <section className="exam-dedicated__toolbar">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search duties" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search duty, faculty or hall" /></label>
        <label><span>Duty date</span><input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(item => <option key={item} value={item === 'All' ? 'all' : statusKey(item)}>{item}</option>)}</select></label>
      </section>
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Date</th><th>Session</th><th>Hall</th><th>Faculty</th><th>Duty status</th><th>Details</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId}><td>{display(item.examDate || item.scheduledDate)}</td><td>{display(item.sessionName || item.startTime)}</td><td>{display(item.roomName || item.classroomName || item.classroomId)}</td><td>{display(item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId)}</td><td><StatusPill value={dutyStatusFor(item)} /></td><td><button type="button" onClick={() => setSelectedDuty(item)}>View details</button></td></tr>)}</tbody></table></div></PaginatedTableRows>
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No saved duty records match the selected filters.</p>}
        <DataState loading={loading} error={error} label="duty schedule records" onRetry={retry} />
      </section>
      {selectedDuty && <DetailDialog title={selectedDuty.examName || 'Examination duty'} onClose={() => setSelectedDuty(null)} values={[["Date", selectedDuty.examDate || selectedDuty.scheduledDate], ["Session", selectedDuty.sessionName || selectedDuty.startTime], ["Hall", selectedDuty.roomName || selectedDuty.classroomName || selectedDuty.classroomId], ["Faculty", selectedDuty.invigilatorName || selectedDuty.facultyName || selectedDuty.invigilatorFacultyId || selectedDuty.facultyId], ["Status", dutyStatusFor(selectedDuty)]]} />}
    </main>
  )
}

export function ExamAttendanceScreen() {
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION OPERATIONS" title="Exam Attendance & Absentees" subtitle="Review examination attendance and absentee information." />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__empty-state"><span className="exam-dedicated__empty-icon"><FiAlertCircle aria-hidden="true" /></span><div><h2>Attendance service unavailable</h2><p>The connected examination APIs do not expose attendance records or attendance updates. No sample attendance is shown here.</p></div></div></section>
    </main>
  )
}

export function ExamMonitoringScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { schedules, halls, loading, error, retry, demo } = useExaminationData(['schedules', 'halls'])
  const filtered = useMemo(() => schedules.filter(item => matches(item, query, ['examName', 'roomName', 'classroomName', 'subjectName', 'status'])
    && (status === 'all' || statusKey(item.status || 'upcoming') === status)), [schedules, query, status])
  const statuses = useMemo(() => statusOptions(schedules.map(item => item.status || 'Scheduled')), [schedules])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION OPERATIONS" title="Exam Day Monitoring" subtitle="Monitor scheduled sessions and operational status." />
      {demo && <DemoNote />}
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search examination or hall" statuses={statuses} />
      <section className="exam-dedicated__monitor-grid">
        {[['Sessions', schedules.length], ['Hall allocations', halls.length], ['Unassigned invigilators', schedules.filter(item => !(item.invigilatorFacultyId || item.facultyId || item.invigilatorName)).length]].map(([label, value]) => <article key={label}><span>{label}</span><strong>{loading ? 'Loading…' : error ? 'Unavailable' : value}</strong></article>)}
      </section>
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Hall</th><th>Start</th><th>End</th><th>Status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId}><td>{display(item.examName)}</td><td>{display(item.subjectName || item.subjectCode)}</td><td>{display(item.roomName || item.classroomName || item.classroomId)}</td><td>{display(item.startTime)}</td><td>{display(item.endTime)}</td><td><StatusPill value={item.status || 'Scheduled'} /></td></tr>)}</tbody></table></div></PaginatedTableRows>
        <DataState loading={loading} error={error} label="monitoring records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No examination sessions match the current filters.</p>}
        {!demo && <Unavailable dependency="Incident status and live exam-day check-ins are not exposed by the available frontend API. Session and hall data above comes from saved schedules." />}
      </section>
    </main>
  )
}

export function ExamIncidentsScreen() {
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION OPERATIONS" title="Incident & Malpractice Records" subtitle="Review and track examination incidents." />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__empty-state"><span className="exam-dedicated__empty-icon"><FiAlertCircle aria-hidden="true" /></span><div><h2>Incident service unavailable</h2><p>The current API set does not include incident or malpractice records. Incident creation is unavailable until that service is connected.</p></div></div></section>
    </main>
  )
}

export function ExamEvaluationScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { marks, schedules, loading, error, retry, demo } = useExaminationData(['marks', 'schedules'])
  const { students, loading: studentsLoading, error: studentsError } = useStudentDirectory()
  const { canAction } = useScreenAccess()
  const canCreate = canAction('/examination-setup/examination-list', 'create')
  const canEdit = canAction('/examination-setup/examination-list', 'edit')
  const canDelete = canAction('/examination-setup/examination-list', 'delete')
  const [viewingMark, setViewingMark] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingMark, setEditingMark] = useState(null)
  const [draft, setDraft] = useState({ examId: '', scheduleId: '', studentId: '', marksObtained: '', maxMarks: '100', grade: '', remarks: '' })
  const [saving, setSaving] = useState(false)
  const [mutationError, setMutationError] = useState('')
  const [notice, setNotice] = useState('')
  const filtered = useMemo(() => marks.filter(item => matches(item, query, ['examName', 'subjectName', 'subjectCode', 'evaluatorName', 'studentName', 'status', 'approvalStatus'])
    && (status === 'all' || statusKey(item.workflowStatus || item.status || item.approvalStatus || 'pending') === status)), [marks, query, status])
  const statuses = useMemo(() => statusOptions(marks.map(item => item.workflowStatus || item.approvalStatus || item.status)), [marks])
  const subjectSchedules = schedules.filter(item => String(item.examId ?? item.examinationId) === String(draft.examId))
  const closeEditor = () => { if (!saving) { setEditorOpen(false); setEditingMark(null); setMutationError('') } }
  function startCreate() {
    setEditorOpen(true)
    setEditingMark(null); setMutationError(''); setNotice('')
    setDraft({ examId: '', scheduleId: '', studentId: '', marksObtained: '', maxMarks: '100', grade: '', remarks: '' })
  }
  function startEdit(mark) {
    setEditorOpen(true)
    setEditingMark(mark); setMutationError(''); setNotice('')
    setDraft({ examId: String(mark.examId ?? ''), scheduleId: String(mark.examScheduleId ?? mark.scheduleId ?? ''), studentId: String(mark.studentId ?? ''), marksObtained: String(mark.marksObtained ?? ''), maxMarks: String(mark.maxMarks ?? mark.maximumMarks ?? 100), grade: mark.grade || '', remarks: mark.remarks || '' })
  }
  async function saveMark(event) {
    event.preventDefault()
    if (saving || demo || !(editingMark ? canEdit : canCreate)) return
    setSaving(true); setMutationError(''); setNotice('')
    try {
      const marksObtained = Number(draft.marksObtained)
      const maxMarks = Number(draft.maxMarks)
      if (!Number.isFinite(marksObtained) || marksObtained < 0 || !Number.isFinite(maxMarks) || maxMarks <= 0 || marksObtained > maxMarks) throw new Error('Marks must be between zero and the maximum marks.')
      if (editingMark) {
        await call('marks/' + encodeURIComponent(editingMark.markId ?? editingMark.id), { method: 'PUT', body: { marksObtained, maxMarks, grade: draft.grade || null, remarks: draft.remarks || null } })
      } else {
        const schedule = schedules.find(item => String(item.scheduleId ?? item.examScheduleId) === String(draft.scheduleId))
        if (!schedule) throw new Error('Select an examination subject schedule.')
        if (!draft.studentId) throw new Error('Select a student.')
        await call('marks', { method: 'POST', body: { examId: Number(draft.examId), subjectId: Number(schedule.subjectId), sectionId: schedule.sectionId ? Number(schedule.sectionId) : null, studentId: Number(draft.studentId), marksObtained, maxMarks, grade: draft.grade || null, remarks: draft.remarks || null } })
      }
      setNotice(editingMark ? 'Marks updated.' : 'Marks entered.')
      setEditorOpen(false); setEditingMark(null); retry()
    } catch (requestError) { setMutationError(requestError?.backendMessage || requestError?.message || 'Unable to save marks.') }
    finally { setSaving(false) }
  }
  async function deleteMark(mark) {
    if (!canDelete || demo || !window.confirm('Delete this mark record?')) return
    setMutationError(''); setNotice('')
    try { await call('marks/' + encodeURIComponent(mark.markId ?? mark.id), { method: 'DELETE' }); setNotice('Mark record deleted.'); retry() }
    catch (requestError) { setMutationError(requestError?.backendMessage || requestError?.message || 'Unable to delete this mark record.') }
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EVALUATION & RESULTS" title="Evaluation & Marks Tracking" subtitle="Enter student marks and manage examination evaluation records." action={<button type="button" disabled={!canCreate || demo || !schedules.length} onClick={startCreate}>Enter marks</button>} />
      {demo && <DemoNote />}
      {notice && <p className="exam-dedicated__success" role="status">{notice}</p>}
      {mutationError && <p className="exam-dedicated__error" role="alert">{mutationError}</p>}
      {studentsError && <p className="exam-dedicated__notice is-error" role="alert">{studentsError}</p>}
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search examination, subject or student" statuses={statuses} />
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Student</th><th>Marks</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map(item => <tr key={item.markId ?? item.resultId ?? item.id}><td>{display(item.examName || item.examId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.studentName || item.studentId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.obtainedMarks)}</td><td>{display(item.approvalStatus || item.workflowStatus || item.status || 'Entered')}</td><td><button type="button" onClick={() => setViewingMark(item)}>View details</button><button type="button" disabled={!canEdit || demo} onClick={() => startEdit(item)}>Edit</button><button type="button" disabled={!canDelete || demo} onClick={() => deleteMark(item)}>Delete</button></td></tr>)}</tbody></table></div></PaginatedTableRows>
        <DataState loading={loading || studentsLoading} error={error} label="evaluation records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No evaluation records match the current filters.</p>}
      </section>
      {viewingMark && <DetailDialog title={viewingMark.subjectName || viewingMark.subjectCode || 'Subject marks'} onClose={() => setViewingMark(null)} values={[["Examination", viewingMark.examName || viewingMark.examId], ["Student", viewingMark.studentName || viewingMark.studentId], ["Marks", viewingMark.marksObtained ?? viewingMark.marks ?? viewingMark.obtainedMarks], ["Status", viewingMark.approvalStatus || viewingMark.workflowStatus || viewingMark.status]]} />}
      {editorOpen && <div className="exam-dedicated__modal-backdrop" role="presentation"><form className="exam-dedicated__modal" role="dialog" aria-modal="true" aria-labelledby="marks-editor-title" onSubmit={saveMark}>
        <header><div><p className="exam-dedicated__eyebrow">EXAMINATION EVALUATION</p><h2 id="marks-editor-title">{editingMark ? 'Edit marks' : 'Enter marks'}</h2></div><button type="button" disabled={saving} onClick={closeEditor} aria-label="Close marks form">×</button></header>
        {!editingMark && <>
          <label>Examination<select required value={draft.examId} onChange={event => setDraft(value => ({ ...value, examId: event.target.value, scheduleId: '' }))}><option value="">Select examination</option>{[...new Map(schedules.map(item => [String(item.examId ?? item.examinationId), item])).values()].map(item => <option key={item.examId ?? item.examinationId} value={item.examId ?? item.examinationId}>{item.examName || ('Examination ' + (item.examId ?? item.examinationId))}</option>)}</select></label>
          <label>Subject schedule<select required value={draft.scheduleId} onChange={event => setDraft(value => ({ ...value, scheduleId: event.target.value }))} disabled={!draft.examId}><option value="">Select scheduled subject</option>{subjectSchedules.map(item => <option key={item.scheduleId ?? item.examScheduleId} value={item.scheduleId ?? item.examScheduleId}>{item.subjectName || item.subjectCode || item.subjectId} · {item.examDate || ''}</option>)}</select></label>
          <label>Student<select required value={draft.studentId} onChange={event => setDraft(value => ({ ...value, studentId: event.target.value }))}><option value="">Select student</option>{students.map(item => <option key={item.studentId ?? item.id} value={item.studentId ?? item.id}>{item.studentName || item.fullName || item.name} · {item.rollNumber || item.studentId || item.id}</option>)}</select></label>
        </>}
        <label>Maximum marks<input required type="number" min="1" step="any" value={draft.maxMarks} onChange={event => setDraft(value => ({ ...value, maxMarks: event.target.value }))} /></label>
        <label>Marks obtained<input required type="number" min="0" max={draft.maxMarks || undefined} step="any" value={draft.marksObtained} onChange={event => setDraft(value => ({ ...value, marksObtained: event.target.value }))} /></label>
        <label>Grade<input value={draft.grade} maxLength="20" onChange={event => setDraft(value => ({ ...value, grade: event.target.value }))} /></label>
        <label>Remarks<textarea rows="3" maxLength="500" value={draft.remarks} onChange={event => setDraft(value => ({ ...value, remarks: event.target.value }))} /></label>
        {mutationError && <p className="exam-dedicated__error" role="alert">{mutationError}</p>}
        <footer><button type="button" disabled={saving} onClick={closeEditor}>Cancel</button><button type="submit" disabled={saving || demo || !(editingMark ? canEdit : canCreate)}>{saving ? 'Saving…' : 'Save marks'}</button></footer>
      </form></div>}
    </main>
  )
}
export function ExamResultsScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { exams, loading: examsLoading, error: examsError, retry: retryExams, demo: demoExams } = useExaminationData(['exams'])
  const { students, loading: studentsLoading, error: studentsError, retry: retryStudents, demo: demoStudents } = useStudentDirectory()
  const [examId, setExamId] = useState('')
  const [studentId, setStudentId] = useState('')
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const filtered = useMemo(() => records.filter(item => matches(item, query, ['examName', 'courseName', 'studentName', 'subjectName', 'status', 'resultStatus'])
    && (status === 'all' || statusKey(item.resultStatus || item.status || 'draft') === status)), [records, query, status])
  const statuses = useMemo(() => statusOptions(records.map(item => item.resultStatus || item.status)), [records])
  const loadResult = async () => {
    if (!examId || !studentId) { setError('Select both an examination and student.'); return }
    if (isPortalPreview()) {
      setRecords(DEMO_STUDENT_RESULTS.filter(item => String(item.examId) === String(examId) && String(item.studentId) === String(studentId)))
      setLoaded(true)
      setError('')
      return
    }
    setLoading(true); setError('')
    try {
      const response = await call(`results/student/${encodeURIComponent(studentId)}/exam/${encodeURIComponent(examId)}`)
      const rows = resultRows(response)
      setRecords(rows); setLoaded(true)
    } catch (requestError) { setRecords([]); setLoaded(true); setError(requestError?.backendMessage || requestError?.message || 'Result records could not be loaded.') }
    finally { setLoading(false) }
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EVALUATION & RESULTS" title="Results Management" subtitle="Load official result details using the existing scoped student and examination result service." />
      {(demoExams || demoStudents) && <DemoNote />}
      <section className="exam-dedicated__toolbar"><label><span>Examination</span><select value={examId} onChange={event => setExamId(event.target.value)}><option value="">Select examination</option>{exams.map(item => <option key={rowId(item)} value={rowId(item)}>{item.examName || item.name || `Examination ${rowId(item)}`}</option>)}</select></label><label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search results" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search loaded results" /></label><label><span>Student</span><select value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select student</option>{students.map(item => <option key={item.studentId ?? item.id} value={item.studentId ?? item.id}>{item.studentName || item.fullName || item.name || `Student ${item.studentId ?? item.id}`} · {item.rollNumber || item.studentId || item.id}</option>)}</select></label><label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(item => <option key={item} value={item === 'All' ? 'all' : statusKey(item)}>{item}</option>)}</select></label><button type="button" disabled={!examId || !studentId || loading || examsLoading || studentsLoading} onClick={loadResult}>{loading ? 'Loading…' : 'Load result'}</button></section>
      <section className="exam-dedicated__panel"><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Student</th><th>Subject</th><th>Marks</th><th>Result status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.resultId ?? item.examResultId ?? `${item.examId}-${item.subjectId}`}><td>{display(item.examName || item.examId)}</td><td>{display(item.studentName || item.studentId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.totalMarks)}</td><td>{display(item.resultStatus || item.status || item.publicationStatus)}</td></tr>)}</tbody></table></div></PaginatedTableRows>
        {(examsError || studentsError || error) && <p className="exam-dedicated__notice is-error" role="alert">{examsError || studentsError || error} {examsError && <button type="button" onClick={retryExams}>Retry examinations</button>} {studentsError && <button type="button" onClick={retryStudents}>Retry students</button>} {error && <button type="button" onClick={loadResult} disabled={loading || !examId || !studentId}>Retry result</button>}</p>}
        {examsLoading || studentsLoading || loading ? <p className="exam-dedicated__state" role="status">Loading result information…</p> : loaded && !filtered.length ? <p className="exam-dedicated__state">No result record was returned for this selection.</p> : !loaded ? <p className="exam-dedicated__state">Select an examination and student to load their official result record.</p> : null}
      </section>
    </main>
  )
}

export function ExamReportsScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [format, setFormat] = useState('preview')
  const { marks, loading, error, retry, demo } = useExaminationData(['marks'])
  const filtered = useMemo(() => marks.filter(item => matches(item, query, ['examName', 'subjectName', 'subjectCode', 'studentName', 'courseName', 'status', 'approvalStatus'])
    && (status === 'all' || statusKey(item.approvalStatus || item.status || 'draft') === status)), [marks, query, status])
  const statuses = useMemo(() => statusOptions(marks.map(item => item.approvalStatus || item.status)), [marks])
  const exportCsv = () => {
    const columns = ['examName', 'examId', 'studentName', 'studentId', 'subjectName', 'subjectCode', 'marksObtained', 'approvalStatus']
    const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`
    const csv = [columns.map(quote).join(','), ...filtered.map(row => columns.map(key => quote(row[key])).join(','))].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'examination-marks-report.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EVALUATION & RESULTS" title="Examination Reports" subtitle="Configure and preview supported examination reports." />
      {demo && <DemoNote />}
      <section className="exam-dedicated__toolbar">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search reports" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search report" /></label>
        <label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(item => <option key={item} value={item === 'All' ? 'all' : statusKey(item)}>{item}</option>)}</select></label>
        <label><span>Output</span><select value={format} onChange={event => setFormat(event.target.value)}><option value="preview">Preview</option><option value="csv">CSV</option></select></label>
        <button type="button" onClick={exportCsv} disabled={loading || Boolean(error) || !filtered.length || format !== 'csv'} title={format !== 'csv' ? 'Choose CSV output to enable export.' : !filtered.length ? 'No live records match the selected filters.' : undefined}>Export CSV</button>
      </section>
      <section className="exam-dedicated__panel"><header className="exam-dedicated__panel-heading"><div><h2>Marks report preview</h2><p>{filtered.length} record(s) in the current view</p></div></header><PaginatedTableRows><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Student</th><th>Subject</th><th>Marks</th><th>Status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.markId ?? item.resultId ?? item.id}><td>{display(item.examName || item.examId)}</td><td>{display(item.studentName || item.studentId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.obtainedMarks)}</td><td><StatusPill value={item.approvalStatus || item.status} /></td></tr>)}</tbody></table></div></PaginatedTableRows>
        <DataState loading={loading} error={error} label="report records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No report records match the current filters.</p>}
      </section>
    </main>
  )
}
