import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiAward, FiBarChart2, FiBookOpen, FiCalendar, FiDownload, FiSearch, FiUser } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest, profileApi } from '../../api/apiEndpoints'
import { downloadText } from './campusDownloads'
import './my-academics.css'

const text = value => value == null || String(value).trim() === '' ? '—' : String(value)
const photoUrl = path => !path || /^(data:|https?:\/\/)/i.test(path) ? path : `${import.meta.env.DEV ? '' : API_BASE_URL}/${String(path).replace(/^\/+/, '')}`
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
  if (error.code === 'STUDENT_RECORD_UNAVAILABLE' || error.code === 'ACADEMIC_ASSIGNMENT_REQUIRED') {
    return error.backendMessage || error.message
  }
  if (error.status === 404) return 'The Subjects API is unavailable. Check that the backend update is running.'
  return 'Unable to load your subjects. Please try again.'
}

function downloadSubjects(rows) {
  const csvCell = value => `"${String(value ?? '').replace(/^(?:\s*[=+@-]|[\t\r\n])/, "'$&").replaceAll('"', '""')}"`
  const values = [
    ['Subject Code', 'Subject Name', 'Type', 'Credits', 'Faculty', 'Internal Marks', 'Status'],
    ...rows.map(row => [row.subjectCode, row.subjectName, subjectType(row.subjectType), row.credits, row.facultyName, row.internalMark, 'Active']),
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
    authenticatedRequest(`${API_BASE_URL}/api/v1/student-portal/subjects`, { suppressApiFailureNotice: true })
      .then(response => {
        if (!Array.isArray(response?.data)) throw new Error('Missing subject list')
        if (!active) return
        setSubjects({
          loading: false,
          rows: response.data,
          semesterName: response.academicScope?.semesterName,
          error: '',
        })
        if (!response.data.length) return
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
        if (active) setSubjects({ loading: false, rows: [], semesterName: '', error: subjectErrorMessage(error) })
      })
    return () => { active = false }
  }, [subjectRetry])

  if (state.loading) return <main className="my-academics"><p role="status">Loading academic information…</p></main>
  if (state.error) return <main className="my-academics"><div role="alert" className="my-academics-alert">{state.error} <button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div></main>
  const profile = state.profile
  const subjectsLoaded = !subjects.loading && !subjects.error
  const availableTypes = [...new Set(subjects.rows.map(row => row.subjectType).filter(Boolean))]
  const selectedType = availableTypes.includes(typeFilter) ? typeFilter : ''
  const term = search.trim().toLowerCase()
  const visibleSubjects = subjects.rows.filter(row =>
    (!selectedType || row.subjectType === selectedType) &&
    [row.subjectCode, row.subjectName].some(value => String(value ?? '').toLowerCase().includes(term))
  ).map(row => ({ ...row, internalMark: internalMarks.bySubject.get(String(row.subjectId)) }))
  const totalCredits = subjectsLoaded &&
    subjects.rows.every(row => row.credits != null && Number.isFinite(Number(row.credits)))
    ? subjects.rows.reduce((sum, row) => sum + Number(row.credits), 0)
    : null
  return <main className="my-academics">
    <nav className="my-academics-breadcrumb" aria-label="Breadcrumb"><Link to="/student-portal/dashboard">Dashboard</Link><span aria-hidden="true">›</span><strong>My Academics</strong></nav>
    <header className="my-academics-header"><span className="my-academics-header-icon"><FiAward aria-hidden="true" /></span><div><h1>My Academics</h1><p>Your academic details and performance overview.</p></div></header>
    <section className="my-academics-card my-academics-overview" aria-labelledby="academic-overview-title">
      <h2 id="academic-overview-title"><FiUser aria-hidden="true" /> Student Academic Overview</h2>
      <div className="my-academics-overview-grid"><div className="my-academics-person"><div className="my-academics-avatar">{profile.profileImagePath ? <img src={photoUrl(profile.profileImagePath)} alt={`${profile.fullName || 'Student'} profile`} /> : <FiUser aria-label="Profile photo unavailable" />}</div><div><strong>{text(profile.fullName)}</strong><dl><Detail label="Registration number" value={profile.registrationNumber} /><Detail label="Roll number" value={profile.rollNumber} /><Detail label="Admission number" value={profile.admissionNumber} /></dl></div></div>
        <dl><Detail label="Course" value={profile.course} /><Detail label="Department" value={profile.department} /><Detail label="Branch" value={profile.branch} /><Detail label="Academic year" value={profile.academicYear} /></dl>
        <dl><Detail label="Current semester" value={profile.semester} /><Detail label="Section" value={profile.section} /><Detail label="Admission year" value={profile.admissionYear} /><Detail label="Status" value={profile.academicStatus} /></dl>
      </div>
    </section>
    <section className="my-academics-metrics" aria-label="Academic summary"><AcademicMetric icon={FiBookOpen} title="Total Subjects" description="Current semester" tone="blue" value={subjectsLoaded ? subjects.rows.length : null} /><AcademicMetric icon={FiAward} title="Total Credits" description="Registered credits" tone="green" value={totalCredits} /><AcademicMetric icon={FiBarChart2} title="Current SGPA" description="Not published" tone="purple" /><AcademicMetric icon={FiCalendar} title="Attendance" description="This semester" tone="orange" /></section>
    <section className="my-academics-card my-academics-subjects" aria-labelledby="subject-details-title">
      <header className="my-academics-section-header">
        <h2 id="subject-details-title"><FiBookOpen aria-hidden="true" /> Subject Details</h2>
        <div className="my-academics-controls">
          <label><span className="my-academics-sr">Semester</span><select disabled><option>{subjects.semesterName || profile.semester || 'Semester'}</option></select></label>
          <label><span className="my-academics-sr">Subject type</span><select value={selectedType} onChange={event => setTypeFilter(event.target.value)} disabled={!availableTypes.length}>
            <option value="">All subject types</option>
            {availableTypes.map(type => <option key={type} value={type}>{subjectType(type)}</option>)}
          </select></label>
          <label className="my-academics-search"><FiSearch aria-hidden="true" /><span className="my-academics-sr">Search subjects</span><input placeholder="Search subjects" value={search} onChange={event => setSearch(event.target.value)} disabled={!subjects.rows.length} /></label>
          <button type="button" disabled={!visibleSubjects.length} onClick={() => downloadSubjects(visibleSubjects)}><FiDownload aria-hidden="true" /> Download List</button>
        </div>
      </header>
      {subjects.error && <div role="alert" className="my-academics-alert">{subjects.error} <button type="button" onClick={() => setSubjectRetry(value => value + 1)}>Retry</button></div>}
      {internalMarks.error && <p role="status">{internalMarks.error}</p>}
      <div className="my-academics-table-scroll">
        <table>
          <thead><tr>{subjectColumns.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>
            {subjects.loading && <tr><td colSpan={subjectColumns.length} className="my-academics-empty"><span role="status">Loading subjects…</span></td></tr>}
            {subjectsLoaded && !visibleSubjects.length && <tr><td colSpan={subjectColumns.length} className="my-academics-empty">{subjects.rows.length ? 'No subjects match your filters.' : 'No subjects are assigned for your current semester.'}</td></tr>}
            {visibleSubjects.map((row, index) => <tr key={row.subjectId}>
              <td>{index + 1}</td>
              <td>{text(row.subjectCode)}</td>
              <td>{text(row.subjectName)}</td>
              <td>{text(subjectType(row.subjectType))}</td>
              <td>{text(row.credits)}</td>
              <td>{text(row.facultyName)}</td><td>{text(row.internalMark)}</td><td>Active</td><td>—</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>
    <div className="my-academics-bottom"><section className="my-academics-card" aria-labelledby="academic-history-title"><h2 id="academic-history-title"><FiBarChart2 aria-hidden="true" /> Semester-wise Academic History</h2><div className="my-academics-table-scroll"><table><thead><tr>{['Semester', 'Academic Year', 'Total Subjects', 'Total Credits', 'SGPA', 'Result', 'Backlogs'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody><tr><td colSpan={7} className="my-academics-empty">Published semester history is not available yet.</td></tr></tbody></table></div></section>
      <section className="my-academics-card my-academics-course" aria-labelledby="course-overview-title"><h2 id="course-overview-title"><FiBookOpen aria-hidden="true" /> Course Overview</h2><dl><Detail label="Degree" value={profile.course} /><Detail label="Department" value={profile.department} /><Detail label="Branch" value={profile.branch} /><Detail label="Duration" /><Detail label="Total semesters" /><Detail label="Curriculum" /></dl><button type="button" disabled title="Curriculum data is unavailable">View Curriculum</button></section>
    </div>
  </main>
}

