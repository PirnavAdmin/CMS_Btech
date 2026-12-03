import { useEffect, useState } from 'react'
import { API_BASE_URL, authenticatedRequest, blobRequest } from '../../api/apiEndpoints'
import { PortalDialog } from '../../components/portals/PortalUI'
import { FiBookOpen, FiCalendar, FiCheckCircle, FiClock, FiFileText, FiSearch } from 'react-icons/fi'
import './student-assignments.css'

const endpoint = API_BASE_URL + '/api/v1/student-portal/assignments'
const columns = ['#', 'Subject', 'Assignment Title', 'Description', 'Start Date', 'Due Date', 'Max Marks', 'Status', 'Action', 'Submission']
const pageSize = 10
const dateKey = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date)
const isSubmitted = row => ['Submitted', 'Late'].includes(row.submissionStatus)
const maxSubmissionBytes = 5 * 1024 * 1024

function submissionRestriction(row, today) {
  if (!row.startDate || !row.submissionDeadline) return 'Submission dates have not been set.'
  if (today < row.startDate) return 'Submissions open on ' + row.startDate + '.'
  if (today > row.submissionDeadline) return 'The submission deadline has passed.'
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
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [submittedOnly, setSubmittedOnly] = useState(false)
  const [page, setPage] = useState(1)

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

  const openSubmission = row => {
    setSubmission(row)
    setSubmissionFile(null)
    setSubmissionError('')
    setSubmissionNotice('')
  }

  const submit = async event => {
    event.preventDefault()
    if (submitting || !submissionFile) return
    if (!/\.pdf$/i.test(submissionFile.name) || submissionFile.size === 0 || submissionFile.size > 5 * 1024 * 1024) {
      setSubmissionError('Choose a PDF file up to 5 MB.')
      return
    }
    setSubmitting(true)
    setSubmissionError('')
    try {
      const body = new FormData()
      body.append('file', submissionFile)
      const response = await authenticatedRequest(`${endpoint}/${submission.id}/submission`, { method: 'POST', body })
      const submissionStatus = response?.data?.submissionStatus
      if (!['Submitted', 'Late'].includes(submissionStatus)) throw new Error('The submission could not be confirmed. Refresh your assignments.')
      setResult(previous => previous?.rows ? {
        ...previous,
        rows: previous.rows.map(row => row.id === submission.id ? { ...row, submissionStatus } : row),
      } : previous)
      setSubmissionNotice(submission.facultyName ? `Submitted to ${submission.facultyName}.` : 'Submitted to your faculty member.')
      setSubmission(null)
    } catch (error) {
      setSubmissionError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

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
    setSubmissionNotice('')
    try {
      const response = await authenticatedRequest(`${endpoint}/${selected.id}/submission`, { method: 'POST', body })
      if (response?.success !== true) throw new Error('The college service could not confirm the submission.')
      setDialog(null)
      setSubmissionNotice('Work submitted successfully.')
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
  const matched = rows.filter(row => (!subject || row.subjectName === subject) && (!submittedOnly || isSubmitted(row)) &&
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
    {submissionNotice && <p role="status">{submissionNotice}</p>}
    <section className="sassign-table-card" aria-label="My assignments">
      <div className="sassign-table-scroll"><table>
        <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{!current || current.error || !matched.length ? <tr><td colSpan={columns.length}><div className="sassign-empty">
          {!current ? <p role="status">Loading assignments…</p> : current.error
            ? <><p role="alert">{current.error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></>
            : <p role="status">{rows.length ? 'No assignments match these filters.' : 'No assignments have been published for you.'}</p>}
        </div></td></tr> : matched.slice(offset, offset + pageSize).map((row, index) => <tr className="sassign-assignment-row" key={row.id}>
          <td>{offset + index + 1}</td><td>{row.subjectName}</td><td>{row.title}</td><td>{row.description || '—'}</td>
          <td>{row.startDate}</td><td>{row.dueDate}</td><td>{row.maxMarks}</td><td>{row.submissionStatus}</td>
          <td><button type="button" onClick={() => { setSelected(row); setDownloadError('') }}>View {row.title}</button></td>
        </tr>)}</tbody>
      </table></div>
      <footer className="sassign-pagination"><span>{matched.length} assignments</span><nav aria-label="Assignment pages">
        <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <button type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</button>
      </nav></footer>
    </section>
    {selected && <PortalDialog title={dialog.mode === 'submit' ? `Submit PDF for ${selected.title}` : selected.title} onClose={() => { if (!submitting) setDialog(null) }}>
      <p>{selected.subjectName} · {selected.facultyName}</p>
      {selected.description && <p>{selected.description}</p>}
      {selected.instructions && <><h3>Instructions</h3><p>{selected.instructions}</p></>}
      <p>Submission deadline {selected.submissionDeadline}</p>
      {dialog.mode === 'view' && <>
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
    </PortalDialog>}
    {submission && <PortalDialog title={`Submit PDF for ${submission.title}`} onClose={() => { if (!submitting) setSubmission(null) }}>
      <p>{[submission.subjectName, submission.facultyName].filter(Boolean).join(' · ')}</p>
      <p>Submission deadline {submission.submissionDeadline}</p>
      <form onSubmit={submit}>
        <label>PDF file (up to 5 MB) <input type="file" accept=".pdf,application/pdf" disabled={submitting}
          onChange={event => { setSubmissionFile(event.target.files[0] || null); setSubmissionError('') }} /></label>
        <button type="submit" disabled={submitting || !submissionFile}>{submitting ? 'Submitting…' : 'Submit PDF'}</button>
        {submissionError && <p role="alert">{submissionError}</p>}
      </form>
    </PortalDialog>}
  </main>
}