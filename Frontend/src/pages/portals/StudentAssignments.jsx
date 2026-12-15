import { useEffect, useState } from 'react'
import { API_BASE_URL, authenticatedRequest, blobRequest } from '../../api/apiEndpoints'
import { PortalDialog } from '../../components/portals/PortalUI'
import { showSuccess } from '../../utils/toast'
import { FiBookOpen, FiCalendar, FiCheckCircle, FiClock, FiFileText, FiSearch } from 'react-icons/fi'
import './student-assignments.css'

const endpoint = API_BASE_URL + '/api/v1/student-portal/assignments'
const assignmentColumns = ['#', 'Subject', 'Assignment Title']
const columns = [...assignmentColumns, 'Description', 'Instructions', 'Due Date', 'Max Marks', 'Status', 'Action']
const submittedColumns = [...assignmentColumns, 'Submitted Date', 'Marks Obtained', 'Teacher Feedback', 'Submitted PDF', 'Action']
const pageSize = 10
const dateKey = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date)
const submittedDateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const isSubmitted = row => ['Submitted', 'Late'].includes(row.submissionStatus)
const maxSubmissionBytes = 5 * 1024 * 1024
const assignmentText = value => typeof value === 'string' ? value.trim() : ''

function assignmentPreview(value, empty = 'Not provided') {
  const text = assignmentText(value).replace(/\s+/g, ' ')
  return text.length > 96 ? text.slice(0, 96).trimEnd() + '…' : text || empty
}

function submittedDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(value))
    return 'Date unavailable'
  const day = value.slice(0, 10)
  const date = new Date(day + 'T00:00:00Z')
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day
    ? 'Date unavailable' : submittedDateFormat.format(date)
}

function submissionWindow(row, today) {
  if (!row.startDate || !row.submissionDeadline) return 'Dates unavailable'
  if (today < row.startDate) return `Opens on ${submittedDate(row.startDate)}`
  if (today > row.submissionDeadline) return 'Deadline passed'
  return 'Open'
}

function submissionRestriction(row, today) {
  const windowStatus = submissionWindow(row, today)
  if (windowStatus !== 'Open') return windowStatus
  if (isSubmitted(row) && row.marksObtained != null) return 'This submission has already been graded.'
  if (isSubmitted(row) && row.allowResubmission !== true) return 'Your work has already been submitted.'
  return ''
}

export default function StudentAssignments() {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const [dialog, setDialog] = useState(null)
  const selected = dialog?.assignment
  const [downloadError, setDownloadError] = useState('')
  const [downloading, setDownloading] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [submittedOnly, setSubmittedOnly] = useState(false)
  const [page, setPage] = useState(1)
  const visibleColumns = submittedOnly ? submittedColumns : columns

  function openAssignment(assignment, mode) {
    setDownloadError('')
    setSubmissionError('')
    setDialog({ assignment, mode })
  }

  useEffect(() => {
    let active = true
    authenticatedRequest(endpoint).then(response => {
      if (!Array.isArray(response?.data)) throw new Error('The college service returned an invalid assignment list.')
      if (active) setResult({ attempt, rows: response.data })
    }).catch(error => {
      if (active) setResult({ attempt, error: error.message })
    })
    return () => { active = false }
  }, [attempt])

  const download = async (assignment, file) => {
    if (downloading) return
    setDownloading(file.id)
    setDownloadError('')
    try {
      const { blob } = await blobRequest(`${endpoint}/${assignment.id}/files/${file.id}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setDownloadError(error.message)
    } finally {
      setDownloading(null)
    }
  }

  async function submitWork(event) {
    event.preventDefault()
    if (dialog?.mode !== 'submit' || submitting) return
    const restriction = submissionRestriction(selected, dateKey(new Date()))
    if (restriction) {
      setSubmissionError(restriction)
      return
    }
    const file = event.currentTarget.elements.namedItem('file')?.files?.[0]
    if (!file?.size || file.size > maxSubmissionBytes || !file.name.toLowerCase().endsWith('.pdf')) {
      setSubmissionError('Choose a PDF file up to 5 MB.')
      return
    }
    const body = new FormData()
    body.append('file', file)
    setSubmitting(true)
    setSubmissionError('')
    try {
      const response = await authenticatedRequest(`${endpoint}/${selected.id}/submission`, { method: 'POST', body })
      if (response?.success !== true) throw new Error('The college service could not confirm the submission.')
      setDialog(null)
      setSubmittedOnly(true)
      setPage(1)
      showSuccess('Assignment submitted successfully.')
      setAttempt(value => value + 1)
    } catch (error) {
      setSubmissionError(error.status === 403
        ? 'Submission access was denied. Ask your college administrator to check your assignment submission permission.'
        : error.backendMessage || error.message || 'Could not submit your work.')
    } finally {
      setSubmitting(false)
    }
  }

  const current = result?.attempt === attempt ? result : null
  const rows = current?.rows || []
  const tabRows = submittedOnly ? rows.filter(isSubmitted) : rows
  const matched = tabRows.filter(row => (!subject || row.subjectName === subject) &&
    `${row.title} ${row.subjectName}`.toLowerCase().includes(query))
  const pages = Math.max(1, Math.ceil(matched.length / pageSize))
  const currentPage = Math.min(page, pages)
  const offset = (currentPage - 1) * pageSize
  const now = new Date()
  const today = dateKey(now)
  const weekEnd = dateKey(new Date(now.getTime() + 6 * 86400000))
  const submitted = rows.filter(isSubmitted).length
  const summary = [
    { label: 'Total Assignments', value: rows.length, icon: FiFileText, tone: 'blue' },
    { label: 'Pending', value: rows.length - submitted, icon: FiClock, tone: 'purple' },
    { label: 'Submitted', value: submitted, icon: FiCheckCircle, tone: 'green' },
    { label: 'Due This Week', value: rows.filter(row => !isSubmitted(row) && row.dueDate >= today && row.dueDate <= weekEnd).length, icon: FiCalendar, tone: 'orange' },
  ]
  return <main className="portal-page student-dashboard student-assignments">
    <header className="sassign-heading">
      <span className="sassign-heading-icon"><FiFileText aria-hidden="true" /></span>
      <div><h1>Assignments</h1><p>Review work assigned by your faculty.</p></div>
    </header>
    <form className="sassign-filters" onSubmit={event => { event.preventDefault(); setQuery(search.trim().toLowerCase()); setPage(1) }}>
      <label className="sassign-search"><FiSearch aria-hidden="true" /><span className="sr-only">Search assignments</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by subject or assignment title" /></label>
      <label className="sassign-subject"><span className="sr-only">Filter by subject</span><FiBookOpen aria-hidden="true" /><select value={subject} onChange={event => { setSubject(event.target.value); setPage(1) }}><option value="">All Subjects</option>{[...new Set(rows.map(row => row.subjectName).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select></label>
      <button type="submit" className="sassign-primary">Search</button>
      <button type="button" className="sassign-clear" onClick={() => { setSearch(''); setQuery(''); setSubject(''); setPage(1) }}>Clear</button>
    </form>
    <section className="sassign-summary" aria-label="Assignment summary">
      {summary.map(({ label, value, icon: Icon, tone }) => <article className={`sassign-summary-card sassign-${tone}`} key={label}>
        <span className="sassign-summary-icon"><Icon aria-hidden="true" /></span><span><small>{label}</small><strong>{current?.rows ? value : '—'}</strong></span>
      </article>)}
    </section>
    <div className="sassign-tabs" role="tablist" aria-label="Assignment views">
      <button type="button" role="tab" aria-selected={!submittedOnly} onClick={() => { setSubmittedOnly(false); setPage(1) }}>My Assignments</button>
      <button type="button" role="tab" aria-selected={submittedOnly} onClick={() => { setSubmittedOnly(true); setPage(1) }}>Submitted Assignments</button>
    </div>
    {downloadError && !selected && <p role="alert">{downloadError}</p>}
    <section className="sassign-table-card" aria-label={submittedOnly ? 'Submitted assignments' : 'My assignments'}>
      <div className="sassign-table-scroll"><table>
        <thead><tr>{visibleColumns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{!current || current.error || !matched.length ? <tr><td colSpan={visibleColumns.length}><div className="sassign-empty">
          {!current ? <p role="status">Loading assignments…</p> : current.error
            ? <><p role="alert">{current.error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></>
            : <p role="status">{tabRows.length ? 'No assignments match these filters.'
              : submittedOnly ? 'You have not submitted any assignments yet.'
                : 'No assignments have been published for you.'}</p>}
        </div></td></tr> : matched.slice(offset, offset + pageSize).map((row, index) => {
          const restriction = submissionRestriction(row, today)
          const submittedAssignment = isSubmitted(row)
          return <tr className="sassign-assignment-row" key={row.id}>
            <td>{offset + index + 1}</td><td>{row.subjectName}</td><td>{row.title}</td>
            {submittedOnly ? <>
              <td>{submittedDate(row.submittedAt)}</td>
              <td>{row.marksObtained == null ? 'Awaiting grading' : `${row.marksObtained} / ${row.maxMarks}`}</td>
              <td>{assignmentPreview(row.teacherFeedback, 'No feedback yet')}</td>
              <td>{row.submittedPdfId == null ? 'PDF unavailable' :
                <button type="button" disabled={downloading != null} aria-label={`Download submitted PDF for ${row.title}`}
                  onClick={() => download(row, { id: row.submittedPdfId, name: row.submittedPdfName || 'submission.pdf' })}>
                  {downloading === row.submittedPdfId ? 'Downloading…' : 'Download PDF'}
                </button>}
              </td>
            </> : <>
              <td>{assignmentPreview(row.description)}</td>
              <td>{assignmentPreview(row.instructions)}</td>
              <td>{submittedDate(row.dueDate)}</td>
              <td>{row.maxMarks}</td>
              <td>{submittedAssignment ? row.submissionStatus : submissionWindow(row, today)}</td>
            </>}
            <td>
              <button type="button" aria-label={`View ${row.title}`} onClick={() => openAssignment(row, 'view')}>View details</button>{' '}
              {!restriction && <button type="button" onClick={() => openAssignment(row, 'submit')}>
                {submittedAssignment ? 'Resubmit PDF' : 'Submit PDF'}
              </button>}
            </td>
          </tr>
        })}</tbody>
      </table></div>
      <footer className="sassign-pagination"><span>{matched.length} assignments</span><nav aria-label="Assignment pages">
        <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <button type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</button>
      </nav></footer>
    </section>
    {selected && <PortalDialog title={dialog.mode === 'submit' ? `Submit PDF for ${selected.title}` : selected.title} onClose={() => { if (!submitting) setDialog(null) }}>
      <div className="sassign-dialog-content">
      <p>{selected.subjectName} · {selected.facultyName}</p>
      <h3>Description</h3>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {assignmentText(selected.description) || 'No description was provided.'}
      </p>
      <h3>Instructions</h3>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {assignmentText(selected.instructions) || 'No instructions were provided.'}
      </p>
      <p><strong>Start date</strong> {submittedDate(selected.startDate)} · <strong>Due date</strong> {submittedDate(selected.dueDate)}</p>
      <p>Submission deadline {selected.submissionDeadline}</p>
      {dialog.mode === 'view' && <>
        {isSubmitted(selected) && <>
          <p><strong>Submitted date</strong> {submittedDate(selected.submittedAt)}</p>
          <p><strong>Marks obtained</strong>{' '}
            {selected.marksObtained == null ? 'Awaiting grading' : `${selected.marksObtained} / ${selected.maxMarks}`}
          </p>
          <h3>Teacher Feedback</h3>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {assignmentText(selected.teacherFeedback) || 'No feedback yet'}
          </p>
        </>}
        {selected.referenceFiles?.length > 0 && <ul>{selected.referenceFiles.map(file => <li key={file.id}>
          <button type="button" disabled={downloading != null} onClick={() => download(selected, file)}>Download {file.name}</button>
        </li>)}</ul>}
        {downloadError && <p role="alert">{downloadError}</p>}
      </>}
      {dialog.mode === 'submit' && <form onSubmit={submitWork}>
        <label>PDF file (up to 5 MB) <input name="file" type="file" accept=".pdf,application/pdf" required disabled={submitting} /></label>
        <button className="sassign-primary" type="submit" disabled={submitting}>
          {submitting ? 'Submitting…' : isSubmitted(selected) ? 'Resubmit PDF' : 'Submit PDF'}
        </button>
        {submissionError && <p role="alert">{submissionError}</p>}
      </form>}
      </div>
    </PortalDialog>}
  </main>
}



