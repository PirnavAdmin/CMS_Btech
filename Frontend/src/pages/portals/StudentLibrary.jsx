import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiBookOpen, FiCalendar, FiClock, FiDollarSign, FiSearch, FiRefreshCw, FiEye, FiRotateCcw, FiInfo, FiMapPin, FiPhone, FiMail, FiCheckCircle, FiAlertCircle, FiBookmark } from 'react-icons/fi'
import { call, list, record, unwrap } from '../../services/scopedModulesService'
import { getUserCollegeId } from '../../auth/auth'
import { profileApi } from '../../api/apiEndpoints'
import './student-library.css'

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0)
const dateText = value => value ? new Date(String(value).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'â€”'
const statusText = row => {
  const status = String(row.effectiveStatus || row.status || '').toUpperCase()
  if (status === 'RETURNED') return 'Returned'
  if (status === 'OVERDUE' || (status === 'ISSUED' && row.dueDate && new Date(`${String(row.dueDate).slice(0, 10)}T23:59:59`) < new Date())) return 'Overdue'
  const days = Math.ceil((new Date(`${String(row.dueDate || '').slice(0, 10)}T23:59:59`) - new Date()) / 86400000)
  return days <= 7 ? 'Due Soon' : 'On Time'
}
const normalizeRows = value => Array.isArray(value) ? value.map(record) : []

function SummaryCard({ icon: Icon, title, value, note, tone }) {
  return <article className={`sl-summary sl-summary--${tone}`}><span className="sl-summary-icon"><Icon aria-hidden="true" /></span><span className="sl-summary-copy"><span>{title}</span><strong>{value}</strong><small>{note}</small></span></article>
}
function Empty({ title, children }) { return <div className="sl-empty"><FiBookOpen aria-hidden="true" /><strong>{title}</strong><span>{children}</span></div> }
function TableWrap({ children, label }) { return <div className="sl-table-wrap" role="region" aria-label={label} tabIndex={0}><table>{children}</table></div> }

export default function StudentLibrary() {
  const [data, setData] = useState({ books: [], issues: [], fines: [], categories: [], reservations: [], settings: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [tab, setTab] = useState('books')
  const [selected, setSelected] = useState(null)
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [historySearch, setHistorySearch] = useState('')
  const [category, setCategory] = useState('all')
  const [author, setAuthor] = useState('all')
  const [availability, setAvailability] = useState('all')
  const [historyStatus, setHistoryStatus] = useState('all')
  const [academicYear, setAcademicYear] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [historyPage, setHistoryPage] = useState(1)
  const collegeId = getUserCollegeId()

  const load = useCallback(async signal => {
    setLoading(true); setError(''); setNotice('')
    try {
      if (!/^\d+$/.test(String(collegeId)) || Number(collegeId) < 1) throw new Error('Your account is not linked to a college.')
      const profile = await profileApi.getProfile()
      if (signal.aborted) return
      const studentId = Number(profile?.studentId)
      if (!Number.isSafeInteger(studentId) || studentId < 1) throw new Error('Your student record is not linked to this account.')
      const [books, issues, fines, categories, settingsBody] = await Promise.all([
        list('library/books', { collegeId, pageSize: 200 }),
        list('library/issues', { collegeId, studentId, pageSize: 200 }),
        list('library/fines', { collegeId, studentId, pageSize: 200 }),
        list('library/categories', { collegeId, pageSize: 200 }),
        call('library/settings', { query: { collegeId } }),
      ])
      if (signal?.aborted) return
      setData({ books: normalizeRows(books), issues: normalizeRows(issues), fines: normalizeRows(fines), categories: normalizeRows(categories), reservations: [], settings: record(unwrap(settingsBody)) })
    } catch (err) {
      if (!signal?.aborted) setError(err.message || 'Unable to load library information.')
    } finally { if (!signal?.aborted) setLoading(false) }
  }, [collegeId])
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort() }, [load, retry])

  const bookById = useMemo(() => new Map(data.books.map(book => [String(book.bookId), book])), [data.books])
  const issueById = useMemo(() => new Map(data.issues.map(issue => [String(issue.issueId), issue])), [data.issues])
  const fineByIssue = useMemo(() => data.fines.reduce((map, row) => map.set(String(row.issueId), (map.get(String(row.issueId)) || 0) + (Number(row.fineAmount) || 0)), new Map()), [data.fines])
  const currentBooks = useMemo(() => data.issues.filter(row => ['ISSUED', 'OVERDUE'].includes(String(row.effectiveStatus || row.status).toUpperCase())).map(row => ({ ...bookById.get(String(row.bookId)), ...row, title: row.title || bookById.get(String(row.bookId))?.title, author: bookById.get(String(row.bookId))?.author })), [data.issues, bookById])
  const dueSoon = currentBooks.filter(row => statusText(row) === 'Due Soon').length
  const totalFine = data.fines.reduce((sum, row) => sum + Math.max(0, Number(row.balance ?? (Number(row.fineAmount) - Number(row.paidAmount))) || 0), 0)
  const totalTransactions = data.issues.length + data.issues.filter(row => String(row.status).toUpperCase() === 'RETURNED').length
  const historyYears = [...new Map(data.issues.map(row => {
    const value = String(row.academicYearId || String(row.issueDate || '').slice(0, 4))
    return [value, { value, label: row.academicYearName || value }]
  })).values()].sort((a, b) => b.label.localeCompare(a.label))
  const authors = [...new Set(data.books.map(book => book.author).filter(Boolean))].sort((a, b) => a.localeCompare(b))

  const filteredBooks = data.books.filter(book => {
    const term = search.trim().toLowerCase()
    const matchesSearch = !term || [book.title, book.author, book.isbn, book.accessionNo, book.categoryName, book.subject, book.department].some(value => String(value || '').toLowerCase().includes(term))
    return matchesSearch && (category === 'all' || String(book.categoryId) === category) && (author === 'all' || book.author === author) && (availability === 'all' || (availability === 'available' ? Number(book.availableCopies) > 0 : Number(book.availableCopies) <= 0))
  })
  const history = data.issues.filter(row => {
    const term = historySearch.trim().toLowerCase()
    const matchesSearch = !term || [row.title, row.bookTitle, row.accessionNo].some(value => String(value || '').toLowerCase().includes(term))
    const status = String(row.effectiveStatus || row.status).toUpperCase()
    const matchesStatus = historyStatus === 'all' || status === historyStatus
    const year = String(row.academicYearId || String(row.issueDate || '').slice(0, 4))
    const issueDate = String(row.issueDate || '').slice(0, 10)
    return matchesSearch && matchesStatus && (academicYear === 'all' || year === academicYear) && (!fromDate || issueDate >= fromDate) && (!toDate || issueDate <= toDate)
  })
  const pageSize = 8
  const pages = Math.max(1, Math.ceil(history.length / pageSize))
  const visibleHistory = history.slice((Math.min(historyPage, pages) - 1) * pageSize, Math.min(historyPage, pages) * pageSize)

  const reserve = async book => {
    if (data.reservations.some(row => String(row.bookId) === String(book.bookId) && ['PENDING', 'APPROVED'].includes(String(row.status).toUpperCase()))) return
    if (!window.confirm(`Send a reservation request for â€œ${book.title}â€? Library staff will review it.`)) return
    try {
      const profile = await profileApi.getProfile()
      const studentId = Number(profile?.studentId)
      if (!Number.isSafeInteger(studentId) || studentId < 1) throw new Error('Your student record is not linked to this account.')
      await call('library/reservations', { method: 'POST', body: { collegeId: Number(collegeId), studentId, bookId: Number(book.bookId), memberType: 'Student' } })
      setData(current => ({ ...current, reservations: [...current.reservations, { bookId: book.bookId, status: 'Pending' }] }))
      setNotice('Reservation request sent to the library. Staff will review your request.')
    } catch (err) { setError(err.message || 'Could not submit your reservation request.') }
  }

  const tabs = [['books', 'My Books'], ['history', 'Issue History'], ['fines', 'Fines & Dues'], ['search', 'Book Search']]
  const activeFineRows = data.fines.map(row => {
    const issue = issueById.get(String(row.issueId))
    const book = bookById.get(String(row.bookId ?? issue?.bookId))
    return { ...issue, ...book, ...row, title: row.title || issue?.title || book?.title, accessionNo: row.accessionNo || issue?.accessionNo || book?.accessionNo, dueDate: row.dueDate || issue?.dueDate, returnDate: row.returnDate || issue?.returnDate }
  })
  const finePaid = activeFineRows.reduce((sum, row) => sum + (Number(row.paidAmount) || 0), 0)
  const fineAssessed = activeFineRows.reduce((sum, row) => sum + (Number(row.fineAmount) || 0), 0)

  return <main className="portal-page sl-page">
    <header className="sl-page-heading"><span className="sl-heading-icon"><FiBookOpen aria-hidden="true" /></span><div><h1>Library</h1><p>Borrow books, check due dates and manage your library transactions.</p></div><button type="button" className="sl-refresh" onClick={() => setRetry(value => value + 1)} disabled={loading}><FiRefreshCw /> Refresh</button></header>
    {error && <div className="sl-error" role="alert"><FiAlertCircle /><span>{error}</span><button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
    {notice && <p className="sl-notice" role="status"><FiCheckCircle />{notice}</p>}
    <section className="sl-summary-grid" aria-label="Library summary">
      <SummaryCard icon={FiBookOpen} title="Issued Books" value={loading ? 'â€”' : currentBooks.length} note="Currently borrowed" tone="blue" />
      <SummaryCard icon={FiCalendar} title="Due Soon" value={loading ? 'â€”' : dueSoon} note="Within 7 days" tone="purple" />
      <SummaryCard icon={FiDollarSign} title="Outstanding Fine" value={loading ? 'â€”' : money(totalFine)} note="Unpaid library dues" tone="green" />
      <SummaryCard icon={FiClock} title="Total Transactions" value={loading ? 'â€”' : totalTransactions} note="Issues and returns" tone="orange" />
    </section>

    <div className="sl-body-grid">
      <section className="sl-main-card">
        <nav className="sl-tabs" aria-label="Library sections" role="tablist">{tabs.map(([id, title]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>{id === 'books' ? <FiBookOpen /> : id === 'history' ? <FiRotateCcw /> : id === 'fines' ? <FiDollarSign /> : <FiSearch />}{title}</button>)}</nav>
        {loading ? <div className="sl-loading" role="status"><span className="sl-spinner" />Loading your library recordsâ€¦</div> : <>
          {tab === 'books' && <section role="tabpanel" aria-label="My Books" className="sl-panel"><div className="sl-section-heading"><div><h2><FiBookOpen /> My Books</h2><p>Books currently issued to your student account</p></div><span>{currentBooks.length} issued</span></div>{currentBooks.length ? <TableWrap label="Books currently issued"><thead><tr><th>#</th><th>Book Title</th><th>Author</th><th>Accession No.</th><th>Issue Date</th><th>Due Date</th><th>Status</th><th>Action</th></tr></thead><tbody>{currentBooks.map((row, index) => <tr key={row.issueId}><td>{index + 1}</td><td><strong>{row.title || row.bookTitle || 'Book details unavailable'}</strong></td><td>{row.author || 'â€”'}</td><td>{row.accessionNo || 'â€”'}</td><td>{dateText(row.issueDate)}</td><td>{dateText(row.dueDate)}</td><td><span className={`sl-badge sl-badge--${statusText(row).toLowerCase().replace(' ', '-')}`}>{statusText(row)}</span></td><td><button className="sl-icon-button" type="button" aria-label={`View issue information for ${row.title || row.bookTitle}`} onClick={() => setSelected({ ...row, type: 'issue' })}><FiEye /> View</button></td></tr>)}</tbody></TableWrap> : <Empty title="No books issued">When the library issues books to your account, theyâ€™ll appear here.</Empty>}</section>}
          {tab === 'history' && <section role="tabpanel" aria-label="Issue History" className="sl-panel"><div className="sl-section-heading"><div><h2><FiRotateCcw /> Issue History</h2><p>Your library issue and return transactions</p></div><span>{history.length} records</span></div><div className="sl-filters"><label className="sl-search"><FiSearch /><input value={historySearch} onChange={e => { setHistorySearch(e.target.value); setHistoryPage(1) }} placeholder="Search title or accession number" aria-label="Search issue history" /></label><label>Issue year<select value={academicYear} onChange={e => setAcademicYear(e.target.value)}><option value="all">All years</option>{historyYears.map(year => <option key={year.value} value={year.value}>{year.label}</option>)}</select></label><label>Status<select value={historyStatus} onChange={e => { setHistoryStatus(e.target.value); setHistoryPage(1) }}><option value="all">All statuses</option><option value="ISSUED">Issued</option><option value="RETURNED">Returned</option><option value="OVERDUE">Overdue</option><option value="LOST">Lost</option></select></label><label>From<input type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); setHistoryPage(1) }} /></label><label>To<input type="date" value={toDate} onChange={e => { setToDate(e.target.value); setHistoryPage(1) }} /></label></div>{history.length ? <><TableWrap label="Issue and return history"><thead><tr><th>#</th><th>Book Title</th><th>Accession No.</th><th>Issue Date</th><th>Due Date</th><th>Return Date</th><th>Fine Amount</th><th>Status</th></tr></thead><tbody>{visibleHistory.map((item, index) => { const row = { ...bookById.get(String(item.bookId)), ...item }; return <tr key={row.issueId}><td>{(Math.min(historyPage, pages) - 1) * pageSize + index + 1}</td><td>{row.title || row.bookTitle || 'Book details unavailable'}</td><td>{row.accessionNo || 'â€”'}</td><td>{dateText(row.issueDate)}</td><td>{dateText(row.dueDate)}</td><td>{dateText(row.returnDate)}</td><td>{money(row.fineAmount ?? fineByIssue.get(String(row.issueId)))}</td><td><span className={`sl-badge sl-badge--${statusText(row).toLowerCase().replace(' ', '-')}`}>{statusText(row)}</span></td></tr>})}</tbody></TableWrap><div className="sl-pagination"><span>Showing {history.length ? (Math.min(historyPage, pages) - 1) * pageSize + 1 : 0}â€“{Math.min(historyPage * pageSize, history.length)} of {history.length}</span><div><button type="button" onClick={() => setHistoryPage(p => Math.max(1, p - 1))} disabled={historyPage <= 1}>Previous</button><span>{Math.min(historyPage, pages)} / {pages}</span><button type="button" onClick={() => setHistoryPage(p => Math.min(pages, p + 1))} disabled={historyPage >= pages}>Next</button></div></div></> : <Empty title="No matching history">Try changing the search or filters.</Empty>}</section>}
          {tab === 'fines' && <section role="tabpanel" aria-label="Fines and Dues" className="sl-panel"><div className="sl-section-heading"><div><h2><FiDollarSign /> Fines &amp; Dues</h2><p>Fine assessments and payment status from library records</p></div></div><div className="sl-fine-summary"><article><span>Total fine assessed</span><strong>{money(fineAssessed)}</strong></article><article><span>Paid fine</span><strong>{money(finePaid)}</strong></article><article><span>Outstanding</span><strong>{money(totalFine)}</strong></article></div>{activeFineRows.length ? <TableWrap label="Library fines"><thead><tr><th>#</th><th>Book Title</th><th>Accession No.</th><th>Due Date</th><th>Return Date</th><th>Fine Amount</th><th>Payment Status</th><th>Action</th></tr></thead><tbody>{activeFineRows.map((row, index) => <tr key={row.fineId}><td>{index + 1}</td><td>{row.title || row.bookTitle || 'Book details unavailable'}</td><td>{row.accessionNo || 'â€”'}</td><td>{dateText(row.dueDate)}</td><td>{dateText(row.returnDate)}</td><td>{money(row.fineAmount)}</td><td><span className={`sl-badge sl-badge--${String(row.status || '').toLowerCase().replace('_', '-')}`}>{String(row.status || 'Unknown').replaceAll('_', ' ')}</span></td><td>{Number(row.balance) > 0 ? <span className="sl-unavailable">Pay through library office</span> : <button type="button" className="sl-icon-button" onClick={() => setSelected({ ...row, type: 'fine' })}><FiEye /> Details</button>}</td></tr>)}</tbody></TableWrap> : <Empty title="No fines or dues">No fine records are currently linked to your student account.</Empty>}<p className="sl-payment-note">Online fine payment is not available through this portal yet. Please contact the library office; balances update from verified library payment records.</p></section>}
          {tab === 'search' && <section role="tabpanel" aria-label="Book Search" className="sl-panel"><div className="sl-section-heading"><div><h2><FiSearch /> Book Search</h2><p>Search the current library catalog and availability</p></div><span>{filteredBooks.length} books</span></div><div className="sl-filters sl-book-filters"><label className="sl-search"><FiSearch /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Title, author, ISBN, accession, subjectâ€¦" aria-label="Search books" /></label><label>Category<select value={category} onChange={e => setCategory(e.target.value)}><option value="all">All categories</option>{data.categories.map(row => <option value={row.categoryId} key={row.categoryId}>{row.categoryName}</option>)}</select></label><label>Author<select value={author} onChange={e => setAuthor(e.target.value)}><option value="all">All authors</option>{authors.map(item => <option key={item}>{item}</option>)}</select></label><label>Availability<select value={availability} onChange={e => setAvailability(e.target.value)}><option value="all">All books</option><option value="available">Available</option><option value="unavailable">Issued / unavailable</option></select></label></div>{filteredBooks.length ? <div className="sl-book-grid">{filteredBooks.map(book => <article className="sl-book-card" key={book.bookId}><span className="sl-book-cover"><FiBookOpen /></span><div className="sl-book-copy"><span className="sl-book-category">{book.categoryName || 'Library book'}</span><h3>{book.title || 'Untitled book'}</h3><p>{book.author || 'Author not listed'}</p><dl><div><dt>ISBN</dt><dd>{book.isbn || 'â€”'}</dd></div><div><dt>Accession</dt><dd>{book.accessionNo || 'â€”'}</dd></div><div><dt>Copies</dt><dd>{Number(book.availableCopies) || 0} available</dd></div></dl><span className={`sl-badge sl-badge--${Number(book.availableCopies) > 0 ? 'available' : 'unavailable'}`}>{Number(book.availableCopies) > 0 ? 'Available' : 'Issued / unavailable'}</span><div className="sl-book-actions"><button type="button" className="sl-icon-button" onClick={() => setSelected({ ...book, type: 'book' })}><FiEye /> Details</button>{Number(book.availableCopies) <= 0 && <button type="button" className="sl-primary-button" onClick={() => reserve(book)}><FiBookmark /> Reserve</button>}</div></div></article>)}</div> : <Empty title="No books found">Try another title, author, ISBN, accession number, or filter.</Empty>}</section>}
        </>}
      </section>

      <aside className="sl-aside"><section className="sl-info-card"><span className="sl-library-art"><FiBookOpen aria-hidden="true" /></span><div className="sl-aside-title"><h2>{data.settings?.libraryName || 'Library Information'}</h2><span>Library Information</span></div><dl className="sl-contact-list"><div><FiClock /><dt>Hours</dt><dd>{data.settings?.openingTime && data.settings?.closingTime ? `${String(data.settings.openingTime).slice(0, 5)} â€“ ${String(data.settings.closingTime).slice(0, 5)}` : 'Hours not configured'}</dd></div>{data.settings?.location && <div><FiMapPin /><dt>Location</dt><dd>{data.settings.location}</dd></div>}{data.settings?.phone && <div><FiPhone /><dt>Contact</dt><dd>{data.settings.phone}</dd></div>}{data.settings?.email && <div><FiMail /><dt>Email</dt><dd>{data.settings.email}</dd></div>}</dl>{data.settings && <p className="sl-limit-note">Borrowing limit: {data.settings.maxStudentBooks ?? 'â€”'} books Â· {data.settings.borrowingDays ?? 'â€”'} days</p>}</section><section className="sl-aside-fine"><span className="sl-fine-icon"><FiDollarSign /></span><div><span>Your Fines &amp; Dues</span><strong>{money(totalFine)}</strong><small>{totalFine > 0 ? 'Outstanding balance' : 'No outstanding fine'}</small></div>{totalFine > 0 && <span className="sl-contact-reminder">Contact library</span>}</section></aside>
    </div>
    <section className="sl-important"><span><FiInfo /></span><div><h2>Important Information</h2><ul><li>Return books before the due date to avoid fines.</li><li>Follow the college library borrowing rules and configured limits.</li><li>Check book availability before visiting the library.</li><li>Contact library staff for assistance with reservations and fine payments.</li></ul></div></section>
    {selected && <div className="sl-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null) }}><section className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-modal-title"><button className="sl-modal-close" type="button" onClick={() => setSelected(null)} aria-label="Close details">Ã—</button><h2 id="sl-modal-title">{selected.type === 'issue' ? 'Issue Information' : selected.type === 'fine' ? 'Fine Details' : 'Book Details'}</h2><dl>{Object.entries(selected).filter(([key, value]) => value != null && !['type', 'remarks'].includes(key) && typeof value !== 'object').slice(0, 16).map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase())}</dt><dd>{/date/i.test(key) ? dateText(value) : String(value)}</dd></div>)}</dl></section></div>}
  </main>
}
