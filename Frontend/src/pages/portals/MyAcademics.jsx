import { sectionAssignmentNotice } from './studentAcademicStatus.js'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiAward, FiBarChart2, FiBookOpen, FiCalendar, FiDownload, FiSearch, FiUser } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest, profileApi, studentAttendanceApi, studentExaminationApi } from '../../api/apiEndpoints'
import { downloadText } from './campusDownloads'
import { academicHistory, academicNumber, currentSemesterAttendance, currentSemesterResult, needsResultExamMetadata, withResultExamMetadata } from './studentAcademicSummary.js'
import './my-academics.css'

const text = value => value == null || String(value).trim() === '' ? '—' : String(value)
const subjectTypes = { THEORY: 'Theory', PRACTICAL: 'Practical', LAB: 'Lab' }
const subjectType = value => subjectTypes[value] || value
const subjectColumns = ['S.No', 'Subject Code', 'Subject Name', 'Type', 'Credits', 'Faculty', 'Internal Marks', 'Status', 'Action']

function formatInternalMark(mark) {
  if (mark?.isAbsent) return 'Absent'
  if (mark?.marksObtained == null) return ''
  return mark.maximumMarks == null ? String(mark.marksObtained) : `${mark.marksObtained} / ${mark.maximumMarks}`
}

function subjectErrorMessage(error) {
  if (error.status === 403) return 'Access to subjects was denied. Ask your college administrator to check your Subjects view permission and college access.'
  if (error.code === 'STUDENT_RECORD_UNAVAILABLE') {
    return error.backendMessage || error.message
  }
  if (error.status === 404) return 'The Subjects API is unavailable. Check that the backend update is running.'
  return 'Unable to load your subjects. Please try again.'
}

function downloadSubjects(rows) {
  const csvCell = value => `"${String(value ?? '').replace(/^(?:\s*[=+@-]|[\t\r\n])/, "'$&").replaceAll('"', '""')}"`
  const values = [
    ['Subject Code', 'Subject Name', 'Type', 'Credits', 'Faculty', 'Internal Marks', 'Status'],
    ...rows.map(row => [row.subjectCode, row.subjectName, subjectType(row.subjectType), row.credits, row.facultyName, row.internalMark, row.status]),
  ]
  const csv = values.map(row => row.map(csvCell).join(',')).join('\r\n')
  downloadText(`\uFEFF${csv}`, 'my-subjects.csv', 'text/csv;charset=utf-8')
}

function Detail({ label, value }) {
  return <div className="my-academics-detail"><dt>{label}</dt><dd>{text(value)}</dd></div>
}

function AcademicMetric({ icon: Icon, title, description, tone, value }) {
  return <article className={`my-academics-metric my-academics-metric--${tone}`}><span className="my-academics-metric-icon"><Icon aria-hidden="true" /></span><div><span>{title}</span><strong>{text(value)}</strong><small>{description}</small></div><FiArrowRight className="my-academics-metric-arrow" aria-hidden="true" /></article>
}

export default function MyAcademics() {
  const [state, setState] = useState({ loading: true, profile: null, error: '' })
  const [retry, setRetry] = useState(0)
  const [subjects, setSubjects] = useState({ loading: true, rows: [], semesterName: '', error: '' })
  const [internalMarks, setInternalMarks] = useState({ bySubject: new Map(), error: '' })
  const [subjectRetry, setSubjectRetry] = useState(0)
  const [selectedSemester, setSelectedSemester] = useState('')
  const [semesterSubjects, setSemesterSubjects] = useState(null)
  const [semesterAttempt, setSemesterAttempt] = useState(0)
  const [attendance, setAttendance] = useState({ value: null, state: 'idle' })
  const [history, setHistory] = useState({ rows: [], state: 'idle' })
  const [historyAttempt, setHistoryAttempt] = useState(0)
  const [attendanceAttempt, setAttendanceAttempt] = useState(0)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  useEffect(() => {
    let active = true
    setState({ loading: true, profile: null, error: '' })
    profileApi.getProfile().then(profile => { if (active) setState({ loading: false, profile, error: '' }) })
      .catch(error => { if (active) setState({ loading: false, profile: null, error: error.message || 'Unable to load your academic information.' }) })
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    let active = true
    setSubjects({ loading: true, rows: [], semesterName: '', error: '' })
    setInternalMarks({ bySubject: new Map(), error: '' })
    authenticatedRequest(`${API_BASE_URL}/api/v1/student-portal/subjects?includeOverview=true`, { suppressApiFailureNotice: true })
      .then(response => {
        if (!Array.isArray(response?.data)) throw new Error('Missing subject list')
        if (!active) return
        const sectionPending = sectionAssignmentNotice({ code: response.code, backendMessage: response.message })
        setSubjects({
          loading: false,
          sectionPending,
          overview: response.academicOverview ?? response.academicScope,
          rows: response.data,
          semesterName: response.academicScope?.semesterName,
          scope: response.academicScope,
          semesterOptions: Array.isArray(response.semesterOptions) ? response.semesterOptions : [],
          error: '',
        })
        if (sectionPending || !response.data.length) return
        authenticatedRequest(`${API_BASE_URL}/api/v1/results/student/me/internal-marks`, { suppressApiFailureNotice: true })
          .then(marks => {
            if (!Array.isArray(marks?.data)) throw new Error('Missing internal marks')
            if (active) setInternalMarks({
              bySubject: new Map(marks.data.map(mark => [String(mark.subjectId), formatInternalMark(mark)])),
              error: '',
            })
          })
          .catch(error => {
            if (active) setInternalMarks({
              bySubject: new Map(),
              error: error.status === 403
                ? 'Internal marks require Results view permission.'
                : 'Could not load internal marks.',
            })
          })
      })
      .catch(error => {
        if (!active) return
        const sectionPending = sectionAssignmentNotice(error)
        setSubjects({ loading: false, rows: [], semesterName: '', sectionPending, error: sectionPending ? '' : subjectErrorMessage(error) })
      })
    return () => { active = false }
  }, [subjectRetry])

  const scope = subjects.scope
  const currentSemester = scope?.semesterNumber == null ? '' : String(scope.semesterNumber)
  const semesterOptions = subjects.semesterOptions ?? []
  const semesterValue = semesterOptions.some(option => String(option.semesterNumber) === selectedSemester)
    ? selectedSemester : currentSemester
  const viewingAnotherSemester = Boolean(semesterValue && semesterValue !== currentSemester)
  const requestedSemester = viewingAnotherSemester ? semesterValue : ''

  useEffect(() => {
    if (!requestedSemester) return
    const controller = new AbortController()
    const semesterNumber = requestedSemester
    authenticatedRequest(`${API_BASE_URL}/api/v1/student-portal/subjects?semesterNumber=${encodeURIComponent(semesterNumber)}`, {
      signal: controller.signal, suppressApiFailureNotice: true,
    }).then(response => {
      if (controller.signal.aborted) return
      if (!Array.isArray(response?.data) || !['upcoming', 'unconfigured', 'curriculum'].includes(response.semesterStatus)) {
        throw new Error('Missing semester subjects')
      }
      setSemesterSubjects({ semesterNumber, attempt: semesterAttempt, rows: response.semesterStatus === 'curriculum' ? response.data : [],
        status: response.semesterStatus, currentSemesterName: response.currentSemesterName })
    }).catch(error => {
      if (!controller.signal.aborted) {
        setSemesterSubjects({ semesterNumber, attempt: semesterAttempt, rows: [], error: subjectErrorMessage(error) })
      }
    })
    return () => controller.abort()
  }, [requestedSemester, semesterAttempt])

  const studentId = state.profile?.studentId
  useEffect(() => {
    let active = true
    setAttendance({ value: null, state: scope ? 'loading' : 'idle' })
    if (!scope?.academicYearId || !scope?.semesterId) return
    studentAttendanceApi.getMine().then(rows => {
      if (!Array.isArray(rows)) throw new Error('Invalid attendance response')
      if (active) setAttendance({ value: currentSemesterAttendance(rows, scope), state: 'ready' })
    }).catch(() => { if (active) setAttendance({ value: null, state: 'error' }) })
    return () => { active = false }
  }, [scope, attendanceAttempt])

  useEffect(() => {
    setHistory({ rows: [], state: studentId ? 'loading' : 'idle' })
    if (!studentId) return
    let active = true
    studentExaminationApi.getPublishedResults(studentId).then(async results => {
      if (!Array.isArray(results)) throw new Error('Invalid results response')
      if (!active) return
      const needsMetadata = needsResultExamMetadata(results)
      const exams = needsMetadata ? await studentExaminationApi.getExams().catch(() => []) : []
      const records = withResultExamMetadata(results, Array.isArray(exams) ? exams : [])
      if (active) setHistory({
        rows: academicHistory(records),
        hasPublishedExams: records.length > 0,
        missingExamMetadata: needsResultExamMetadata(records),
        state: 'ready',
      })
    }).catch(() => { if (active) setHistory({ rows: [], state: 'error' }) })
    return () => { active = false }
  }, [studentId, historyAttempt])

  if (state.loading) return <main className="my-academics"><p role="status">Loading academic information…</p></main>
  if (state.error) return <main className="my-academics"><div role="alert" className="my-academics-alert">{state.error} <button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div></main>
  const profile = state.profile
  const currentResult = currentSemesterResult(history.rows, scope)
  const academicOverview = subjects.overview
  const admissionDateYear = /^([1-9]\d{3})-\d{2}-\d{2}(?:T|$)/.exec(profile.admissionDate || '')?.[1]
  const admissionYear = academicOverview?.admissionYear || profile.admissionYear || admissionDateYear
  const duration = academicNumber(academicOverview?.courseDurationYears) || academicNumber(profile.courseDurationYears)
  const totalSemesters = academicNumber(academicOverview?.courseTotalSemesters) || academicNumber(profile.courseTotalSemesters)
  const sectionName = academicOverview?.sectionName ||
    (subjects.sectionPending ? 'Assignment pending' : profile.section || profile.sectionName)
  const promotedSemester = /promoted to (Semester [1-9]\d*)/i.exec(subjects.sectionPending?.title || '')?.[1]
  const currentSemesterName = academicOverview?.semesterName || promotedSemester ||
    (subjects.sectionPending ? null : profile.semester || profile.semesterName)
  const subjectsLoaded = !subjects.loading && !subjects.error && !subjects.sectionPending
  const alternate = semesterSubjects?.semesterNumber === requestedSemester && semesterSubjects.attempt === semesterAttempt
    ? semesterSubjects : null
  const tableRows = viewingAnotherSemester ? (alternate?.rows ?? []) : subjects.rows
  const tableLoading = viewingAnotherSemester ? !alternate : subjects.loading
  const tableLoaded = viewingAnotherSemester ? Boolean(alternate && !alternate.error) : subjectsLoaded
  const availableTypes = [...new Set(tableRows.map(row => row.subjectType).filter(Boolean))]
  const selectedType = availableTypes.includes(typeFilter) ? typeFilter : ''
  const term = search.trim().toLowerCase()
  const visibleSubjects = tableRows.filter(row =>
    (!selectedType || row.subjectType === selectedType) &&
    [row.subjectCode, row.subjectName].some(value => String(value ?? '').toLowerCase().includes(term))
  ).map(row => ({
    ...row,
    status: viewingAnotherSemester ? 'Curriculum' : 'Active',
    internalMark: viewingAnotherSemester ? null : internalMarks.bySubject.get(String(row.subjectId)),
  }))
  const totalCredits = subjectsLoaded &&
    subjects.rows.every(row => row.credits != null && Number.isFinite(Number(row.credits)))
    ? subjects.rows.reduce((sum, row) => sum + Number(row.credits), 0)
    : null
  return <main className="my-academics">
    <nav className="my-academics-breadcrumb" aria-label="Breadcrumb"><Link to="/student-portal/dashboard">Dashboard</Link><span aria-hidden="true">›</span><strong>My Academics</strong></nav>
    <header className="my-academics-header"><span className="my-academics-header-icon"><FiAward aria-hidden="true" /></span><div><h1>My Academics</h1><p>Your academic details and performance overview.</p></div></header>
    <section className="my-academics-card my-academics-overview" aria-labelledby="academic-overview-title">
      <h2 id="academic-overview-title"><FiUser aria-hidden="true" /> Student Academic Overview</h2>
      <div className="my-academics-overview-grid"><div className="my-academics-person"><div><strong>{text(profile.fullName)}</strong><dl><Detail label="Registration number" value={profile.registrationNumber} /><Detail label="Roll number" value={profile.rollNumber} /><Detail label="Admission number" value={profile.admissionNumber} /></dl></div></div>
        <dl><Detail label="Course" value={profile.course} /><Detail label="Department" value={profile.department} /><Detail label="Branch" value={profile.branch} /><Detail label="Academic year" value={academicOverview?.academicYearName || profile.academicYear || profile.academicYearName} /></dl>
        <dl><Detail label="Current semester" value={currentSemesterName} /><Detail label="Section" value={sectionName} /><Detail label="Admission year" value={admissionYear} /><Detail label="Status" value={profile.academicStatus} /></dl>
      </div>
    </section>
    <section className="my-academics-metrics" aria-label="Academic summary">
      <AcademicMetric icon={FiBookOpen} title="Total Subjects" description="Current semester" tone="blue" value={subjectsLoaded ? subjects.rows.length : null} />
      <AcademicMetric icon={FiAward} title="Total Credits" description="Registered credits" tone="green" value={totalCredits} />
      <AcademicMetric icon={FiCalendar} title="Attendance"
        description={attendance.state === 'loading' ? 'Loading attendance…' : attendance.state === 'error'
          ? <button type="button" onClick={() => setAttendanceAttempt(value => value + 1)}>Retry attendance</button>
          : attendance.value != null ? 'This semester' : scope ? 'No attendance recorded this semester' : 'Current semester'}
        tone="orange" value={attendance.value} />
      <AcademicMetric icon={FiBarChart2} title="Current SGPA"
        description={history.state === 'loading' ? 'Loading results…' : history.state === 'error' ? 'Could not load results'
          : currentResult?.sgpa != null ? 'Published result' : 'No published semester SGPA'}
        tone="purple" value={currentResult?.sgpa} />
    </section>
    <section className="my-academics-card my-academics-subjects" aria-labelledby="subject-details-title">
      <header className="my-academics-section-header">
        <h2 id="subject-details-title"><FiBookOpen aria-hidden="true" /> Subject Details</h2>
        <div className="my-academics-controls">
          <label><span className="my-academics-sr">Semester</span>
            <select value={semesterValue} disabled={semesterOptions.length === 0} onChange={event => {
              setSelectedSemester(event.target.value)
              setSemesterSubjects(null)
              setSearch('')
              setTypeFilter('')
            }}>
              {semesterOptions.length ? semesterOptions.map(option =>
                <option key={option.semesterNumber} value={option.semesterNumber}>{option.semesterName}</option>
              ) : <option value={semesterValue}>{currentSemesterName || 'Semester'}</option>}
            </select>
          </label>
          <label><span className="my-academics-sr">Subject type</span><select value={selectedType} onChange={event => setTypeFilter(event.target.value)} disabled={!availableTypes.length}>
            <option value="">All subject types</option>
            {availableTypes.map(type => <option key={type} value={type}>{subjectType(type)}</option>)}
          </select></label>
          <label className="my-academics-search"><FiSearch aria-hidden="true" /><span className="my-academics-sr">Search subjects</span><input placeholder="Search subjects" value={search} onChange={event => setSearch(event.target.value)} disabled={!tableRows.length} /></label>
          <button type="button" disabled={!visibleSubjects.length} onClick={() => downloadSubjects(visibleSubjects)}><FiDownload aria-hidden="true" /> Download List</button>
        </div>
      </header>
      {subjects.sectionPending && <div role="status" className="my-academics-empty"><strong>{subjects.sectionPending.title}</strong><p>{subjects.sectionPending.detail}</p></div>}
      {subjects.error && <div role="alert" className="my-academics-alert">{subjects.error} <button type="button" onClick={() => setSubjectRetry(value => value + 1)}>Retry</button></div>}
      {!viewingAnotherSemester && internalMarks.error && <p role="status">{internalMarks.error}</p>}
      {alternate?.error && <div role="alert" className="my-academics-alert">
        {alternate.error} <button type="button" onClick={() => setSemesterAttempt(value => value + 1)}>Retry</button>
      </div>}
      <div className="my-academics-table-scroll">
        <table>
          <thead><tr>{subjectColumns.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>
            {tableLoading && <tr><td colSpan={subjectColumns.length} className="my-academics-empty"><span role="status">Loading subjects…</span></td></tr>}
            {tableLoaded && !visibleSubjects.length && <tr><td colSpan={subjectColumns.length} className="my-academics-empty">
              {alternate?.status === 'upcoming'
                ? <span role="status">You are currently in {alternate.currentSemesterName || subjects.semesterName || profile.semester}. Subjects for the selected semester have not been published yet.</span>
                : tableRows.length ? 'No subjects match your filters.'
                  : viewingAnotherSemester ? 'No curriculum subjects are configured for this semester.'
                    : 'No subjects are assigned for your current semester.'}
            </td></tr>}
            {visibleSubjects.map((row, index) => <tr key={row.subjectId}>
              <td>{index + 1}</td>
              <td>{text(row.subjectCode)}</td>
              <td>{text(row.subjectName)}</td>
              <td>{text(subjectType(row.subjectType))}</td>
              <td>{text(row.credits)}</td>
              <td>{text(row.facultyName)}</td><td>{text(row.internalMark)}</td><td>{row.status}</td><td>—</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>
    <div className="my-academics-bottom">
      <section className="my-academics-card" aria-labelledby="academic-history-title">
        <h2 id="academic-history-title"><FiBarChart2 aria-hidden="true" /> Semester-wise Academic History</h2>
        <div className="my-academics-table-scroll"><table>
          <thead><tr>{['Semester', 'Academic Year', 'Total Subjects', 'Total Credits', 'SGPA', 'Result', 'Backlogs']
            .map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{history.rows.length ? history.rows.map(row => <tr key={row.id}>
            <td>{text(row.semesterName)}</td><td>{text(row.academicYearName)}</td>
            <td>{text(row.totalSubjects)}</td><td>{text(row.totalCredits)}</td><td>{text(row.sgpa)}</td>
            <td>{text(row.result)}</td><td>{text(row.backlogs)}</td>
          </tr>) : <tr><td colSpan={7} className="my-academics-empty">
            {history.state === 'loading' ? <span role="status">Loading published semester results…</span>
              : history.state === 'error' ? <span role="alert">Could not load semester history. <button type="button" onClick={() => setHistoryAttempt(value => value + 1)}>Retry results</button></span>
              : history.missingExamMetadata ? 'Published results are available in Grades & Reports. Some exam records are missing semester or exam type details.'
              : history.hasPublishedExams ? 'Published exam results are available in Grades & Reports. No end-semester result is available yet.'
              : 'No published semester results yet.'}
          </td></tr>}</tbody>
        </table></div>
      </section>
      <section className="my-academics-card my-academics-course" aria-labelledby="course-overview-title">
        <h2 id="course-overview-title"><FiBookOpen aria-hidden="true" /> Course Overview</h2>
        <dl>
          <Detail label="Degree" value={profile.course || profile.courseName} />
          <Detail label="Department" value={profile.department || profile.departmentName} />
          <Detail label="Branch" value={profile.branch || profile.branchName} />
          <Detail label="Duration" value={duration > 0 ? `${duration} ${duration === 1 ? 'year' : 'years'}` : null} />
          <Detail label="Total semesters" value={totalSemesters > 0 ? totalSemesters : null} />
        </dl>
        <Link to="/student-portal/syllabus">View Curriculum <FiArrowRight aria-hidden="true" /></Link>
      </section>
    </div>
  </main>
}
