import { useCallback, useEffect, useMemo, useState } from 'react'
import { authenticatedRequest, API_BASE_URL, profileApi } from '../../api/apiEndpoints.js'
import { syllabusApi } from '../../services/syllabusApi.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'
import { BookOpen, Download, GraduationCap, Layers3, Award, Clock3, CircleCheck, RefreshCw, FileText, Search } from 'lucide-react'
import './SyllabusPortalView.css'

const value = (row, ...keys) => {
  for (const key of keys) {
    const result = row?.[key] ?? row?.[key[0]?.toUpperCase() + key.slice(1)]
    if (result !== undefined && result !== null && result !== '') return result
  }
  return ''
}
const unwrap = result => result?.data ?? result
const friendlyError = error => error?.status === 401 ? 'Your session has expired. Sign in again.' : error?.status === 403 ? 'Your account cannot access these academic records.' : error?.message || 'Syllabus information could not be loaded.'
const monthYear = date => {
  if (!date) return ''
  const parsed = new Date(date)
  return Number.isNaN(parsed.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(parsed)
}

export default function SyllabusPortalView({ role = 'student' }) {
  return role === 'student' ? <StudentSyllabusDashboard role={role} /> : <PublishedSyllabusLibrary role={role} />
}

function StudentSyllabusDashboard({ role }) {
  const collegeId = selectedCollegeId()
  const [state, setState] = useState({ loading: true, profile: null, subjects: [], scope: null, syllabi: [], error: '' })
  const [semester, setSemester] = useState(1)
  const [downloading, setDownloading] = useState('')
  const [downloadError, setDownloadError] = useState('')

  const load = useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: '' }))
    try {
      const [profile, subjectResponse] = await Promise.all([
        profileApi.getProfile(),
        authenticatedRequest(API_BASE_URL + '/api/v1/student-portal/subjects'),
      ])
      const data = unwrap(subjectResponse)
      const scope = subjectResponse?.academicScope ?? data?.academicScope ?? null
      const subjects = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
      const syllabi = await syllabusApi.listPublished({
        collegeId,
        academicYearId: value(scope, 'academicYearId') || undefined,
        courseId: value(scope, 'courseId') || undefined,
        branchId: value(scope, 'branchId') || undefined,
        semesterId: value(scope, 'semesterId') || undefined,
      })
      const currentSemester = Number(value(scope, 'semesterNumber'))
      setSemester(currentSemester >= 1 && currentSemester <= 8 ? currentSemester : 1)
      setState({ loading: false, profile, subjects, scope, syllabi: Array.isArray(syllabi) ? syllabi : [], error: '' })
    } catch (error) {
      setState(current => ({ ...current, loading: false, error: friendlyError(error) }))
    }
  }, [collegeId])
  useEffect(() => { load() }, [load])

  const actualSemester = Number(value(state.scope, 'semesterNumber')) || semester
  const visibleSubjects = semester === actualSemester ? state.subjects : []
  const rows = useMemo(() => visibleSubjects.map(subject => {
    const subjectId = value(subject, 'subjectId', 'id')
    const record = state.syllabi.find(item => Number(value(item, 'subjectId')) === Number(subjectId) && Number(value(item, 'semesterId')) === Number(value(state.scope, 'semesterId')))
    const document = (value(record, 'documents', 'files') || []).find(file => value(file, 'documentId', 'id', 'fileId'))
    return { subject, record, document }
  }), [visibleSubjects, state.syllabi, state.scope])
  const credits = visibleSubjects.reduce((sum, subject) => sum + (Number(value(subject, 'credits')) || 0), 0)
  const academicYear = value(state.scope, 'academicYearName') || value(state.profile, 'academicYear') || 'Academic year unavailable'
  const course = value(state.profile, 'course') || value(state.profile, 'courseName') || 'Course unavailable'
  const branch = value(state.profile, 'branch') || value(state.profile, 'department')
  const title = `Semester ${semester} Syllabus`

  const download = async (document, subject) => {
    const id = value(document, 'documentId', 'id', 'fileId')
    if (!id) return
    setDownloading(String(id)); setDownloadError('')
    try {
      const { blob, disposition } = await syllabusApi.downloadDocument(id, { collegeId, portal: true })
      const objectUrl = URL.createObjectURL(blob)
      const anchor = window.document.createElement('a')
      const dispositionName = disposition.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i)?.[1]
      anchor.href = objectUrl
      anchor.download = value(document, 'fileName', 'originalFileName', 'name') || decodeURIComponent(dispositionName || '') || `${value(subject, 'subjectCode') || 'syllabus'}.pdf`
      window.document.body.appendChild(anchor); anchor.click(); anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (error) { setDownloadError(friendlyError(error)) }
    finally { setDownloading('') }
  }

  return <section className="portal-syllabus-page" aria-labelledby="portal-syllabus-title">
    <header className="portal-syllabus-header">
      <div className="portal-syllabus-title"><span className="portal-syllabus-book"><BookOpen size={22} /></span><div><h1 id="portal-syllabus-title">Syllabus</h1><p>View and download your academic syllabus.</p></div></div>
      <div className="portal-syllabus-course"><GraduationCap size={22} /><div><strong>{course}{branch ? ` – ${branch}` : ''}</strong><span>Academic Year: {academicYear}</span></div></div>
    </header>

    <nav className="portal-syllabus-tabs" aria-label="Choose semester">
      {Array.from({ length: 8 }, (_, index) => index + 1).map(number => <button type="button" key={number} className={semester === number ? 'is-active' : ''} aria-pressed={semester === number} onClick={() => { setSemester(number); setDownloadError('') }}>Semester {number}</button>)}
    </nav>

    <section className="portal-syllabus-panel" aria-labelledby="portal-syllabus-semester-title">
      <header className="portal-syllabus-panel-heading"><h2 id="portal-syllabus-semester-title"><Layers3 size={18} />{title}</h2><span className="portal-syllabus-year">Academic Year: {academicYear}</span></header>
      <div className="portal-syllabus-metrics">
        <article className="tone-violet"><span><BookOpen size={17} /></span><div><small>Total Subjects</small><strong>{visibleSubjects.length}</strong></div></article>
        <article className="tone-mint"><span><Award size={17} /></span><div><small>Total Credits</small><strong>{credits}</strong></div></article>
        <article className="tone-amber"><span><Clock3 size={17} /></span><div><small>Duration</small><strong>{monthYear(state.syllabi.find(row => Number(value(row, 'semesterId')) === Number(value(state.scope, 'semesterId')))?.effectiveDate) || 'Not provided'}</strong></div></article>
        <article className="tone-green"><span><CircleCheck size={17} /></span><div><small>Status</small><strong>{state.loading ? 'Loading' : state.syllabi.some(row => Number(value(row, 'semesterId')) === Number(value(state.scope, 'semesterId'))) ? 'Active' : 'Unavailable'}</strong></div></article>
      </div>
      {state.error && <div className="portal-syllabus-feedback" role="alert">{state.error}<button type="button" onClick={load} disabled={state.loading}><RefreshCw size={14} /> Retry</button></div>}
      {downloadError && <p className="portal-syllabus-download-error" role="alert">{downloadError}</p>}
      {state.loading ? <p className="portal-syllabus-empty" role="status">Loading your academic syllabus…</p> : semester !== actualSemester ? <p className="portal-syllabus-empty">Your account can view syllabus records for its currently assigned semester ({actualSemester}) only.</p> : rows.length === 0 ? <p className="portal-syllabus-empty">No subjects are assigned to this semester yet.</p> : <div className="portal-syllabus-table-scroll"><table className="portal-syllabus-table"><thead><tr><th scope="col">S.No</th><th scope="col">Subject Code</th><th scope="col">Subject Name</th><th scope="col">Credits</th><th scope="col">Download</th></tr></thead><tbody>{rows.map(({ subject, document }, index) => {
        const id = String(value(document, 'documentId', 'id', 'fileId') || '')
        const name = value(subject, 'subjectName', 'name') || 'Subject'
        return <tr key={value(subject, 'subjectId', 'id') || index}><td>{index + 1}</td><td>{value(subject, 'subjectCode') || '—'}</td><td>{name}</td><td>{value(subject, 'credits') || 0}</td><td><button type="button" className="portal-syllabus-download" disabled={!id || downloading === id} onClick={() => download(document, subject)}>{downloading === id ? <><span className="portal-syllabus-spinner" />Preparing</> : <><Download size={14} />{id ? 'Download' : 'Unavailable'}</>}</button></td></tr>
      })}</tbody></table></div>}
      <span className="portal-syllabus-role-note">Showing published documents available to this {role} account. Documents are limited to your assigned college and academic section.</span>
    </section>
  </section>
}

function PublishedSyllabusLibrary({ role }) {
  const collegeId = selectedCollegeId()
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [downloading, setDownloading] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setRecords((await syllabusApi.listPublished({ collegeId })).filter(row => String(value(row, 'status')).toLowerCase() === 'published')) }
    catch (reason) { setRecords([]); setError(friendlyError(reason)) }
    finally { setLoading(false) }
  }, [collegeId])
  useEffect(() => { load() }, [load])
  const download = async document => {
    const id = value(document, 'documentId', 'id', 'fileId')
    if (!id) return
    setDownloading(String(id))
    try {
      const { blob } = await syllabusApi.downloadDocument(id, { collegeId, portal: true })
      const objectUrl = URL.createObjectURL(blob), anchor = window.document.createElement('a')
      anchor.href = objectUrl; anchor.download = value(document, 'fileName', 'originalFileName', 'name') || 'syllabus-document'
      window.document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (reason) { setError(friendlyError(reason)) }
    finally { setDownloading('') }
  }
  const visible = records.filter(record => [value(record, 'title', 'name'), value(record, 'courseName'), value(record, 'branchName'), value(record, 'semesterName')].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return <section className="portal-card syllabus-portal-library" aria-labelledby="portal-syllabus-library-title">
    <header className="portal-section-heading"><div><h1 id="portal-syllabus-library-title">Published syllabus library</h1><p>Documents shared with your assigned courses and semesters.</p></div><button type="button" className="portal-syllabus-refresh" onClick={load} disabled={loading}><RefreshCw size={16} /> Refresh</button></header>
    <label className="portal-syllabus-search"><Search size={16} /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search published syllabus" aria-label="Search published syllabus" /></label>
    {error && <p className="portal-feedback error" role="alert">{error} <button type="button" onClick={load}>Retry</button></p>}
    {loading ? <p role="status">Loading published syllabi…</p> : !error && !visible.length ? <div className="portal-syllabus-empty"><BookOpen size={25} /><strong>{records.length ? 'No syllabi match your search' : 'No published syllabus available'}</strong><span>{records.length ? 'Try another search.' : 'Published course documents will appear here when your college shares them.'}</span></div> : <div className="portal-syllabus-list">{visible.map((record, index) => {
      const documents = value(record, 'documents', 'files', 'attachments') || []
      return <article className="portal-syllabus-record" key={value(record, 'syllabusId', 'id') || index}>
        <div className="portal-syllabus-record__heading"><span><FileText size={18} /></span><div><strong>{value(record, 'title', 'syllabusTitle', 'name') || 'Semester syllabus'}</strong><small>{value(record, 'courseName', 'programName')} {value(record, 'branchName') ? `· ${value(record, 'branchName')}` : ''} · {value(record, 'semesterName') || 'Semester'}</small></div><span className="portal-syllabus-published">Published</span></div>
        {documents.length > 0 && <ul>{documents.map((document, docIndex) => { const id = String(value(document, 'documentId', 'id', 'fileId') || docIndex); const name = value(document, 'fileName', 'originalFileName', 'name') || 'Syllabus document'; return <li key={id}><span><FileText size={15} />{name}</span><button type="button" onClick={() => download(document)} disabled={downloading === id}>{downloading === id ? 'Preparing…' : <><Download size={15} /> Download</>}</button></li> })}</ul>}
      </article>
    })}</div>}
    <span className="portal-syllabus-role-note">Showing published documents available to this {role} account.</span>
  </section>
}
