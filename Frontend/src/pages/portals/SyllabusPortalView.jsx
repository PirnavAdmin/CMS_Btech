import { isSectionAssignmentPending, sectionPendingTitle, sectionPendingDetail } from './studentAcademicStatus.js'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { authenticatedRequest, API_BASE_URL, profileApi } from '../../api/apiEndpoints.js'
import { syllabusApi } from '../../services/syllabusApi.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'
import { dateOnly } from '../../utils/semesterUtils.js'
import { BookOpen, Download, GraduationCap, Layers3, Award, ChevronDown, CircleCheck, Clock3, ExternalLink, RefreshCw, FileText, Search, X } from 'lucide-react'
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
export default function SyllabusPortalView({ role = 'student' }) {
  return role === 'student' ? <StudentSyllabusDashboard /> : <PublishedSyllabusLibrary role={role} />
}

const formatFileSize = bytes => {
  if (bytes === '' || !Number.isFinite(Number(bytes))) return ''
  const size = Number(bytes)
  return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`
}
const previewTypes = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const fileName = document => value(document, 'fileName', 'originalFileName', 'name') || 'Syllabus document'
const fileType = document => String(value(document, 'contentType')).toLowerCase().split(';')[0]
const studentDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const fileDate = date => {
  const parsed = new Date(date || '')
  return Number.isNaN(parsed.getTime()) ? '' : studentDate.format(parsed)
}

function StudentSyllabusDashboard() {
  const collegeId = selectedCollegeId()
  const [state, setState] = useState({ loading: true, profile: null, subjects: [], scope: null, syllabi: [], error: '' })
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState('')
  const [pending, setPending] = useState(null)
  const [toast, setToast] = useState(null)
  const [preview, setPreview] = useState(null)
  const previewDialog = useRef(null)
  const fileRequest = useRef(false)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!preview) return
    previewDialog.current?.showModal()
    return () => URL.revokeObjectURL(preview.url)
  }, [preview])

  const load = useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: '', sectionPending: false }))
    try {
      const [profile, subjectResponse] = await Promise.all([
        profileApi.getProfile(),
        authenticatedRequest(API_BASE_URL + '/api/v1/student-portal/subjects'),
      ])
      const data = unwrap(subjectResponse)
      const scope = subjectResponse?.academicScope ?? data?.academicScope ?? null
      const subjects = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
      const semesterId = value(scope, 'semesterId')
      if (!semesterId) throw new Error('Could not verify your assigned semester.')
      const syllabi = await syllabusApi.listPublished({
        collegeId,
        academicYearId: value(scope, 'academicYearId') || undefined,
        courseId: value(scope, 'courseId') || undefined,
        branchId: value(scope, 'branchId') || undefined,
        semesterId,
      })
      setState({ loading: false, profile, subjects, scope, syllabi: Array.isArray(syllabi) ? syllabi : [], error: '' })
    } catch (error) {
      const sectionPending = isSectionAssignmentPending(error)
      setState(current => ({ ...current, loading: false, subjects: [], scope: null, syllabi: [],
        sectionPending, error: sectionPending ? '' : friendlyError(error) }))
    }
  }, [collegeId])
  useEffect(() => { load() }, [load])

  const semesterNumber = value(state.scope, 'semesterNumber')
  const semesterLabel = value(state.scope, 'semesterName') || (semesterNumber ? `Semester ${semesterNumber}` : '')
  const syllabusHeading = semesterLabel ? `${semesterLabel} Syllabus` : 'Current Semester Syllabus'
  const startDate = dateOnly(value(state.scope, 'semesterStartDate'))
  const endDate = dateOnly(value(state.scope, 'semesterEndDate'))
  const durationDays = startDate && endDate && startDate <= endDate
    ? (Date.parse(endDate) - Date.parse(startDate)) / 86400000 + 1
    : null
  const subjects = state.subjects
  const rows = useMemo(() => {
    const latestBySubject = new Map()
    const semesterId = String(value(state.scope, 'semesterId'))
    for (const record of state.syllabi) {
      const subjectId = String(value(record, 'subjectId'))
      if (!subjectId || !semesterId || String(value(record, 'semesterId')) !== semesterId ||
          String(value(record, 'status')).trim().toLowerCase() !== 'published') continue
      const publishedAt = Date.parse(value(record, 'publishedAt')) || 0
      const syllabusId = String(value(record, 'syllabusId', 'id'))
      const previous = latestBySubject.get(subjectId)
      if (previous && (previous.publishedAt > publishedAt ||
          (previous.publishedAt === publishedAt && previous.syllabusId.localeCompare(syllabusId, undefined, { numeric: true }) >= 0))) continue
      latestBySubject.set(subjectId, { record, publishedAt, syllabusId })
    }

    return subjects.flatMap(subject => {
      const id = String(value(subject, 'subjectId', 'id'))
      const latest = latestBySubject.get(id)
      if (!latest) return []
      const documents = value(latest.record, 'documents', 'files')
      if (!Array.isArray(documents)) return []
      let latestFile
      for (const document of documents) {
        const documentId = String(value(document, 'documentId', 'id', 'fileId'))
        if (!documentId) continue
        const uploadedAt = Date.parse(value(document, 'createdAt', 'updatedAt')) || 0
        if (latestFile && (latestFile.uploadedAt > uploadedAt ||
            (latestFile.uploadedAt === uploadedAt && latestFile.id.localeCompare(documentId, 'en', { numeric: true }) >= 0))) continue
        latestFile = { id: documentId, document, record: latest.record, uploadedAt }
      }
      return latestFile ? [{ id, subject, files: [latestFile], publishedAt: latest.publishedAt }] : []
    }).sort((a, b) => b.publishedAt - a.publishedAt)
  }, [subjects, state.syllabi, state.scope])

  const term = search.trim().toLowerCase()
  const filteredRows = rows.filter(({ subject }) =>
    [value(subject, 'subjectCode'), value(subject, 'subjectName', 'name')].join(' ').toLowerCase().includes(term))
  const credits = subjects.reduce((sum, subject) => sum + (Number(value(subject, 'credits')) || 0), 0)
  const academicYear = value(state.scope, 'academicYearName') || value(state.profile, 'academicYear', 'academicYearName')
  const course = value(state.profile, 'course', 'courseName')
  const branch = value(state.profile, 'branch', 'branchName')

  const openFile = async ({ id, document }, action) => {
    if (fileRequest.current) return
    fileRequest.current = true
    setPending({ id, action })
    setToast(null)
    const name = fileName(document)
    try {
      const { blob, contentType } = await syllabusApi.downloadDocument(id, { collegeId, portal: true })
      if (action === 'preview') {
        const type = String(contentType || blob.type).toLowerCase().split(';')[0].trim()
        if (!previewTypes.has(type)) throw new Error('Preview is unavailable for this file. Use Download to open it.')
        const previewBlob = blob.type === type ? blob : new Blob([blob], { type })
        setPreview({ url: URL.createObjectURL(previewBlob), name, type })
        return
      }
      const url = URL.createObjectURL(blob)
      const anchor = window.document.createElement('a')
      anchor.href = url
      anchor.download = name
      window.document.body.appendChild(anchor)
      try { anchor.click() }
      finally {
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setToast({ kind: 'success', title: 'Download started', name })
    } catch (error) {
      setToast({ kind: 'error', title: action === 'download' ? 'Download failed' : 'Preview unavailable', name: friendlyError(error) })
    } finally {
      fileRequest.current = false
      setPending(null)
    }
  }

  return <section className="portal-syllabus-page student-syllabus-redesign" aria-labelledby="portal-syllabus-title">
    <header className="portal-syllabus-header">
      <div className="portal-syllabus-title">
        <span className="portal-syllabus-book"><BookOpen size={22} /></span>
        <div><h1 id="portal-syllabus-title">Syllabus</h1>
          <p>{[course, branch, academicYear && `Academic Year ${academicYear}`].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    </header>

    <div className="portal-syllabus-metrics">
      <article className="tone-violet"><span><BookOpen size={17} /></span><div><small>Total Subjects</small><strong>{state.loading || state.error || state.sectionPending ? '—' : subjects.length}</strong></div></article>
      <article className="tone-mint"><span><Award size={17} /></span><div><small>Total Credits</small><strong>{state.loading || state.error || state.sectionPending ? '—' : credits}</strong></div></article>
      <article className="tone-amber">
        <span><Clock3 size={17} /></span>
        <div><small>Duration</small>
          <strong>{state.loading || state.error || state.sectionPending ? '—' : durationDays ? `${durationDays} ${durationDays === 1 ? 'day' : 'days'}` : 'Not scheduled'}</strong>
          {durationDays && <small>{fileDate(startDate)} – {fileDate(endDate)}</small>}
        </div>
      </article>
      <article className="tone-green"><span><CircleCheck size={17} /></span><div><small>Syllabi Available</small><strong>{state.loading || state.error || state.sectionPending ? '—' : `${rows.length} of ${subjects.length}`}</strong></div></article>
    </div>

    <section className="portal-syllabus-panel" aria-labelledby="portal-syllabus-semester-title">
      <header className="portal-syllabus-panel-heading"><h2 id="portal-syllabus-semester-title"><Layers3 size={18} />{syllabusHeading}</h2></header>
      {state.loading ? <p className="portal-syllabus-empty" role="status">Loading your academic syllabus…</p>
        : state.error ? <div className="portal-syllabus-feedback" role="alert">{state.error}<button type="button" onClick={load}><RefreshCw size={14} /> Retry</button></div>
        : state.sectionPending ? <div className="portal-syllabus-empty" role="status"><strong>{sectionPendingTitle}</strong><p>{sectionPendingDetail}</p></div>
        : !rows.length ? <p className="portal-syllabus-empty">{subjects.length
          ? 'No published syllabus files are available for this semester yet.'
          : 'No subjects are assigned to this semester yet.'}</p>
        : <>
          <div className="student-syllabus-toolbar">
            <label><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by subject name or code" aria-label="Search by subject name or code" /></label>
          </div>
          {filteredRows.length === 0 ? <p className="portal-syllabus-empty">No published syllabi match your search.</p>
            : <div className="portal-syllabus-table-scroll"><table className="portal-syllabus-table">
              <thead><tr>{['Code', 'Subject', 'Credits', 'Files'].map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
              <tbody>{filteredRows.map(({ id, subject, files }, index) => {
                const code = value(subject, 'subjectCode') || '—'
                const name = value(subject, 'subjectName', 'name') || 'Subject'
                const rowKey = id || `${code}-${index}`
                const isExpanded = expanded === rowKey
                return <Fragment key={rowKey}>
                  <tr className={isExpanded ? 'student-syllabus-expanded' : undefined}>
                    <td><strong>{code}</strong></td><td>{name}</td><td>{value(subject, 'credits') || 0}</td>
                    <td><button type="button" className="student-syllabus-link" aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? 'Hide' : 'View'} files for ${name} (${files.length})`}
                      onClick={() => setExpanded(isExpanded ? '' : rowKey)}>
                      {isExpanded ? 'Hide files' : `View files (${files.length})`} <ChevronDown size={15} />
                    </button></td>
                  </tr>
                  {isExpanded && <tr className="student-syllabus-file-row"><td colSpan={4}><ul>
                    {files.map(file => {
                      const { id: documentId, document, record } = file
                      const name = fileName(document)
                      const typeLabel = name.includes('.') ? name.split('.').pop().toUpperCase() : ''
                      const version = value(record, 'version', 'versionNumber')
                      const meta = [typeLabel, formatFileSize(value(document, 'fileSize')), version && `Version ${version}`].filter(Boolean).join(' · ')
                      const updated = fileDate(value(document, 'updatedAt', 'createdAt') || value(record, 'updatedAt', 'publishedAt'))
                      const isPending = pending?.id === documentId
                      return <li key={documentId}>
                        <FileText size={20} aria-hidden="true" />
                        <div className="student-syllabus-file-name"><strong>{name}</strong>{meta && <small>{meta}</small>}</div>
                        {updated && <small>Updated {updated}</small>}
                        <div className="student-syllabus-file-actions">
                          {previewTypes.has(fileType(document)) && <button type="button" className="student-syllabus-link" disabled={Boolean(pending)} onClick={() => openFile(file, 'preview')}>
                            <ExternalLink size={15} />{isPending && pending.action === 'preview' ? 'Opening…' : 'Preview'}
                          </button>}
                          <button type="button" className="student-syllabus-link" disabled={Boolean(pending)} onClick={() => openFile(file, 'download')}>
                            <Download size={15} />{isPending && pending.action === 'download' ? 'Preparing…' : 'Download'}
                          </button>
                        </div>
                      </li>
                    })}
                  </ul></td></tr>}
                </Fragment>
              })}</tbody>
            </table></div>}
          <p className="portal-syllabus-role-note">Showing {filteredRows.length} of {rows.length} published syllabi</p>
        </>}
    </section>
    {toast && <aside className={`student-syllabus-toast is-${toast.kind}`}>
      <div role={toast.kind === 'error' ? 'alert' : 'status'}><strong>{toast.title}</strong><span>{toast.name}</span></div>
      <button type="button" aria-label="Dismiss message" onClick={() => setToast(null)}><X size={18} /></button>
    </aside>}
    {preview && <dialog ref={previewDialog} className="student-syllabus-preview" aria-label={preview.name} onClose={() => setPreview(null)}>
      <header><strong>{preview.name}</strong><button autoFocus type="button" aria-label="Close preview" onClick={() => previewDialog.current?.close()}><X size={20} /></button></header>
      {preview.type === 'application/pdf' ? <iframe src={preview.url} title={preview.name} /> : <img src={preview.url} alt={preview.name} />}
    </dialog>}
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
    try {
      let published
      if (role === 'faculty') {
        const query = new URLSearchParams({ collegeId })
        const allocationResponse = await authenticatedRequest(`${API_BASE_URL}/api/v1/teaching-faculty/me/allocations?${query}`)
        const responseData = unwrap(allocationResponse)
        const allocationData = responseData?.data ?? responseData
        const allocations = Array.isArray(allocationData) ? allocationData : Array.isArray(allocationData?.items) ? allocationData.items : []
        const scopes = [...new Map(allocations.map(row => {
          const scope = {
            academicYearId: value(row, 'academicYearId'), courseId: value(row, 'courseId'),
            branchId: value(row, 'branchId'), semesterId: value(row, 'semesterId'),
          }
          return [[scope.academicYearId, scope.courseId, scope.branchId, scope.semesterId].join(':'), scope]
        }).filter(([key, scope]) => key && Object.values(scope).every(Boolean)))].map(([, scope]) => scope)
        const results = await Promise.all(scopes.map(scope => syllabusApi.listPublished({ collegeId, ...scope })))
        published = results.flat()
      } else published = await syllabusApi.listPublished({ collegeId })
      const unique = [...new Map(published.filter(row => String(value(row, 'status')).toLowerCase() === 'published')
        .map(row => [String(value(row, 'syllabusId', 'id')), row]).filter(([key]) => key)).values()]
      setRecords(unique)
    }
    catch (reason) { setRecords([]); setError(friendlyError(reason)) }
    finally { setLoading(false) }
  }, [collegeId, role])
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
    {loading ? <p role="status">Loading published syllabus…</p> : !error && !visible.length ? <div className="portal-syllabus-empty"><BookOpen size={25} /><strong>{records.length ? 'No syllabi match your search' : 'No published syllabus available'}</strong><span>{records.length ? 'Try another search.' : 'Published course documents will appear here when your college shares them.'}</span></div> : <div className="portal-syllabus-list">{visible.map((record, index) => {
      const documents = value(record, 'documents', 'files', 'attachments') || []
      return <article className="portal-syllabus-record" key={value(record, 'syllabusId', 'id') || index}>
        <div className="portal-syllabus-record__heading"><span><FileText size={18} /></span><div><strong>{value(record, 'title', 'syllabusTitle', 'name') || 'Semester syllabus'}</strong><small>{value(record, 'courseName', 'programName')} {value(record, 'branchName') ? `· ${value(record, 'branchName')}` : ''} · {value(record, 'semesterName') || 'Semester'}</small></div><span className="portal-syllabus-published">Published</span></div>
        {documents.length > 0 && <ul>{documents.map((document, docIndex) => { const id = String(value(document, 'documentId', 'id', 'fileId') || docIndex); const name = value(document, 'fileName', 'originalFileName', 'name') || 'Syllabus document'; return <li key={id}><span><FileText size={15} />{name}</span><button type="button" onClick={() => download(document)} disabled={downloading === id}>{downloading === id ? 'Preparing…' : <><Download size={15} /> Download</>}</button></li> })}</ul>}
      </article>
    })}</div>}
    <span className="portal-syllabus-role-note">Showing published documents available to this {role} account.</span>
  </section>
}
