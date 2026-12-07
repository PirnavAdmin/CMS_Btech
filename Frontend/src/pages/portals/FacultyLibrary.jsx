import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiBookOpen, FiCheckCircle, FiClock, FiEye, FiRefreshCw, FiSearch } from 'react-icons/fi'
import PortalLayout from '../../layouts/PortalLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import { getUserCollegeId } from '../../auth/auth.js'
import { loadLibrary } from '../../services/scopedModulesService.js'
import './faculty-library.css'

const emptyLibrary = { books: [], circulation: [], fines: [], resourceErrors: {} }
const cleanText = value => String(value ?? '').trim()
const dateValue = value => cleanText(value).slice(0, 10)
const localToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const formatDate = value => {
  const date = dateValue(value)
  if (!date) return '—'
  const parsed = new Date(`${date}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
const formatMoney = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0)
const formatId = value => value === '' || value == null ? '—' : String(value)
const statusClass = value => cleanText(value).toLowerCase().replace(/\s+/g, '-')
const dayNumber = value => {
  const date = dateValue(value)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) / 86400000 : NaN
}
const overdueDays = (dueDate, endDate) => {
  const due = dayNumber(dueDate), end = dayNumber(endDate)
  return Number.isFinite(due) && Number.isFinite(end) ? Math.max(0, end - due) : 0
}

function SummaryCard({ icon: Icon, label, value, tone }) {
  return <article className={`faculty-library__summary faculty-library__summary--${tone}`}>
    <span className="faculty-library__summary-icon"><Icon aria-hidden="true" /></span>
    <span className="faculty-library__summary-copy"><span>{label}</span><strong>{value}</strong></span>
  </article>
}

function decorateIssues(issues, fines, books) {
  const bookById = new Map(books.map(book => [String(book.bookId ?? book.id), book]))
  const finesByIssue = new Map()
  for (const fine of fines) {
    const key = String(fine.issueId)
    const current = finesByIssue.get(key) || { amount: 0, paidAmount: 0, balance: 0, statuses: [], payments: [] }
    current.amount += Number(fine.amount) || 0
    current.paidAmount += Number(fine.paidAmount) || 0
    current.balance += Number(fine.balance) || 0
    current.statuses.push(fine.status)
    current.payments.push(fine)
    finesByIssue.set(key, current)
  }
  const today = localToday()
  return issues.map(issue => {
    const book = bookById.get(String(issue.bookId))
    const endDate = issue.returnDate || today
    const daysLate = Number.isFinite(Number(issue.overdueDays))
      ? Math.max(0, Number(issue.overdueDays))
      : overdueDays(issue.dueDate, endDate)
    const rawStatus = cleanText(issue.status).toLowerCase()
    const returned = Boolean(issue.returnDate) || rawStatus === 'returned'
    const daysUntilDue = dayNumber(issue.dueDate) - dayNumber(today)
    const displayStatus = returned
      ? daysLate > 0 ? 'Returned Late' : 'Returned On Time'
      : rawStatus === 'lost' ? 'Lost'
        : rawStatus === 'cancelled' ? 'Cancelled'
          : daysLate > 0 ? 'Overdue' : daysUntilDue <= 7 ? 'Due Soon' : 'Issued'
    const fine = finesByIssue.get(String(issue.issueId ?? issue.id))
    const latestPayment = fine?.payments.slice().sort((a, b) => dateValue(b.paidDate).localeCompare(dateValue(a.paidDate)))[0]
    const paymentStatus = !fine ? 'No fine'
      : fine.balance <= 0 && fine.statuses.every(status => status === 'Waived') ? 'Waived'
        : fine.balance <= 0 ? 'Paid'
          : fine.paidAmount > 0 ? 'Partially paid' : 'Pending'
    return {
      ...issue,
      title: issue.bookTitle || issue.title || book?.title || 'Untitled book',
      author: issue.author || book?.author || '—',
      bookId: issue.bookId ?? book?.bookId ?? '',
      accessionNo: issue.accession || issue.accessionNo || book?.accessionNo || '',
      issueDate: dateValue(issue.issueDate),
      dueDate: dateValue(issue.dueDate),
      returnDate: dateValue(issue.returnDate),
      displayStatus,
      overdueDays: daysLate,
      fineAmount: fine?.amount || 0,
      paidAmount: fine?.paidAmount || 0,
      pendingFine: fine?.balance || 0,
      paymentStatus,
      paidAt: latestPayment?.paidDate || '',
    }
  })
}

export default function FacultyLibraryPage() {
  return <PortalLayout title="Library" screen="library"><FacultyLibraryDashboard /></PortalLayout>
}

export function FacultyLibraryDashboard() {
  const [snapshot, setSnapshot] = useState({ collegeId: null, library: emptyLibrary, loaded: false, error: '' })
  const [retry, setRetry] = useState(0)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [selectedIssueId, setSelectedIssueId] = useState('')
  const requestId = useRef(0)
  const collegeId = getUserCollegeId()
  const hasLoaded = snapshot.collegeId === collegeId && snapshot.loaded
  const library = hasLoaded ? snapshot.library : emptyLibrary
  const loadError = hasLoaded ? snapshot.error : ''
  const loading = !hasLoaded

  const refresh = useCallback(async () => {
    const currentRequest = ++requestId.current
    try {
      const result = await loadLibrary({ collegeId, includeDirectories: false, facultySelf: true })
      const errors = result.resourceErrors || {}
      const messages = ['issues', 'books', 'fines']
        .filter(resource => errors[resource])
        .map(resource => `Library ${resource}: ${errors[resource].message || 'could not be loaded.'}`)
      if (requestId.current === currentRequest) setSnapshot({ collegeId, library: result, loaded: true, error: messages.join(' ') })
    } catch (error) {
      if (requestId.current === currentRequest) {
        setSnapshot(current => ({
          collegeId,
          library: current.collegeId === collegeId ? current.library : emptyLibrary,
          loaded: true,
          error: error?.message || 'Library records could not be loaded.',
        }))
      }
    }
  }, [collegeId])

  useEffect(() => {
    let inFlight = false
    const load = async () => {
      if (inFlight) return
      inFlight = true
      try {
        await refresh()
      } finally {
        inFlight = false
      }
    }
    const loadIfVisible = () => { if (document.visibilityState === 'visible') load() }
    load()
    const interval = window.setInterval(loadIfVisible, 30000)
    document.addEventListener('visibilitychange', loadIfVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', loadIfVisible)
    }
  }, [refresh, retry])

  const allRows = useMemo(
    () => decorateIssues(library.circulation || [], library.fines || [], library.books || []),
    [library],
  )
  const selected = allRows.find(row => String(row.issueId ?? row.id) === selectedIssueId)
  const counts = useMemo(() => ({
    total: allRows.length,
    issued: allRows.filter(row => ['Issued', 'Due Soon', 'Overdue'].includes(row.displayStatus)).length,
    dueSoon: allRows.filter(row => row.displayStatus === 'Due Soon').length,
    overdue: allRows.filter(row => row.displayStatus === 'Overdue').length,
    returned: allRows.filter(row => row.displayStatus.startsWith('Returned')).length,
    pending: allRows.reduce((sum, row) => sum + row.pendingFine, 0),
  }), [allRows])
  const visibleRows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return allRows.filter(row => {
      const matchesFilter = filter === 'all'
        || (filter === 'returned' ? row.displayStatus.startsWith('Returned') : row.displayStatus.toLowerCase() === filter)
      const matchesSearch = !needle || [row.title, row.author, row.bookId, row.accessionNo, row.borrowerName]
        .some(value => cleanText(value).toLowerCase().includes(needle))
      return matchesFilter && matchesSearch
    })
  }, [allRows, filter, search])

  const filterOptions = [['all', 'All books'], ['issued', 'Issued'], ['due soon', 'Due soon'], ['overdue', 'Overdue'], ['returned', 'Returned']]

  return <main className="portal-page faculty-library">
    <PageHeader title="Library" subtitle="Review your college library records." />

    <section className="faculty-library__summaries" aria-label="Library summary">
      <SummaryCard icon={FiBookOpen} label="Total books borrowed" value={counts.total} tone="brand" />
      <SummaryCard icon={FiClock} label="Currently issued" value={counts.issued} tone="issued" />
      <SummaryCard icon={FiClock} label="Due soon" value={counts.dueSoon} tone="due" />
      <SummaryCard icon={FiAlertCircle} label="Overdue books" value={counts.overdue} tone="overdue" />
      <SummaryCard icon={FiCheckCircle} label="Returned books" value={counts.returned} tone="returned" />
      <SummaryCard icon={FiAlertCircle} label="Pending fines" value={formatMoney(counts.pending)} tone="fine" />
    </section>

    <section className="faculty-library__panel" aria-labelledby="faculty-library-heading">
      <div className="faculty-library__panel-heading">
        <div><h2 id="faculty-library-heading">Library records</h2><p>Live records shared with the college librarian.</p></div>
        <span className="faculty-library__record-count">{loading ? 'Refreshing…' : `${visibleRows.length} ${visibleRows.length === 1 ? 'record' : 'records'}`}</span>
      </div>
      <div className="faculty-library__toolbar">
        <label className="faculty-library__search"><FiSearch aria-hidden="true" /><span className="sr-only">Search books</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search title, author or book ID" /></label>
        <div className="faculty-library__filters" aria-label="Filter library records">
          {filterOptions.map(([value, label]) => <button key={value} type="button" className={filter === value ? 'is-active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
      </div>

      {loadError && <div className="faculty-library__live-message" role="alert"><FiAlertCircle aria-hidden="true" /><span>{loadError}</span><button type="button" onClick={() => setRetry(value => value + 1)}><FiRefreshCw aria-hidden="true" /> Retry library data</button></div>}
      {!hasLoaded && loading ? <div className="faculty-library__message" role="status">Loading shared library records…</div>
        : visibleRows.length === 0 ? <div className="faculty-library__message faculty-library__message--empty"><FiBookOpen aria-hidden="true" /><strong>{allRows.length ? 'No matching records' : 'No library records available'}</strong><span>{allRows.length ? 'Try another search or status filter.' : loadError ? 'Refresh to try loading the shared library data again.' : 'Library records will appear here when available.'}</span></div>
          : <div className="faculty-library__table-wrap" role="region" aria-label="Library records" tabIndex={0}><table className="faculty-library__table">
            <thead><tr><th scope="col">Book</th><th scope="col">Author</th><th scope="col">Book ID</th><th scope="col">Issue date</th><th scope="col">Due date</th><th scope="col">Return date</th><th scope="col">Status</th><th scope="col">Overdue days</th><th scope="col">Fine / payment</th><th scope="col">Details</th></tr></thead>
            <tbody>{visibleRows.map(row => <tr key={String(row.issueId ?? row.id)}>
              <td><strong>{row.title}</strong><small>{row.borrowerName || row.borrowerCode || 'Library issue'}</small></td>
              <td>{row.author}</td><td>{formatId(row.bookId)}</td><td>{formatDate(row.issueDate)}</td><td>{formatDate(row.dueDate)}</td><td>{formatDate(row.returnDate)}</td>
              <td><span className={`faculty-library__status faculty-library__status--${statusClass(row.displayStatus)}`}>{row.displayStatus}</span></td>
              <td>{row.overdueDays}</td>
              <td><strong>{formatMoney(row.fineAmount)}</strong><small className={`faculty-library__payment faculty-library__payment--${statusClass(row.paymentStatus)}`}>{row.paymentStatus}{row.pendingFine > 0 ? ` · ${formatMoney(row.pendingFine)} pending` : ''}</small></td>
              <td><div className="faculty-library__actions">
                <button type="button" className="faculty-library__details-button" aria-label={`View details for ${row.title}`} onClick={() => setSelectedIssueId(String(row.issueId ?? row.id))}><FiEye aria-hidden="true" /> Details</button>
              </div></td>
            </tr>)}</tbody>
          </table></div>}
    </section>

    {selected && <ViewDialog title="Book details" subtitle={selected.title} onClose={() => setSelectedIssueId('')} maxWidth="680px" showExport={false}>
      <dl className="faculty-library__details">
        <div><dt>Book title</dt><dd>{selected.title}</dd></div><div><dt>Author</dt><dd>{selected.author}</dd></div>
        <div><dt>Book ID</dt><dd>{formatId(selected.bookId)}</dd></div><div><dt>Accession number</dt><dd>{formatId(selected.accessionNo)}</dd></div>
        <div><dt>Borrower</dt><dd>{selected.borrowerName || selected.borrowerCode || '—'}</dd></div>
        <div><dt>Issue date</dt><dd>{formatDate(selected.issueDate)}</dd></div><div><dt>Due date</dt><dd>{formatDate(selected.dueDate)}</dd></div>
        <div><dt>Return date</dt><dd>{formatDate(selected.returnDate)}</dd></div>
        <div><dt>Status</dt><dd><span className={`faculty-library__status faculty-library__status--${statusClass(selected.displayStatus)}`}>{selected.displayStatus}</span></dd></div>
        <div><dt>Overdue days</dt><dd>{selected.overdueDays}</dd></div>
        <div><dt>Fine amount</dt><dd>{formatMoney(selected.fineAmount)}</dd></div><div><dt>Payment status</dt><dd>{selected.paymentStatus}</dd></div>
        <div><dt>Paid amount</dt><dd>{formatMoney(selected.paidAmount)}</dd></div>
        {selected.paidAt && <div><dt>Paid on</dt><dd>{formatDate(selected.paidAt)}</dd></div>}
        {selected.remarks && <div><dt>Remarks</dt><dd>{selected.remarks}</dd></div>}
      </dl>
    </ViewDialog>}
  </main>
}
