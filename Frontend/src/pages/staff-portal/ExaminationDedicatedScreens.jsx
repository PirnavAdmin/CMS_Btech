import { useEffect, useMemo, useState } from 'react'
import { FiAlertCircle, FiSearch } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import { useAcademic } from '../../context/AcademicContext'
import { call, list, record, rows as responseRows } from '../../services/scopedModulesService'
import './examination-dedicated.css'

const rowId = row => row.examId ?? row.id
const display = value => value == null || value === '' ? '—' : String(value)
const statusKey = value => String(value || '').toLowerCase().replace(/[\s_]+/g, '-')
const matches = (row, query, fields) => fields.some(field => String(field.split('.').reduce((value, key) => value?.[key], row) ?? '').toLowerCase().includes(query.trim().toLowerCase()))
const statusOptions = values => ['All', ...new Set(values.map(statusKey).filter(Boolean).map(value => value.replace(/(^|-)(\w)/g, (_, separator, letter) => `${separator}${letter.toUpperCase()}`)))]

function useExaminationData(resources) {
  const academic = useAcademic()
  const resourceKey = resources.join(',')
  const resourceNames = useMemo(() => resourceKey.split(',').filter(Boolean), [resourceKey])
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}:${resourceKey}:${attempt}`
  const [state, setState] = useState({ key: '', loading: true, error: '', exams: [], schedules: [], faculty: [], marks: [], halls: [] })
  useEffect(() => {
    let active = true
    if (!academic.selectedCollegeId) return undefined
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
    }
    Promise.allSettled(resourceNames.map(async name => [name, await jobs[name]()]))
      .then(results => {
        if (!active) return
        const next = { key: requestKey, loading: false, error: '', exams: [], schedules: [], faculty: [], marks: [], halls: [] }
        const failures = []
        for (const result of results) {
          if (result.status === 'rejected') {
            failures.push(result.reason?.backendMessage || result.reason?.message || 'A related examination service is unavailable.')
            continue
          }
          const [name, value] = result.value
          if (name === 'schedules') Object.assign(next, value)
          else next[name] = value.map ? value.map(record) : value
        }
        next.error = [...new Set(failures)].join(' ')
        setState(next)
      })
    return () => { active = false }
  }, [academic.selectedCollegeId, academic.selectedAcademicYearId, requestKey, resourceNames])
  const retry = () => setAttempt(value => value + 1)
  if (!academic.selectedCollegeId) return { loading: false, error: 'Select a college to load examination data.', exams: [], schedules: [], faculty: [], marks: [], halls: [], retry }
  return state.key === requestKey ? { ...state, retry } : { loading: true, error: '', exams: [], schedules: [], faculty: [], marks: [], halls: [], retry }
}

function useStudentDirectory() {
  const academic = useAcademic()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ scopeKey: '', students: [], loading: true, error: '' })
  const scopeKey = `${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}:${attempt}`
  useEffect(() => {
    let active = true
    if (!academic.selectedCollegeId) return undefined
    list('students', { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId || undefined })
      .then(students => { if (active) setState({ scopeKey, students: students.map(record), loading: false, error: '' }) })
      .catch(error => { if (active) setState({ scopeKey, students: [], loading: false, error: error?.backendMessage || error?.message || 'Student directory could not be loaded.' }) })
    return () => { active = false }
  }, [academic.selectedCollegeId, academic.selectedAcademicYearId, attempt])
  const retry = () => setAttempt(value => value + 1)
  if (!academic.selectedCollegeId) return { students: [], loading: false, error: 'Select a college to load student records.', retry }
  if (state.scopeKey !== scopeKey) return { students: [], loading: true, error: '', retry }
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
  const { schedules, loading, error, retry } = useExaminationData(['schedules'])
  const filtered = useMemo(() => schedules.filter(item => matches(item, query, ['examName', 'subjectName', 'subjectCode', 'courseName', 'branchName', 'semesterName'])
    && (status === 'all' || status === 'mapped')), [schedules, query, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION SETUP" title="Subject & Course Mapping" subtitle="Review saved course and subject mappings; create and edit them in the existing timetable workflow." action={<Link className="exam-dedicated__action-link" to="/staff-portal/exam-examinations">Manage mappings</Link>} />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search course, semester or subject" statuses={['All', 'Mapped']} />
      <section className="exam-dedicated__panel">
        <div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Course / branch</th><th>Semester</th><th>Subject</th><th>Session date</th><th>Mapping status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId ?? `${item.examId}-${item.subjectId}`}><td>{display(item.examName)}</td><td>{display(item.courseName || item.branchName || item.courseCode)}</td><td>{display(item.semesterName || item.semesterId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.examDate || item.scheduledDate)}</td><td>Mapped</td></tr>)}</tbody></table></div>
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No saved subject mappings match the current search and filter.</p>}
        <DataState loading={loading} error={error} label="subject mapping records" onRetry={retry} />
      </section>
    </main>
  )
}

export function ExamRegistrationScreen() {
  const unavailable = 'Registration and eligibility cannot be filtered until the backend exposes scoped registration records.'
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION SETUP" title="Exam Registration & Eligibility" subtitle="Review student eligibility and examination registration status." />
      <FilterBar query="" setQuery={() => {}} status="all" setStatus={() => {}} placeholder="Search student or examination" statuses={['All']} disabled disabledReason={unavailable} />
      <section className="exam-dedicated__toolbar">
        <label><span>Eligibility</span><select value="all" disabled title={unavailable}><option value="all">Unavailable</option></select></label>
      </section>
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Student</th><th>Examination</th><th>Eligibility</th><th>Registration</th><th>Action</th></tr></thead><tbody><tr><td colSpan="5" className="exam-dedicated__empty">No live registration records are available.</td></tr></tbody></table></div></section>
      <Unavailable dependency="No scoped registration or eligibility API exists in the current frontend contract. Search, status, eligibility, and registration actions are disabled; no student data is fabricated." />
    </main>
  )
}

export function StudentExamRecordsScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { students, loading: studentsLoading, error: studentsError, retry: retryStudents } = useStudentDirectory()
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
    setLoading(true); setError('')
    try {
      const response = await call(`results/student/${encodeURIComponent(studentId)}`)
      setRecords(resultRows(response)); setLoaded(true)
    } catch (requestError) { setError(requestError?.backendMessage || requestError?.message || 'Student examination history could not be loaded.') }
    finally { setLoading(false) }
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION SETUP" title="Student Exam Records" subtitle="Search student examination history and record details." />
      <section className="exam-dedicated__toolbar"><label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search student records" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search student or roll number" /></label><label><span>Student</span><select value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select student</option>{filteredStudents.map(item => <option key={item.studentId ?? item.id} value={item.studentId ?? item.id}>{item.studentName || item.fullName || item.name || `Student ${item.studentId ?? item.id}`} · {item.rollNumber || item.admissionNumber || item.studentCode || item.studentId || item.id}</option>)}</select></label><label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{availableStatuses.map(item => <option key={item} value={item === 'All' ? 'all' : item}>{item}</option>)}</select></label><button type="button" disabled={!studentId || loading || studentsLoading} onClick={loadRecords}>{loading ? 'Loading…' : 'Load student history'}</button></section>
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Marks</th><th>Grade</th><th>Result status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.resultId ?? item.examResultId ?? `${item.examId}-${item.subjectId}`}><td>{display(item.examName || item.examId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.totalMarks)}</td><td>{display(item.grade || item.gradeName)}</td><td>{display(item.resultStatus || item.status || item.publicationStatus)}</td></tr>)}</tbody></table></div>
        {(studentsError || error) && <p className="exam-dedicated__notice is-error" role="alert">{studentsError || error} {studentsError && <button type="button" onClick={retryStudents}>Retry students</button>} {error && <button type="button" onClick={loadRecords} disabled={loading || !studentId}>Retry result history</button>}</p>}
        {studentsLoading || loading ? <p className="exam-dedicated__state" role="status">Loading student examination history…</p> : loaded && !filtered.length ? <p className="exam-dedicated__state">No result history is available for the selected student and filter.</p> : !loaded && !studentsError ? <p className="exam-dedicated__state">Select a student and load history from the existing result service.</p> : null}
      </section>
    </main>
  )
}

export function ExamStaffDirectoryScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { faculty, loading, error, retry } = useExaminationData(['faculty'])
  const [selectedStaff, setSelectedStaff] = useState(null)
  const filtered = useMemo(() => faculty.filter(person => {
    const available = String(person.employmentStatus || person.statusName || person.status || 'active').toLowerCase()
    return matches(person, query, ['name', 'fullName', 'facultyName', 'employeeId', 'departmentName', 'designation'])
      && (status === 'all' || (status === 'available' ? !/inactive|unavailable|left|terminated/.test(available) : /inactive|unavailable|left|terminated/.test(available)))
  }), [faculty, query, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="STAFF & DUTIES" title="Faculty / Staff Directory" subtitle="Find staff relevant to examination assignments." />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search name, department or employee ID" statuses={['All', 'Available', 'Unavailable']} />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Staff member</th><th>Department</th><th>Designation</th><th>Availability</th><th>Employee ID</th><th>Details</th></tr></thead><tbody>{filtered.map(person => <tr key={person.facultyId ?? person.id ?? person.employeeProfileId}><td>{display(person.fullName || person.facultyName || person.name || [person.firstName, person.lastName].filter(Boolean).join(' '))}</td><td>{display(person.departmentName || person.department || person.branchName)}</td><td>{display(person.designationName || person.designation || person.jobTitle)}</td><td>{display(person.employmentStatus || person.statusName || person.status)}</td><td>{display(person.employeeId || person.employeeCode)}</td><td><button type="button" onClick={() => setSelectedStaff(person)}>View details</button></td></tr>)}</tbody></table></div>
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
  const { schedules, loading, error, retry } = useExaminationData(['schedules'])
  const [selectedSchedule, setSelectedSchedule] = useState(null)
  const filtered = useMemo(() => schedules.filter(item => {
    const assigned = item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId
    return matches(item, query, ['examName', 'roomName', 'classroomName', 'invigilatorName', 'facultyName', 'subjectName'])
      && (status === 'all' || (status === 'assigned' ? Boolean(assigned) : !assigned))
  }), [schedules, query, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="STAFF & DUTIES" title="Invigilator Assignment" subtitle="Review saved session assignments and manage supported hall allocations." action={<Link className="exam-dedicated__action-link" to="/staff-portal/exam-halls">Manage assignments</Link>} />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search examination, hall or invigilator" statuses={['All', 'Assigned', 'Unassigned']} />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Hall</th><th>Date / session</th><th>Invigilator</th><th>Assignment</th><th>Details</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId}><td>{display(item.examName)}</td><td>{display(item.roomName || item.classroomName || item.classroomId)}</td><td>{display(item.examDate || item.scheduledDate)} · {display(item.sessionName || item.startTime)}</td><td>{display(item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId)}</td><td>{item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId ? 'Assigned' : 'Unassigned'}</td><td><button type="button" onClick={() => setSelectedSchedule(item)}>View details</button></td></tr>)}</tbody></table></div>
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No saved schedules match the current assignment filter.</p>}
        <DataState loading={loading} error={error} label="invigilation records" onRetry={retry} />
        <Unavailable dependency="Assignment edits and conflict checks need a supported invigilator assignment API. Saved schedule assignments are read-only here." />
      </section>
      {selectedSchedule && <DetailDialog title={selectedSchedule.examName || 'Examination duty'} onClose={() => setSelectedSchedule(null)} values={[["Subject", selectedSchedule.subjectName || selectedSchedule.subjectCode], ["Date", selectedSchedule.examDate || selectedSchedule.scheduledDate], ["Time", `${selectedSchedule.startTime || '—'} – ${selectedSchedule.endTime || '—'}`], ["Hall", selectedSchedule.roomName || selectedSchedule.classroomName || selectedSchedule.classroomId], ["Invigilator", selectedSchedule.invigilatorName || selectedSchedule.facultyName || selectedSchedule.invigilatorFacultyId || selectedSchedule.facultyId]]} />}
    </main>
  )
}

export function ExaminationDutyScheduleScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState('')
  const { schedules, loading, error, retry } = useExaminationData(['schedules'])
  const [selectedDuty, setSelectedDuty] = useState(null)
  const dutyStatusFor = item => item.dutyStatus || (item.invigilatorFacultyId || item.facultyId ? 'Assigned' : 'Unassigned')
  const statuses = useMemo(() => statusOptions(schedules.map(dutyStatusFor)), [schedules])
  const filtered = useMemo(() => schedules.filter(item => {
    const itemDate = String(item.examDate || item.scheduledDate || '').slice(0, 10)
    const dutyStatus = dutyStatusFor(item)
    return matches(item, query, ['examName', 'facultyName', 'invigilatorName', 'roomName', 'classroomName', 'subjectName'])
      && (!date || itemDate === date)
      && (status === 'all' || statusKey(dutyStatus) === status)
  }), [schedules, query, date, status])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="STAFF & DUTIES" title="Examination Duty Schedule" subtitle="Review faculty duties by date, session and hall." />
      <section className="exam-dedicated__toolbar">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search duties" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search duty, faculty or hall" /></label>
        <label><span>Duty date</span><input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(item => <option key={item} value={item === 'All' ? 'all' : statusKey(item)}>{item}</option>)}</select></label>
      </section>
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Date</th><th>Session</th><th>Hall</th><th>Faculty</th><th>Duty status</th><th>Details</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId}><td>{display(item.examDate || item.scheduledDate)}</td><td>{display(item.sessionName || item.startTime)}</td><td>{display(item.roomName || item.classroomName || item.classroomId)}</td><td>{display(item.invigilatorName || item.facultyName || item.invigilatorFacultyId || item.facultyId)}</td><td>{display(dutyStatusFor(item))}</td><td><button type="button" onClick={() => setSelectedDuty(item)}>View details</button></td></tr>)}</tbody></table></div>
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No saved duty records match the selected filters.</p>}
        <DataState loading={loading} error={error} label="duty schedule records" onRetry={retry} />
        <Unavailable dependency="Duty creation and reassignment require a supported duty-schedule API. Existing examination schedule assignments are shown read-only." />
      </section>
      {selectedDuty && <DetailDialog title={selectedDuty.examName || 'Examination duty'} onClose={() => setSelectedDuty(null)} values={[["Date", selectedDuty.examDate || selectedDuty.scheduledDate], ["Session", selectedDuty.sessionName || selectedDuty.startTime], ["Hall", selectedDuty.roomName || selectedDuty.classroomName || selectedDuty.classroomId], ["Faculty", selectedDuty.invigilatorName || selectedDuty.facultyName || selectedDuty.invigilatorFacultyId || selectedDuty.facultyId], ["Status", dutyStatusFor(selectedDuty)]]} />}
    </main>
  )
}

export function ExamAttendanceScreen() {
  const unavailable = 'Examination attendance filters require an exam-session attendance API.'
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION OPERATIONS" title="Exam Attendance & Absentees" subtitle="Review examination attendance and absentee information." />
      <FilterBar query="" setQuery={() => {}} status="all" setStatus={() => {}} placeholder="Search student or session" statuses={['All']} disabled disabledReason={unavailable} />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Student</th><th>Examination / subject</th><th>Session</th><th>Attendance</th><th>Remarks</th></tr></thead><tbody><tr><td colSpan="5" className="exam-dedicated__empty">No live examination attendance records are available.</td></tr></tbody></table></div></section>
      <Unavailable dependency="No exam-specific attendance read/write API is available. Search, attendance filters, and present/absent actions are disabled until that API is added." />
    </main>
  )
}

export function ExamMonitoringScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { schedules, halls, loading, error, retry } = useExaminationData(['schedules', 'halls'])
  const filtered = useMemo(() => schedules.filter(item => matches(item, query, ['examName', 'roomName', 'classroomName', 'subjectName', 'status'])
    && (status === 'all' || statusKey(item.status || 'upcoming') === status)), [schedules, query, status])
  const statuses = useMemo(() => statusOptions(schedules.map(item => item.status || 'Scheduled')), [schedules])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION OPERATIONS" title="Exam Day Monitoring" subtitle="Monitor scheduled sessions and operational status." />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search examination or hall" statuses={statuses} />
      <section className="exam-dedicated__monitor-grid">
        {[['Sessions', schedules.length], ['Hall allocations', halls.length], ['Unassigned invigilators', schedules.filter(item => !(item.invigilatorFacultyId || item.facultyId || item.invigilatorName)).length]].map(([label, value]) => <article key={label}><span>{label}</span><strong>{loading ? 'Loading…' : error ? 'Unavailable' : value}</strong></article>)}
      </section>
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Hall</th><th>Start</th><th>End</th><th>Status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.scheduleId ?? item.examScheduleId}><td>{display(item.examName)}</td><td>{display(item.subjectName || item.subjectCode)}</td><td>{display(item.roomName || item.classroomName || item.classroomId)}</td><td>{display(item.startTime)}</td><td>{display(item.endTime)}</td><td>{display(item.status || 'Scheduled')}</td></tr>)}</tbody></table></div>
        <DataState loading={loading} error={error} label="monitoring records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No examination sessions match the current filters.</p>}
        <Unavailable dependency="Incident status and live exam-day check-ins are not exposed by the available frontend API. Session and hall data above comes from saved schedules." />
      </section>
    </main>
  )
}

export function ExamIncidentsScreen() {
  const unavailable = 'Incident filters require a scoped incident records API.'
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EXAMINATION OPERATIONS" title="Incident & Malpractice Records" subtitle="Review and track examination incidents." action={<button type="button" disabled title={unavailable}>Record incident</button>} />
      <FilterBar query="" setQuery={() => {}} status="all" setStatus={() => {}} placeholder="Search incident, examination or student" statuses={['All']} disabled disabledReason={unavailable} />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Incident</th><th>Examination</th><th>Reported</th><th>Status</th><th>Action</th></tr></thead><tbody><tr><td colSpan="5" className="exam-dedicated__empty">No live incident records are available.</td></tr></tbody></table></div></section>
      <Unavailable dependency="No scoped incident/malpractice list or write API exists. Search, status, and incident recording controls are disabled until backend support is available." />
    </main>
  )
}

export function ExamEvaluationScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { marks, loading, error, retry } = useExaminationData(['marks'])
  const filtered = useMemo(() => marks.filter(item => matches(item, query, ['examName', 'subjectName', 'subjectCode', 'evaluatorName', 'status', 'approvalStatus'])
    && (status === 'all' || statusKey(item.status || item.approvalStatus || 'pending') === status)), [marks, query, status])
  const statuses = useMemo(() => statusOptions(marks.map(item => item.approvalStatus || item.status)), [marks])
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EVALUATION & RESULTS" title="Evaluation & Marks Tracking" subtitle="Track subject-wise evaluation progress." />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} placeholder="Search examination or subject" statuses={statuses} />
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Student records</th><th>Marks</th><th>Status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.markId ?? item.id}><td>{display(item.examName || item.examId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.studentName || item.studentId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.obtainedMarks)}</td><td>{display(item.approvalStatus || item.status || 'Entered')}</td></tr>)}</tbody></table></div>
        <DataState loading={loading} error={error} label="evaluation records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No evaluation records match the current filters.</p>}
        <Unavailable dependency="Marks entry and approval APIs require the backend's configured marks permissions. This screen shows existing records without attempting unsupported writes." />
      </section>
    </main>
  )
}

export function ExamResultsScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const { exams, loading: examsLoading, error: examsError, retry: retryExams } = useExaminationData(['exams'])
  const { students, loading: studentsLoading, error: studentsError, retry: retryStudents } = useStudentDirectory()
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
    setLoading(true); setError('')
    try {
      const response = await call(`results/student/${encodeURIComponent(studentId)}/exam/${encodeURIComponent(examId)}`)
      setRecords(resultRows(response)); setLoaded(true)
    } catch (requestError) { setError(requestError?.backendMessage || requestError?.message || 'Examination results could not be loaded.') }
    finally { setLoading(false) }
  }
  return (
    <main className="exam-dedicated">
      <Heading eyebrow="EVALUATION & RESULTS" title="Results Management" subtitle="Load official result details using the existing scoped student and examination result service." />
      <section className="exam-dedicated__toolbar"><label><span>Examination</span><select value={examId} onChange={event => setExamId(event.target.value)}><option value="">Select examination</option>{exams.map(item => <option key={rowId(item)} value={rowId(item)}>{item.examName || item.name || `Examination ${rowId(item)}`}</option>)}</select></label><label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search results" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search loaded results" /></label><label><span>Student</span><select value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select student</option>{students.map(item => <option key={item.studentId ?? item.id} value={item.studentId ?? item.id}>{item.studentName || item.fullName || item.name || `Student ${item.studentId ?? item.id}`} · {item.rollNumber || item.studentId || item.id}</option>)}</select></label><label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(item => <option key={item} value={item === 'All' ? 'all' : statusKey(item)}>{item}</option>)}</select></label><button type="button" disabled={!examId || !studentId || loading || examsLoading || studentsLoading} onClick={loadResult}>{loading ? 'Loading…' : 'Load result'}</button></section>
      <section className="exam-dedicated__panel"><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Student</th><th>Subject</th><th>Marks</th><th>Result status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.resultId ?? item.examResultId ?? `${item.examId}-${item.subjectId}`}><td>{display(item.examName || item.examId)}</td><td>{display(item.studentName || item.studentId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.totalMarks)}</td><td>{display(item.resultStatus || item.status || item.publicationStatus)}</td></tr>)}</tbody></table></div>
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
  const { marks, loading, error, retry } = useExaminationData(['marks'])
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
      <section className="exam-dedicated__toolbar">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search reports" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search report" /></label>
        <label><span>Status</span><select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(item => <option key={item} value={item === 'All' ? 'all' : statusKey(item)}>{item}</option>)}</select></label>
        <label><span>Output</span><select value={format} onChange={event => setFormat(event.target.value)}><option value="preview">Preview</option><option value="csv">CSV</option></select></label>
        <button type="button" onClick={exportCsv} disabled={loading || Boolean(error) || !filtered.length || format !== 'csv'} title={format !== 'csv' ? 'Choose CSV output to enable export.' : !filtered.length ? 'No live records match the selected filters.' : undefined}>Export CSV</button>
      </section>
      <section className="exam-dedicated__panel"><header className="exam-dedicated__panel-heading"><div><h2>Marks report preview</h2><p>{filtered.length} live mark record(s) in the selected view</p></div></header><div className="exam-dedicated__table-wrap"><table><thead><tr><th>Examination</th><th>Student</th><th>Subject</th><th>Marks</th><th>Status</th></tr></thead><tbody>{filtered.map(item => <tr key={item.markId ?? item.id}><td>{display(item.examName || item.examId)}</td><td>{display(item.studentName || item.studentId)}</td><td>{display(item.subjectName || item.subjectCode || item.subjectId)}</td><td>{display(item.marksObtained ?? item.marks ?? item.obtainedMarks)}</td><td>{display(item.approvalStatus || item.status)}</td></tr>)}</tbody></table></div>
        <DataState loading={loading} error={error} label="report records" onRetry={retry} />
        {!loading && !error && !filtered.length && <p className="exam-dedicated__state">No report records match the current filters.</p>}
      </section>
    </main>
  )
}
