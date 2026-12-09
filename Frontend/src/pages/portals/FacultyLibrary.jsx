import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiAlertCircle, FiBookOpen, FiEye, FiRefreshCw, FiSearch } from 'react-icons/fi'
import PortalLayout from '../../layouts/PortalLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import { getUserCollegeId } from '../../auth/auth.js'
import { list, record } from '../../services/scopedModulesService.js'
import './faculty-library.css'

const cleanText = value => String(value ?? '').trim()
const dateValue = value => cleanText(value).slice(0, 10)
const localToday = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
const formatDate = value => {
  const date = dateValue(value)
  if (!date) return '—'
  const parsed = new Date(`${date}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
const bookIdOf = row => row.bookId ?? row.book_id ?? ''
const issueStatus = row => {
  const code = cleanText(row.effectiveStatus || row.status).toUpperCase()
  if (code === 'RETURNED') return 'Returned'
  if (code === 'OVERDUE') return 'Overdue'
  if (code === 'ISSUED') {
    const due = dateValue(row.dueDate ?? row.due_date)
    if (due && due < localToday()) return 'Overdue'
    return 'Issued'
  }
  return ''
}
const formatId = value => value === '' || value == null ? '—' : String(value)
const formatFine = value => `INR ${Number(value).toFixed(2)}`

function SummaryCard({ label, value, detail, tone }) {
  return <article className={`faculty-library__summary faculty-library__summary--${tone}`}>
    <span className="faculty-library__summary-copy">
      <span className="faculty-library__summary-label">{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </span>
  </article>
}

export default function FacultyLibraryPage() {
  return <PortalLayout title="Library" screen="library"><FacultyLibraryDashboard /></PortalLayout>
}

export function FacultyLibraryDashboard() {
  const [issues, setIssues] = useState([])
  const [fineIssueIds, setFineIssueIds] = useState(() => new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const collegeId = getUserCollegeId()

  const load = useCallback(async signal => {
    setLoading(true)
    setError('')
    try {
      if (!/^\d+$/.test(String(collegeId)) || Number(collegeId) < 1) throw new Error('Your account is not linked to a college.')
      const [issueRows, fineRows] = await Promise.all([
        list('library/my-issues', { collegeId, pageSize: 200 }),
        list('library/my-fines', { collegeId, pageSize: 200 }),
      ])
      if (signal.aborted) return
      const finesByIssue = new Map()
      fineRows.map(record).forEach(fine => {
        const issueId = fine.issueId ?? fine.issue_id
        const amount = Number(fine.fineAmount ?? fine.fine_amount)
        if (issueId == null || !Number.isFinite(amount) || amount <= 0) return
        const key = String(issueId)
        const entry = finesByIssue.get(key) || { amount: 0, count: 0 }
        entry.amount += amount
        entry.count += 1
        finesByIssue.set(key, entry)
      })
      const ownIssues = issueRows.map(record).map(row => {
        const fine = finesByIssue.get(String(row.issueId ?? row.issue_id))
        return {
          ...row,
          bookId: bookIdOf(row),
          title: row.title || 'Untitled book',
          author: row.author || 'Unknown',
          accessionNo: row.accessionNo || '',
          issueDate: row.issueDate ?? row.issue_date,
          dueDate: row.dueDate ?? row.due_date,
          returnDate: row.returnDate ?? row.return_date,
          displayStatus: issueStatus(row),
          fineApplied: Boolean(fine),
          fineAmount: fine?.amount ?? null,
        }
      }).filter(row => row.displayStatus)
      setIssues(ownIssues)
      setFineIssueIds(new Set(ownIssues.filter(row => row.fineApplied).map(row => String(row.issueId ?? row.issue_id))))
    } catch (loadError) {
      if (!signal.aborted) setError(loadError?.message || 'Library records could not be loaded. Please retry.')
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [collegeId])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load, retry])

  const counts = useMemo(() => ({
    total: issues.length,
    issued: issues.filter(row => row.displayStatus === 'Issued').length,
    returned: issues.filter(row => row.displayStatus === 'Returned').length,
    overdue: issues.filter(row => row.displayStatus === 'Overdue').length,
  }), [issues])

  const visibleIssues = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return issues.filter(row => {
      const matchesFilter = filter === 'all' || (filter === 'fines' ? row.fineApplied : row.displayStatus.toLowerCase() === filter)
      const matchesSearch = !needle || [row.title, row.author, row.bookId, row.accessionNo].some(value => cleanText(value).toLowerCase().includes(needle))
      return matchesFilter && matchesSearch
    })
  }, [issues, filter, search])

  const filterOptions = [
    ['all', 'All books'], ['issued', 'Currently issued'], ['returned', 'Returned'], ['overdue', 'Overdue'], ['fines', 'Fines'],
  ]

  return <main className="portal-page faculty-library">
    <div className="faculty-library__topbar">
      <PageHeader title="Library" subtitle="Review books borrowed from your college library." />
      <section className="faculty-library__summaries" aria-label="Borrowing summary">
        <SummaryCard label="Total books borrowed" value={counts.total} detail="All borrowing records" tone="brand" />
        <SummaryCard label="Currently issued" value={counts.issued} detail="Awaiting return" tone="issued" />
        <SummaryCard label="Returned books" value={counts.returned} detail="Returned on record" tone="returned" />
        <SummaryCard label="Overdue books" value={counts.overdue} detail="Past due today" tone="overdue" />
      </section>
    </div>

    <section className="faculty-library__panel" aria-labelledby="faculty-library-heading">
      <div className="faculty-library__panel-heading">
        <div><h2 id="faculty-library-heading">Borrowing history</h2><p>Your library issues and return dates.</p></div>
        <span className="faculty-library__record-count">{loading ? 'Loading…' : `${visibleIssues.length} ${visibleIssues.length === 1 ? 'book' : 'books'}`}</span>
      </div>
      <div className="faculty-library__toolbar">
        <label className="faculty-library__search"><FiSearch aria-hidden="true" /><span className="sr-only">Search books</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search title, author or book ID" /></label>
        <div className="faculty-library__filters" aria-label="Filter borrowed books">
          {filterOptions.map(([value, label]) => <button key={value} type="button" className={filter === value ? 'is-active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
      </div>

      {error ? <div className="faculty-library__message faculty-library__message--error" role="alert"><FiAlertCircle aria-hidden="true" /><span>{error}</span><button className="erp-btn erp-btn--secondary" type="button" onClick={() => setRetry(value => value + 1)}><FiRefreshCw aria-hidden="true" /> Retry</button></div>
        : loading ? <div className="faculty-library__message" role="status">Loading your borrowed books…</div>
          : filter === 'fines' && fineIssueIds.size === 0 ? <div className="faculty-library__message faculty-library__message--empty"><FiBookOpen aria-hidden="true" /><strong>No fines found</strong><span>No fines have been recorded for your borrowed books.</span></div>
            : issues.length === 0 ? <div className="faculty-library__message faculty-library__message--empty"><FiBookOpen aria-hidden="true" /><strong>No books have been borrowed</strong><span>Your borrowed book records will appear here.</span></div>
            : visibleIssues.length === 0 ? <div className="faculty-library__message faculty-library__message--empty"><FiSearch aria-hidden="true" /><strong>No matching books</strong><span>Try another search or filter.</span></div>
              : <div className="faculty-library__table-wrap" role="region" aria-label="Borrowed books" tabIndex={0}><table className="faculty-library__table">
                <thead><tr><th scope="col">Book</th><th scope="col">Author</th><th scope="col">Book ID</th><th scope="col">Issue date</th><th scope="col">Due date</th><th scope="col">Return date</th><th scope="col">Status</th><th scope="col">Details</th></tr></thead>
                <tbody>{visibleIssues.map(row => <tr key={row.issueId ?? row.id ?? `${row.bookId}-${row.issueDate}`}>
                  <td><strong>{row.title}</strong>{row.accessionNo && <small>Accession {row.accessionNo}</small>}{filter === 'fines' && <small>Fine: {formatFine(row.fineAmount)}</small>}</td>
                  <td>{row.author}</td><td>{formatId(row.bookId)}</td><td>{formatDate(row.issueDate)}</td><td>{formatDate(row.dueDate)}</td><td>{formatDate(row.returnDate)}</td>
                  <td><span className={`faculty-library__status faculty-library__status--${row.displayStatus.toLowerCase()}`}>{row.displayStatus}</span></td>
                  <td><button type="button" className="faculty-library__details-button" onClick={() => setSelected(row)}><FiEye aria-hidden="true" /> View details</button></td>
                </tr>)}</tbody>
              </table></div>}
    </section>

    {selected && <ViewDialog title="Book details" subtitle={selected.title} onClose={() => setSelected(null)} maxWidth="620px" showExport={false}>
      <dl className="faculty-library__details">
        <div><dt>Book title</dt><dd>{selected.title}</dd></div><div><dt>Author</dt><dd>{selected.author}</dd></div>
        <div><dt>Book ID</dt><dd>{formatId(selected.bookId)}</dd></div><div><dt>Issue date</dt><dd>{formatDate(selected.issueDate)}</dd></div>
        <div><dt>Due date</dt><dd>{formatDate(selected.dueDate)}</dd></div><div><dt>Return date</dt><dd>{formatDate(selected.returnDate)}</dd></div>
        <div><dt>Status</dt><dd><span className={`faculty-library__status faculty-library__status--${selected.displayStatus.toLowerCase()}`}>{selected.displayStatus}</span></dd></div>
        {selected.fineApplied && <div><dt>Fine amount</dt><dd>{formatFine(selected.fineAmount)}</dd></div>}
      </dl>
    </ViewDialog>}
  </main>
}
