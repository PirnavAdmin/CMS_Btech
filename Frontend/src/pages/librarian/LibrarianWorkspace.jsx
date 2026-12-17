import { Children, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiAlertCircle, FiBookOpen, FiCheck, FiCheckCircle, FiChevronDown, FiClock, FiEdit2, FiEye, FiFilter, FiLayers, FiPlus, FiRefreshCw, FiSearch, FiTrash2, FiUsers, FiX } from 'react-icons/fi'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { MyProfile } from '../profile/MyProfile.jsx'
import TablePagination from '../../components/TablePagination.jsx'
import { call, dateOnly, list, record, unwrap } from '../../services/scopedModulesService.js'
import useScopedModule from '../../services/useScopedModule.js'
import './LibrarianPortal.css'
import { useLibrarianRefreshRegistration } from './LibrarianRefreshContext.jsx'

const directory = {
  'book-categories': {
    path: 'categories', id: 'categoryId', title: 'Book Categories',
    fields: [['categoryCode', 'Code', 'text', 30], ['categoryName', 'Name', 'text', 100], ['description', 'Description', 'optional', 500], ['status', 'Active', 'checkbox']],
    defaults: { status: true },
  },
  'authors-publishers': {
    path: 'authors-publishers', id: 'id', title: 'Authors & Publishers',
    fields: [['type', 'Type', ['Author', 'Publisher']], ['name', 'Name', 'text', 200], ['books', 'Books', 'optional', 500]],
    defaults: { type: 'Author' },
  },
  'faculty-accounts': {
    path: 'faculty-accounts', id: 'accountId', title: 'Faculty Library Membership',
    fields: [['employeeId', 'Employee ID', 'text', 50], ['name', 'Name', 'text', 200], ['department', 'Department', 'text', 100], ['membershipStatus', 'Membership status', ['Active', 'Suspended', 'Inactive']], ['borrowLimit', 'Borrow limit', 'number', 1, 20]],
    defaults: { membershipStatus: 'Active', borrowLimit: 5 },
  },
}

const configuration = {
  'fine-rules': {
    title: 'Fine Rules',
    fields: [['finePerDay', 'Fine per day', 'decimal', 0, 99999.99], ['gracePeriodDays', 'Grace period (days)', 'number', 0, 365], ['maximumFine', 'Maximum fine', 'decimal', 0, 999999.99], ['lostBookCharge', 'Lost book charge', 'decimal', 0, 999999.99], ['damagedBookCharge', 'Damaged book charge', 'decimal', 0, 999999.99]],
  },
  settings: {
    title: 'Library Settings',
    fields: [['libraryName', 'Library name', 'text', 200], ['openingTime', 'Opening time', 'time'], ['closingTime', 'Closing time', 'time'], ['maxStudentBooks', 'Maximum books per student', 'number', 1, 50], ['maxFacultyBooks', 'Maximum books per faculty member', 'number', 1, 50], ['borrowingDays', 'Borrowing period (days)', 'number', 1, 365], ['renewalLimit', 'Renewal limit', 'number', 0, 10], ['reservationLimit', 'Reservation limit', 'number', 0, 10]],
  },
}

const inventoryScreens = {
  'book-copies': 'Book Copies / Stock',
  inventory: 'Inventory',
  'damaged-books': 'Damaged Books',
  'lost-books': 'Lost Books',
}

const conditions = ['Available', 'Damaged', 'Lost', 'Missing', 'Withdrawn']
const empty = { items: [] }
const request = (path, collegeId, options = {}) =>
  call('library/' + path, { ...options, query: { collegeId } })

async function loadWorkspace({ collegeId, area }) {
  if (area === 'notifications') {
    const [libraryResult, announcementResult] = await Promise.allSettled([
      list('library/notifications', { collegeId }),
      announcementsApi.list({ collegeId, page: 1, pageSize: 100 }),
    ])
    if (libraryResult.status === 'rejected') throw libraryResult.reason
    const libraryItems = libraryResult.value.map(row => ({
      ...row,
      id: `library-${row.notificationId}`,
      notificationSource: 'library',
      notificationChannel: 'Library activity',
    }))
    const announcementItems = announcementResult.status === 'fulfilled'
      ? announcementResult.value.map(row => ({
        ...row,
        id: `announcement-${row.announcementId ?? row.id}`,
        notificationId: row.announcementId ?? row.id,
        detail: row.description || row.message || '',
        notificationType: row.categoryName || row.category || 'Announcement',
        createdAt: row.publishedOn || row.createdAt,
        isRead: row.isRead ? 1 : 0,
        notificationSource: 'announcement',
        notificationChannel: 'Announcement',
      }))
      : []
    const items = [...libraryItems, ...announcementItems].sort((a, b) =>
      (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
    return {
      items,
      feedWarning: announcementResult.status === 'rejected'
        ? 'Announcements could not be loaded. Library activity notifications are still available.'
        : '',
    }
  }
  if (area === 'faculty-accounts') {
    const [facultyResult, issuesResult] = await Promise.allSettled([
      list('library/members/faculty', { collegeId }), list('library/issues', { collegeId }),
    ])
    if (facultyResult.status === 'rejected') throw facultyResult.reason
    const directoryRows = facultyResult.value
    const issueRows = issuesResult.status === 'fulfilled' ? issuesResult.value : []
    return { items: directoryRows.map(row => ({
      ...row,
      id: row.membershipId || `directory-${row.profileId}`,
      profileId: row.profileId,
      accountId: row.membershipId,
      membershipId: row.membershipId,
      employeeId: row.memberCode || String(row.profileId),
      name: row.name,
      department: row.department || '',
      membershipStatus: row.membershipId ? row.membershipStatus : 'Not enrolled',
      borrowLimit: row.borrowLimit ?? 5,
      activeLoans: issueRows.filter(issue => Number(issue.facultyId ?? issue.profileId) === Number(row.profileId) && ['ISSUED', 'OVERDUE'].includes(String(issue.effectiveStatus || issue.status).toUpperCase())).length,
      employmentActive: true,
      directoryLinked: true,
    })).filter(row => row.name && row.profileId), books: [] }
  }
  if (area === 'student-accounts') {
    const [students, loans, memberships] = await Promise.all([
      list('students', { collegeId }),
      list('library/issues', { collegeId }),
      list('library/memberships', { collegeId, memberType: 'Student' }),
    ])
    const belongs = row => Number(row.collegeId ?? row.college_id ?? row.CollegeId) === Number(collegeId)
    const activeLoans = new Map()
    loans.filter(belongs).filter(row => ['ISSUED', 'OVERDUE'].includes(String(row.status || '').toUpperCase())).forEach(row => {
      const id = String(row.studentId ?? '')
      if (id) activeLoans.set(id, (activeLoans.get(id) || 0) + 1)
    })
    const byProfile = new Map(memberships.map(row => [String(row.profileId), row]))
    return { items: students.filter(belongs).map(row => ({
      ...row,
      id: row.studentId ?? row.id,
      studentId: row.studentId ?? row.id,
      studentCode: row.studentCode || row.admissionNumber || row.rollNumber || String(row.studentId ?? row.id),
      name: row.fullName || row.studentName || row.name,
      department: row.branchName || row.departmentName || row.department || '',
      campusStatus: row.status === true || row.status === 1 || String(row.status).toLowerCase() === 'active' ? 'Active' : 'Inactive',
      activeLoans: activeLoans.get(String(row.studentId ?? row.id)) || 0,
      membership: byProfile.get(String(row.studentId ?? row.id)) || null,
    })) }
  }
  if (area === 'stock-verification') {
    const [details, books, copies] = await Promise.all([
      request('inventory/stock-verification', collegeId).then(value => record(unwrap(value))),
      list('library/books', { collegeId, status: true }),
      list('library/inventory', { collegeId }),
    ])
    const stockRows = books.map(book => {
      const bookId = book.bookId ?? book.id
      const registered = copies.filter(copy => Number(copy.bookId) === Number(bookId))
      const count = condition => registered.filter(copy => String(copy.condition).toLowerCase() === condition.toLowerCase()).length
      const catalogTotal = Number(book.totalCopies) || 0
      const trackedTotal = registered.length
      return {
        id: bookId, title: book.title, author: book.author, category: book.categoryName,
        catalogTotal, catalogAvailable: Number(book.availableCopies) || 0,
        trackedTotal, trackedAvailable: count('Available'), damaged: count('Damaged'), lost: count('Lost'),
        missing: count('Missing'), withdrawn: count('Withdrawn'),
        copies: registered.map(copy => ({ ...copy, id: copy.inventoryId })),
        status: catalogTotal === trackedTotal ? 'Matched' : 'Review',
      }
    })
    return { details, stockRows, books, copies }
  }
  if (configuration[area]) {
    return { details: record(unwrap(await request(area, collegeId))) }
  }

  const path = directory[area]?.path || (inventoryScreens[area] ? 'inventory' : area)
  const condition = { 'damaged-books': 'Damaged', 'lost-books': 'Lost' }[area]
  const [items, books] = await Promise.all([
    list('library/' + path, { collegeId, condition }),
    inventoryScreens[area] ? list('library/books', { collegeId, status: true }) : Promise.resolve([]),
  ])
  return { items, books }
}

const label = value => String(value ?? '').replace(/[_-]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
const statusClass = value => `librarian-status is-${String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
const display = value => value == null || value === '' ? '—' : value
const isChecked = value => value === true || Number(value) === 1
const centeredColumns = new Set(['id', 'studentId', 'studentCode', 'employeeId', 'isbn', 'accessionNo', 'issueId', 'issueDate', 'dueDate', 'returnDate', 'overdueDays', 'fineLabel', 'paidLabel', 'balanceLabel', 'status', 'displayStatus', 'membershipStatus', 'campusStatus', 'accountStatus', 'condition', 'type', 'createdAt', 'totalCopies', 'availableCopies', 'issuedCopies', 'activeLoans', 'borrowLimit', 'titles', 'loanCount', 'lastIssueDate', 'catalogTotal', 'catalogAvailable', 'trackedTotal', 'trackedAvailable'])
const fieldExamples = {
  categoryCode: ['e.g. CSE', 'Use a short, unique code staff will recognize.'],
  categoryName: ['e.g. Computer Science', 'Choose a name that describes the collection clearly.'],
  description: ['e.g. Programming, algorithms, and software engineering', 'Optional note to distinguish this category.'],
  books: ['e.g. Introduction to Algorithms; Algorithms Unlocked', 'Optional titles associated with this contributor.'],
  employeeId: ['e.g. EMP-2026-014', 'Enter the ID exactly as it appears in your college faculty directory.'],
  name: ['e.g. Asha Rao', 'Enter the faculty member’s official name.'],
  department: ['e.g. Computer Science', 'Enter the department shown in the college directory.'],
  borrowLimit: ['e.g. 5', 'Set this according to the college’s approved borrowing policy.'],
  finePerDay: ['e.g. 5.00', 'Enter the approved daily late fee in rupees.'],
  gracePeriodDays: ['e.g. 0', 'Number of late days before charges begin.'],
  maximumFine: ['e.g. 500.00', 'Maximum approved overdue charge in rupees.'],
  lostBookCharge: ['e.g. 1200.00', 'Approved replacement charge in rupees.'],
  damagedBookCharge: ['e.g. 300.00', 'Approved damage charge in rupees.'],
  libraryName: ['e.g. Central Library', 'Name displayed for this college’s library.'],
  maxStudentBooks: ['e.g. 3', 'Maximum active loans for a student, as set by policy.'],
  maxFacultyBooks: ['e.g. 5', 'Maximum active loans for a faculty member, as set by policy.'],
  borrowingDays: ['e.g. 14', 'Standard loan period in days.'],
  renewalLimit: ['e.g. 2', 'Maximum renewals allowed by policy.'],
  reservationLimit: ['e.g. 2', 'Maximum active reservations allowed by policy.'],
  openingTime: ['e.g. 08:00', 'Use 24-hour time, such as 13:30 for 1:30 PM.'],
  closingTime: ['e.g. 18:00', 'Use 24-hour time and keep it later than opening time.'],
}

function Table({ items, columns, actions, emptyTitle = 'No records found', emptyDescription = 'Try changing the search or filter.' }) {
  const [page, setPage] = useState(1)
  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const visible = items.slice((Math.min(page, totalPages) - 1) * pageSize, Math.min(page, totalPages) * pageSize)
  if (!items.length) return <div className="librarian-empty"><FiBookOpen aria-hidden="true" /><strong>{emptyTitle}</strong><span>{emptyDescription}</span></div>
  const tableMinWidth = columns.length >= 9 ? 1180 : columns.length >= 7 ? 1040 : columns.length >= 5 ? 820 : 640
  return <div className="librarian-local-table"><table style={{ minWidth: tableMinWidth, tableLayout: 'fixed' }}>
    <thead><tr>{columns.map(([key, label]) => <th key={key} scope="col" className={centeredColumns.has(key) ? 'is-centered' : ''}>{label}</th>)}{actions && <th scope="col" className="is-centered">Actions</th>}</tr></thead>
    <tbody>{visible.map(row => <tr key={row.id}>
      {columns.map(([key, , format]) => <td key={key} className={centeredColumns.has(key) ? 'is-centered' : ''}>{format ? format(row[key], row) : key.toLowerCase().includes('status') || key === 'condition' || key === 'type' ? <span className={statusClass(row[key])}>{label(row[key])}</span> : display(row[key])}</td>)}
      {actions && <td className="librarian-action-cell is-centered">{actions(row)}</td>}
    </tr>)}</tbody>
  </table><TablePagination page={Math.min(page, totalPages)} totalPages={totalPages} onPageChange={setPage} /></div>
}

function PageHeading({ title }) {
  return <header className="librarian-content-heading"><h1>{title}</h1></header>
}

function MetricCards({ items, className = '' }) {
  return <div className={`librarian-inventory-summary${className ? ` ${className}` : ''}`}>{items.map(([name, value, Icon = FiLayers]) => <article key={name}><span><Icon aria-hidden="true" />{name}</span><strong>{value ?? '—'}</strong></article>)}</div>
}

function Dialog({ title, description, onClose, children, danger = false }) {
  useEffect(() => {
    const closeOnEscape = event => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  return createPortal(<div className="librarian-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="librarian-modal" role={danger ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="librarian-dialog-title">
      <button className="librarian-dialog-close" type="button" onClick={onClose} aria-label="Close"><FiX /></button>
      <h2 id="librarian-dialog-title">{title}</h2>{description && <p className="librarian-dialog-description">{description}</p>}{children}
    </section>
  </div>, document.body)
}

function Toolbar({ query, onQuery, placeholder, filters, actions }) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const hasFilters = Children.count(filters) > 0
  const useDisclosure = Children.count(filters) > 1
  return <div className="librarian-toolbar"><div className="librarian-toolbar__search-row"><label className="librarian-search-field"><FiSearch aria-hidden="true" /><input type="search" value={query} onChange={event => onQuery(event.target.value)} placeholder={placeholder || 'Search records'} aria-label={placeholder || 'Search records'} /></label>{hasFilters && (useDisclosure ? <button type="button" className="librarian-filters-trigger" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(value => !value)}><FiFilter aria-hidden="true" />Filters<FiChevronDown className={filtersOpen ? 'is-open' : ''} aria-hidden="true" /></button> : <div className="librarian-toolbar__single-filter">{filters}</div>)}{actions && <div className="librarian-toolbar-actions">{actions}</div>}</div>{useDisclosure && <div className={`librarian-filters-panel${filtersOpen ? ' is-open' : ''}`} hidden={!filtersOpen}>{filters}</div>}</div>
}

function Field({ field, value, change, disabled, readOnly = false, screen }) {
  const [key, label, type, minOrLength, max] = field
  const [placeholder, help] = screen === 'authors-publishers' && key === 'name'
    ? ['e.g. Thomas H. Cormen', 'Enter the name as it appears in the publication.']
    : fieldExamples[key] || ['', '']
  if (Array.isArray(type)) return <label><span>{label}</span><select value={value ?? ''} disabled={disabled} onChange={e => change(key, e.target.value)}>
    {type.map(option => <option key={option}>{option}</option>)}
  </select>{help && <small className="librarian-field-help">{help}</small>}</label>

  const numeric = type === 'number' || type === 'decimal'
  const checkbox = type === 'checkbox'
  return <label className={checkbox ? 'librarian-record-form__checkbox' : type === 'optional' ? 'librarian-record-form__wide' : undefined}>
    {checkbox ? <><span>{label}</span><input type="checkbox" checked={isChecked(value)} disabled={disabled} onChange={e => change(key, e.target.checked)} /></> : <>
      <span>{label}</span>
      <input type={numeric ? 'number' : type === 'optional' ? 'text' : type} value={value ?? ''} required={type !== 'optional'} disabled={disabled} readOnly={readOnly}
        maxLength={numeric ? undefined : minOrLength} min={numeric ? minOrLength : undefined} max={max} placeholder={placeholder || undefined}
        step={type === 'decimal' ? '0.01' : undefined} onChange={e => change(key, e.target.value)} />
    </>}
    {help && <small className="librarian-field-help">{help}</small>}
  </label>
}

function RecordForm({ fields, initial, save, cancel, disabled, dialog = false, submitLabel = 'Save changes', readOnlyFields = [], screen }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(([key, , type]) => [
    key, type === 'checkbox' ? isChecked(initial[key]) : type === 'time' ? String(initial[key] ?? '').slice(0, 5) : initial[key],
  ])))
  const change = (key, value) => setValues(current => ({ ...current, [key]: value }))
  const submit = event => {
    event.preventDefault()
    save(Object.fromEntries(fields.map(([key, , type]) => [
      key, type === 'number' || type === 'decimal' ? Number(values[key])
        : type === 'checkbox' ? Boolean(values[key]) : values[key],
    ])))
  }

  return <form className={dialog ? 'librarian-record-form librarian-settings-form--dialog' : 'librarian-card librarian-settings-form'} onSubmit={submit}>
    <div className="librarian-settings-grid">{fields.map(field => <Field key={field[0]} field={field} value={values[field[0]]} change={change} disabled={disabled} readOnly={readOnlyFields.includes(field[0])} screen={screen} />)}</div>
    <div className={dialog ? 'librarian-modal-actions librarian-record-form__wide' : 'librarian-settings-form__actions'}>
      {cancel && <button type="button" onClick={cancel} disabled={disabled}>Cancel</button>}
      <button type="submit" className={dialog ? 'is-primary' : 'librarian-primary-button'} disabled={disabled}>{submitLabel}</button>
    </div>
  </form>
}

function InventoryForm({ initial, books, disabled, save, cancel }) {
  const [values, setValues] = useState(() => ({
    bookId: initial.bookId ?? '', accessionNo: initial.accessionNo ?? '',
    shelfLocation: initial.shelfLocation ?? '', condition: initial.condition ?? 'Available', remarks: initial.remarks ?? '',
  }))
  const change = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }))
  const submit = event => {
    event.preventDefault()
    save({ ...values, bookId: Number(values.bookId), accessionNo: values.accessionNo.trim(), shelfLocation: values.shelfLocation.trim() || null, remarks: values.remarks.trim() || null })
  }
  return <form className="librarian-record-form" onSubmit={submit}>
    <label>Catalog book<select name="bookId" value={values.bookId} onChange={change} required disabled={disabled}><option value="">Select a book</option>{books.map(book => <option key={book.bookId ?? book.id} value={book.bookId ?? book.id}>{book.title} · {book.accessionNo || book.isbn || `Book ${book.bookId ?? book.id}`}</option>)}</select><small className="librarian-field-help">Choose the title already in the catalog; one title can have many physical copies.</small></label>
    <label>Copy accession number<input name="accessionNo" value={values.accessionNo} onChange={change} required maxLength={50} disabled={disabled} placeholder="e.g. LIB-2026-001" /><small className="librarian-field-help">Enter the unique number printed on this physical copy.</small></label>
    <label>Shelf / rack location<input name="shelfLocation" value={values.shelfLocation} onChange={change} maxLength={100} disabled={disabled} placeholder="e.g. CS-A12" /><small className="librarian-field-help">Use the location label printed on your shelves.</small></label>
    <label>Condition<select name="condition" value={values.condition} onChange={change} disabled={disabled}>{conditions.map(value => <option key={value}>{value}</option>)}</select><small className="librarian-field-help">Choose Available only after confirming the copy can be borrowed.</small></label>
    <label className="librarian-record-form__wide">Notes<textarea name="remarks" value={values.remarks} onChange={change} maxLength={500} rows="3" disabled={disabled} placeholder="e.g. Cover repaired on 4 Dec 2026" /><small className="librarian-field-help">Record a short, factual note about this copy.</small></label>
    <div className="librarian-modal-actions librarian-record-form__wide"><button type="button" disabled={disabled} onClick={cancel}>Cancel</button><button type="submit" className="is-primary" disabled={disabled || !books.length}><FiCheck />Save copy</button></div>
    {!books.length && <p className="librarian-inline-error librarian-record-form__wide">Add a book to the catalog before registering individual copies.</p>}
  </form>
}

function ProfileContent({ children }) {
  return <div className="librarian-profile-workspace">{children}</div>
}

export default function LibrarianWorkspace({ screen }) {
  const { selectedCollegeId } = useAcademic()
  if (screen === 'profile') return <MyProfile layout={ProfileContent} showLogout />
  return <LibraryRecords key={selectedCollegeId} screen={screen} collegeId={selectedCollegeId} />
}

function LibraryRecords({ screen, collegeId }) {
  const navigate = useNavigate()
  const basePath = window.location.pathname.startsWith('/staff-portal') ? '/staff-portal' : '/faculty-portal'
  const { canAction } = useScreenAccess()
  const { data, state, reload, quietReload, mutate, clearSaveError } = useScopedModule(loadWorkspace, { collegeId, area: screen, enabled: Number(collegeId) > 0 }, empty)
  const refreshWorkspace = useCallback(() => reload().catch(() => {}), [reload])
  useLibrarianRefreshRegistration(['settings', 'fine-rules'].includes(screen) ? null : refreshWorkspace)
  const [editor, setEditor] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [reservationDelete, setReservationDelete] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [facultyPage, setFacultyPage] = useState(1)
  const [facultyBorrowLimit, setFacultyBorrowLimit] = useState('5')
  const [studentBorrowLimits, setStudentBorrowLimits] = useState({})
  const [memberPage, setMemberPage] = useState(1)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const permitted = action => canAction('/library', action)
  const write = async (path, method, body, message, close) => {
    setNotice('')
    if (await mutate(() => request(path, collegeId, { method, body }))) {
      close?.()
      setNotice(message)
      if (screen === 'notifications') window.dispatchEvent(new Event('librarian-notifications-updated'))
    }
  }
  const markAnnouncementRead = async row => {
    setActionError('')
    setNotice('')
    try {
      await announcementsApi.markRead(row.notificationId, { collegeId: Number(collegeId) })
      await reload()
      setNotice('Announcement marked as read.')
      window.dispatchEvent(new Event('librarian-notifications-updated'))
    } catch (error) {
      setActionError(error?.message || 'The announcement could not be marked as read.')
    }
  }
  const markAllNotificationsRead = async () => {
    setActionError('')
    setNotice('')
    const unreadAnnouncements = items.filter(row => row.notificationSource === 'announcement' && !Number(row.isRead))
    const unreadLibrary = items.filter(row => row.notificationSource === 'library' && !Number(row.isRead))
    const operations = []
    if (unreadAnnouncements.length) operations.push(announcementsApi.markAllRead({ collegeId: Number(collegeId) }))
    if (unreadLibrary.length && permitted('edit')) operations.push(request('notifications/mark-all-read', collegeId, { method: 'POST' }))
    const results = await Promise.allSettled(operations)
    const succeeded = results.some(result => result.status === 'fulfilled')
    await reload().catch(() => {})
    window.dispatchEvent(new Event('librarian-notifications-updated'))
    if (succeeded) setNotice('Unread notifications marked as read.')
    if (results.length && results.every(result => result.status === 'rejected'))
      setActionError(results[0].reason?.message || 'Notifications could not be marked as read.')
  }
  const openRecord = async (row, edit = false) => {
    clearSaveError(); setNotice(''); setActionError(''); setDetailLoading(true)
    try {
      const result = record(unwrap(await request(`${definition.path}/${row[definition.id]}`, collegeId)))
      if (edit) setEditor(result)
      else setDetail(result)
    } catch (reason) { setActionError(reason?.message || 'The selected record could not be loaded.') }
    finally { setDetailLoading(false) }
  }
  const busy = state.loading || state.saving
  useEffect(() => {
    if (screen !== 'notifications') return undefined
    const timer = window.setInterval(() => { quietReload().catch(() => {}) }, 60_000)
    return () => window.clearInterval(timer)
  }, [screen, quietReload])
  const items = data.items || []
  const definition = directory[screen]
  const config = configuration[screen]
  const title = definition?.title || config?.title || inventoryScreens[screen] || {
    reservations: 'Reservation Requests', notifications: 'Notifications', 'stock-verification': 'Stock Verification',
    'student-accounts': 'Student Library Accounts', 'faculty-accounts': 'Faculty Library Membership',
  }[screen]
  let content
  let headingSummary = null

  if (screen === 'student-accounts') {
    const filtered = items.filter(row => [row.name, row.studentCode, row.department, row.campusStatus].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase())) && (!filter || (filter === 'Active loans' ? row.activeLoans > 0 : row.campusStatus === filter)))
    const pageSize = 10
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
    const pageRows = filtered.slice((Math.min(memberPage, pageCount) - 1) * pageSize, Math.min(memberPage, pageCount) * pageSize)
    headingSummary = <MetricCards items={[["College student profiles", items.length], ['Library memberships', items.filter(row => row.membership).length, FiUsers], ['Active memberships', items.filter(row => row.membership?.membershipStatus === 'Active').length, FiCheckCircle], ['Active loans', items.reduce((sum, row) => sum + row.activeLoans, 0), FiBookOpen]]} />
    content = <>
      <Toolbar query={search} onQuery={value => { setSearch(value); setMemberPage(1) }} placeholder="Search student name, ID, or department" filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter student directory" value={filter} onChange={event => { setFilter(event.target.value); setMemberPage(1) }}><option value="">All students</option><option>Active</option><option>Inactive</option><option>Active loans</option></select></label>} />
      {filtered.length ? <><div className="librarian-local-table librarian-student-directory-table"><table><thead><tr><th>Student</th><th className="is-centered">Student ID</th><th>Department / branch</th><th className="is-centered">Active loans</th><th className="is-centered">Campus profile</th><th className="is-centered">Library membership</th><th className="is-centered">Borrow limit</th><th className="is-centered">Action</th></tr></thead><tbody>{pageRows.map(row => <tr key={row.studentId}><td>{row.name}</td><td className="is-centered">{row.studentCode}</td><td>{display(row.department)}</td><td className="is-centered">{row.activeLoans}</td><td className="is-centered"><span className={statusClass(row.campusStatus)}>{row.campusStatus}</span></td><td className="is-centered"><span className={statusClass(row.membership?.membershipStatus || 'Not enrolled')}>{row.membership?.membershipStatus || 'Not enrolled'}</span></td><td className="is-centered">{row.membership ? <input className="librarian-borrow-limit-input" aria-label={`${row.name} borrow limit`} type="number" min="1" max="50" value={studentBorrowLimits[row.studentId] ?? row.membership.borrowLimit} disabled={busy || !permitted('edit')} onChange={event => setStudentBorrowLimits(current => ({ ...current, [row.studentId]: event.target.value }))} onBlur={event => { const value = Number(event.target.value); if (value >= 1 && value <= 50 && value !== Number(row.membership.borrowLimit)) write(`memberships/${row.membership.membershipId}/status`, 'PATCH', { membershipStatus: row.membership.membershipStatus, borrowLimit: value }, 'Borrow limit updated.') }} /> : '—'}</td><td className="is-centered">{row.membership ? <select aria-label={`${row.name} library membership status`} value={row.membership.membershipStatus} disabled={busy || !permitted('edit')} onChange={event => write(`memberships/${row.membership.membershipId}/status`, 'PATCH', { membershipStatus: event.target.value }, 'Library membership updated.')}><option>Active</option><option>Suspended</option><option>Inactive</option></select> : <button type="button" className="librarian-primary-button" disabled={busy || !permitted('create') || row.campusStatus !== 'Active'} onClick={() => write('memberships', 'POST', { collegeId: Number(collegeId), memberType: 'Student', profileId: Number(row.studentId), membershipStatus: 'Active' }, 'Student enrolled for library membership.') }><FiPlus />Enroll</button>}<button type="button" className="librarian-icon-button" aria-label="View student details" title="View details" onClick={() => setDetail({ studentMember: row })}><FiEye /></button></td></tr>)}</tbody></table></div><TablePagination page={Math.min(memberPage, pageCount)} totalPages={pageCount} onPageChange={setMemberPage} /></> : <div className="librarian-empty"><FiBookOpen aria-hidden="true" /><strong>{search || filter ? 'No matching students' : 'No student profiles found'}</strong><span>{search || filter ? 'Clear the search or filter to see more profiles.' : 'The selected college directory returned no student profiles.'}</span></div>}
      {detail?.studentMember && <Dialog title={detail.studentMember.name} description="Student profile and library membership details." onClose={() => setDetail(null)}><dl className="librarian-detail-list">{[['Student ID', detail.studentMember.studentCode], ['Department / branch', detail.studentMember.department], ['Campus profile', detail.studentMember.campusStatus], ['Library membership', detail.studentMember.membership?.membershipStatus || 'Not enrolled'], ['Active loans', detail.studentMember.activeLoans], ['Borrow limit', detail.studentMember.membership?.borrowLimit ?? '—']].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{display(value)}</dd></div>)}</dl></Dialog>}
    </>  } else if (screen === 'faculty-accounts') {
    const filtered = items.filter(row => [row.name, row.employeeId, row.department, row.membershipStatus].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase())) && (!filter || row.membershipStatus === filter))
    const enrolled = items.filter(row => Number(row.accountId) > 0)
    const pageSize = 10
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
    const currentPage = Math.min(totalPages, facultyPage)
    const visibleFaculty = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
    const enroll = row => { setFacultyBorrowLimit('5'); setEditor(row) }
    const saveMembership = (row, patch) => write(`memberships/${row.membershipId}/status`, 'PATCH', { membershipStatus: patch.membershipStatus ?? row.membershipStatus, borrowLimit: Number(patch.borrowLimit ?? row.borrowLimit) }, 'Faculty membership updated.')
    headingSummary = <div className="librarian-faculty-summary" role="region" aria-label="Faculty membership summary">
        {[['Total Faculty', items.filter(row => row.directoryLinked).length, FiLayers],
          ['Enrolled Members', enrolled.length, FiUsers],
          ['Active Members', enrolled.filter(row => row.membershipStatus === 'Active').length, FiCheckCircle]].map(([name, value, Icon]) => (
          <article key={name} className="librarian-faculty-stat">
            <span className="librarian-faculty-stat__icon"><Icon aria-hidden="true" /></span>
            <div className="librarian-faculty-stat__copy">
              <span className="librarian-faculty-stat__label">{name}</span>
              <strong className="librarian-faculty-stat__value">{value ?? '—'}</strong>
            </div>
          </article>
        ))}
      </div>
    content = <div className="librarian-faculty-membership">
      <Toolbar query={search} onQuery={val => { setSearch(val); setFacultyPage(1) }} placeholder="Search faculty name, employee ID, or department" filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter faculty membership" value={filter} onChange={event => { setFilter(event.target.value); setFacultyPage(1) }}><option value="">All faculty</option><option>Not enrolled</option><option>Active</option><option>Suspended</option><option>Inactive</option></select></label>} />
      {visibleFaculty.length ? <>
        <div className="librarian-local-table librarian-faculty-directory-table"><table><thead><tr><th>Faculty Name / Employee ID</th><th>Department</th><th className="is-centered">Active Loans</th><th className="is-centered">Library Membership</th><th className="is-centered">Borrow Limit</th><th className="is-centered">Actions</th></tr></thead><tbody>{visibleFaculty.map(row => <tr key={row.id}>
          <td><div className="librarian-faculty-identity"><strong title={row.name}>{row.name}</strong><div className="librarian-faculty-id-row"><span className="librarian-faculty-id" title={row.employeeId}>{row.employeeId}</span>{!row.directoryLinked && <em className="librarian-faculty-unlinked">Unlinked</em>}</div></div></td>
          <td className="librarian-faculty-dept">{display(row.department)}</td>
          <td className="is-centered">{row.activeLoans}</td>
          <td className="is-centered"><span className={statusClass(row.membershipStatus)}>{row.membershipStatus}</span></td>
          <td className="is-centered">{Number(row.accountId) ? <input className="librarian-borrow-limit-input" aria-label={`${row.name} borrow limit`} type="number" min="1" max="20" defaultValue={row.borrowLimit} disabled={busy || !permitted('edit') || !row.directoryLinked}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
            onBlur={event => { const value = Number(event.target.value); if (value !== Number(row.borrowLimit) && value >= 1 && value <= 20) saveMembership(row, { borrowLimit: value }); else if (value < 1 || value > 20) event.target.value = row.borrowLimit }} /> : '—'}</td>
          <td className="is-centered"><div className="librarian-faculty-actions">
            {Number(row.accountId) && row.directoryLinked ? <select className="librarian-membership-select" aria-label={`${row.name} membership status`} value={row.membershipStatus} disabled={busy || !permitted('edit')} onChange={event => saveMembership(row, { membershipStatus: event.target.value })}><option>Active</option><option>Suspended</option><option>Inactive</option></select>
              : Number(row.accountId) ? <button type="button" className="librarian-secondary-button" disabled={busy || !permitted('edit') || row.membershipStatus === 'Inactive'} onClick={() => saveMembership(row, { membershipStatus: 'Inactive' })}>Deactivate</button>
              : <button type="button" className="librarian-primary-button" disabled={busy || !permitted('create') || !row.employmentActive} onClick={() => enroll(row)}><FiPlus />Enroll</button>}
            <button type="button" className="librarian-icon-button" aria-label={`View ${row.name} details`} title="View Details" onClick={() => setDetail({ facultyMember: row })}><FiEye /></button>
          </div></td>
        </tr>)}</tbody></table></div>
        <div className="librarian-faculty-pagination">
          <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} faculty</span>
          {totalPages > 1 && <div className="librarian-faculty-pagination__controls">
            <button type="button" className="librarian-secondary-button" disabled={currentPage <= 1} onClick={() => setFacultyPage(p => Math.max(1, p - 1))}>Previous</button>
            <span>Page {currentPage} of {totalPages}</span>
            <button type="button" className="librarian-secondary-button" disabled={currentPage >= totalPages} onClick={() => setFacultyPage(p => Math.min(totalPages, p + 1))}>Next</button>
          </div>}
        </div>
      </> : <div className="librarian-empty"><FiBookOpen aria-hidden="true" /><strong>{search || filter ? 'No matching faculty' : 'No faculty profiles found'}</strong><span>{search || filter ? 'Clear the search or filter to see more profiles.' : 'The selected college directory returned no faculty profiles.'}</span></div>}
      {detail?.facultyMember && <Dialog title={detail.facultyMember.name} description="Faculty library membership and directory link details." onClose={() => setDetail(null)}>
        <dl className="librarian-detail-list">
          <div><dt>Employee ID</dt><dd>{detail.facultyMember.employeeId}</dd></div>
          <div><dt>Department</dt><dd>{display(detail.facultyMember.department)}</dd></div>
          <div><dt>Profile Link</dt><dd><span className={statusClass(detail.facultyMember.directoryLinked ? 'Linked' : 'Unlinked')}>{detail.facultyMember.directoryLinked ? 'Linked to Directory' : 'Unlinked'}</span></dd></div>
          <div><dt>Membership Status</dt><dd><span className={statusClass(detail.facultyMember.membershipStatus)}>{detail.facultyMember.membershipStatus}</span></dd></div>
          <div><dt>Active Loans</dt><dd>{detail.facultyMember.activeLoans}</dd></div>
          <div><dt>Borrow Limit</dt><dd>{Number(detail.facultyMember.accountId) ? `${detail.facultyMember.borrowLimit} books` : 'Default (5 upon enrollment)'}</dd></div>
          <div><dt>Directory Status</dt><dd>{detail.facultyMember.employmentActive ? 'Active' : 'Inactive'}</dd></div>
        </dl>
        <div className="librarian-modal-actions"><button type="button" onClick={() => setDetail(null)}>Close</button></div>
      </Dialog>}
      {editor && <Dialog title={`Enroll ${editor.name}`} description="Confirm this college faculty profile and set the approved library borrowing limit." onClose={() => setEditor(null)}><dl className="librarian-detail-list"><div><dt>Employee ID</dt><dd>{editor.employeeId}</dd></div><div><dt>Department</dt><dd>{display(editor.department)}</dd></div></dl><label className="librarian-record-form__wide"><span>Borrow limit</span><input type="number" min="1" max="20" value={facultyBorrowLimit} onChange={event => setFacultyBorrowLimit(event.target.value)} placeholder="e.g. 5" /><small className="librarian-field-help">Set the approved number of books this member may borrow at one time.</small></label>{actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}<div className="librarian-modal-actions"><button type="button" disabled={busy} onClick={() => setEditor(null)}>Cancel</button><button type="button" className="is-primary" disabled={busy || !permitted('create') || Number(facultyBorrowLimit) < 1 || Number(facultyBorrowLimit) > 20} onClick={() => write('memberships', 'POST', { collegeId: Number(collegeId), memberType: 'Faculty', profileId: Number(editor.profileId), membershipStatus: 'Active', borrowLimit: Number(facultyBorrowLimit) }, `${editor.name} enrolled for library membership.`, () => setEditor(null))}><FiPlus />Confirm enrollment</button></div></Dialog>}
    </div>
  } else if (definition) {
    const { id, path, fields, defaults } = definition
    const columns = fields.map(([key, label, type]) => [key, label, type === 'checkbox' ? value => Number(value) ? 'Active' : 'Inactive' : undefined])
    const filtered = items.filter(row => fields.some(([key]) => String(row[key] ?? '').toLowerCase().includes(search.trim().toLowerCase())) && (!filter || (screen === 'book-categories' ? String(Boolean(Number(row.status))) === filter : screen === 'authors-publishers' ? row.type === filter : row.membershipStatus === filter)))
    const options = screen === 'book-categories' ? [['true', 'Active'], ['false', 'Inactive']] : screen === 'authors-publishers' ? [['Author', 'Authors'], ['Publisher', 'Publishers']] : [['Active', 'Active'], ['Suspended', 'Suspended'], ['Inactive', 'Inactive']]
    const closeEditor = () => { setEditor(null); setActionError('') }
    const beginCreate = () => { clearSaveError(); setActionError(''); setEditor(defaults || {}) }
    const saveEditor = values => {
      const idValue = editor[id]
      write(idValue ? path + '/' + idValue : path, idValue ? 'PUT' : 'POST', { ...values, collegeId: Number(collegeId) }, idValue ? 'Record updated successfully.' : 'Record created successfully.', closeEditor)
    }
    headingSummary = <MetricCards items={screen === 'book-categories' ? [['Total categories', items.length], ['Active categories', items.filter(row => Number(row.status)).length, FiCheckCircle], ['Inactive categories', items.filter(row => !Number(row.status)).length, FiX]] : screen === 'authors-publishers' ? [['Total records', items.length], ['Authors', items.filter(row => row.type === 'Author').length, FiBookOpen], ['Publishers', items.filter(row => row.type === 'Publisher').length, FiLayers]] : [['Faculty memberships', items.length], ['Active', items.filter(row => row.membershipStatus === 'Active').length, FiCheckCircle], ['Suspended / inactive', items.filter(row => row.membershipStatus !== 'Active').length, FiAlertCircle]]} />
    content = <>
      <Toolbar query={search} onQuery={setSearch} placeholder={screen === 'authors-publishers' ? 'Search names or associated books' : screen === 'faculty-accounts' ? 'Search name, employee ID, or department' : 'Search category name or code'} filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter records" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All records</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>} actions={permitted('create') && <button type="button" className="librarian-primary-button" disabled={busy} onClick={beginCreate}><FiPlus />{screen === 'faculty-accounts' ? 'Enroll Faculty' : `Add ${screen === 'book-categories' ? 'category' : 'record'}`}</button>} />
      <Table items={filtered.map(row => ({ ...row, id: row[id] || row.employeeId }))} columns={columns}
        emptyTitle={search || filter ? 'No matching records' : `No ${title.toLowerCase()} yet`}
        emptyDescription={search || filter ? 'Clear or adjust the search and filters.' : screen === 'faculty-accounts' ? 'No faculty memberships yet. Select Enroll Faculty and copy the employee ID, official name, and department from your college Faculty Directory.' : 'Add your first record to get started.'}
        actions={row => <div className="librarian-row-actions">
          <button type="button" aria-label={`View ${row.name || row.categoryName || title}`} title="View details" disabled={busy || detailLoading} onClick={() => openRecord(row)}><FiEye /></button>
          {permitted('edit') && (screen !== 'faculty-accounts' || row.accountId) && <button type="button" aria-label={`Edit ${row.name || row.categoryName || title}`} title={screen === 'faculty-accounts' ? 'Edit membership' : 'Edit record'} disabled={busy} onClick={() => openRecord(row, true)}><FiEdit2 /></button>}
          {permitted('delete') && (screen !== 'faculty-accounts' || row.accountId) && <button type="button" className="is-danger" aria-label={`Delete ${row.name || row.categoryName || title}`} title={screen === 'faculty-accounts' ? 'Delete membership' : 'Delete record'} disabled={busy} onClick={() => setDeleteTarget(row)}><FiTrash2 /></button>}
        </div>} />
      {editor && <Dialog title={screen === 'faculty-accounts' ? (editor[id] ? 'Edit faculty membership' : 'Enroll faculty for library membership') : `${editor[id] ? 'Edit' : 'Add'} ${screen === 'book-categories' ? 'category' : 'author or publisher'}`} description={screen === 'book-categories' ? 'Use a short code and clear name so books can be organized consistently.' : screen === 'authors-publishers' ? 'Maintain the contributor details shown in your library catalog.' : 'Copy the employee ID, official name, and department from the college Faculty Directory. Choose a membership status and approved library borrowing limit.'} onClose={closeEditor}>
        {actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}{state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}
        <RecordForm key={editor[id] ?? 'new'} fields={fields} initial={editor} disabled={busy} cancel={closeEditor} save={saveEditor} dialog screen={screen} submitLabel={screen === 'faculty-accounts' ? (editor[id] ? 'Save membership' : 'Enroll faculty') : editor[id] ? 'Save changes' : 'Add record'} readOnlyFields={screen === 'faculty-accounts' && editor[id] ? ['employeeId', 'name', 'department'] : []} />
      </Dialog>}
      {deleteTarget && <Dialog danger title="Delete this record?" description={`${deleteTarget.categoryName || deleteTarget.name || deleteTarget.employeeId} will be permanently removed from this college’s library directory.`} onClose={() => setDeleteTarget(null)}>
        {state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}
        <div className="librarian-modal-actions"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button><button type="button" className="is-danger" disabled={busy} onClick={() => write(path + '/' + deleteTarget[id], 'DELETE', undefined, 'Record deleted successfully.', () => setDeleteTarget(null))}><FiTrash2 />{busy ? 'Deleting…' : 'Delete record'}</button></div>
      </Dialog>}
      {detail && <Dialog title={detail.categoryName || detail.name || detail.employeeId || title} description="Record details from the library service." onClose={() => setDetail(null)}>
        <dl className="librarian-detail-list">{fields.map(([key, caption]) => <div key={key}><dt>{caption}</dt><dd>{key === 'status' ? Number(detail[key]) ? 'Active' : 'Inactive' : display(detail[key])}</dd></div>)}<div><dt>Record ID</dt><dd>{display(detail[id])}</dd></div></dl>
      </Dialog>}
    </>
  } else if (config && data.details) {
    const fieldsForCards = config.fields
    headingSummary = <MetricCards items={screen === 'fine-rules' ? [['Fine per day', `INR ${Number(data.details.finePerDay).toFixed(2)}`, FiAlertCircle], ['Grace period', `${data.details.gracePeriodDays} days`, FiClock], ['Maximum fine', `INR ${Number(data.details.maximumFine).toFixed(2)}`, FiLayers]] : [['Library', data.details.libraryName, FiBookOpen], ['Open', data.details.openingTime, FiClock], ['Close', data.details.closingTime, FiClock]]} />
    content = <>
      <section className="librarian-settings-panel"><div className="librarian-settings-panel__heading"><h2>{screen === 'fine-rules' ? 'Fine schedule' : 'Library preferences'}</h2></div>
        <RecordForm fields={fieldsForCards} initial={data.details} disabled={busy || !permitted('edit')}
          save={values => write(screen, 'PUT', { ...values, collegeId: Number(collegeId) }, screen === 'fine-rules' ? 'Fine rules saved.' : 'Library settings saved.')} />
      </section>
    </>
  } else if (inventoryScreens[screen]) {
    const conditionFilter = filter
    const visibleCopies = items.filter(row => (!conditionFilter || row.condition === conditionFilter) && (!search.trim() || [row.accessionNo, row.bookTitle, row.author, row.shelfLocation, row.condition].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))))
    const loadCopy = async (row, edit = false) => {
      setActionError(''); setDetailLoading(true)
      try {
        const result = record(unwrap(await request(`inventory/${row.inventoryId}`, collegeId)))
        if (edit) setEditor(result); else setDetail(result)
      } catch (reason) { setActionError(reason?.message || 'The copy details could not be loaded.') }
      finally { setDetailLoading(false) }
    }
    const closeCopyEditor = () => { setEditor(null); setActionError('') }
    const counts = conditions.map(condition => [condition, items.filter(row => row.condition === condition).length, condition === 'Available' ? FiCheckCircle : condition === 'Damaged' || condition === 'Lost' ? FiAlertCircle : FiLayers])
    headingSummary = <MetricCards items={counts} />
    content = <>
      <Toolbar query={search} onQuery={setSearch} placeholder="Search accession, title, author, or shelf" filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter by copy condition" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All conditions</option>{conditions.map(value => <option key={value}>{value}</option>)}</select></label>} actions={permitted('create') && <button type="button" className="librarian-primary-button" disabled={busy || !(data.books || []).length} onClick={() => { setActionError(''); setEditor({ condition: 'Available' }) }}><FiPlus />Add copy</button>} />
      {screen === 'inventory' && <section className="librarian-inventory-catalog"><div className="librarian-settings-panel__heading"><h2>Catalog stock</h2></div>
        <Table items={(data.books || []).filter(book => !search.trim() || [book.title, book.author, book.categoryName, book.isbn].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(book => ({ ...book, id: book.bookId }))}
          columns={ [['title', 'Book title'], ['author', 'Author'], ['categoryName', 'Category'], ['totalCopies', 'Catalog copies'], ['availableCopies', 'Available']] }
          emptyTitle="No catalog titles found" emptyDescription="Active titles will appear here when they are available in the library catalog."
          actions={permitted('create') && (book => <button type="button" className="librarian-secondary-button" disabled={busy} onClick={() => { clearSaveError(); setActionError(''); setEditor({ bookId: book.bookId, condition: 'Available' }) }}><FiPlus />Register copy</button>)} />
      </section>}
      <Table items={visibleCopies.map(row => ({ ...row, id: row.inventoryId }))} columns={ [['accessionNo', 'Accession'], ['bookTitle', 'Book title'], ['author', 'Author'], ['shelfLocation', 'Shelf / rack'], ['condition', 'Condition']] }
        emptyTitle={search || filter ? 'No matching copies' : 'No registered copies'} emptyDescription={search || filter ? 'Clear or adjust your search and condition filter.' : 'Register individual copies to track condition and location.'}
        actions={row => <div className="librarian-row-actions"><button type="button" title="View copy" aria-label={`View ${row.accessionNo}`} disabled={busy || detailLoading} onClick={() => loadCopy(row)}><FiEye /></button>
          {permitted('edit') && <button type="button" title="Edit copy" aria-label={`Edit ${row.accessionNo}`} disabled={busy} onClick={() => loadCopy(row, true)}><FiEdit2 /></button>}
          {permitted('delete') && <button type="button" className="is-danger" title="Delete copy" aria-label={`Delete ${row.accessionNo}`} disabled={busy} onClick={() => setDeleteTarget(row)}><FiTrash2 /></button>}
        </div>} />
      {editor && <Dialog title={`${editor.inventoryId ? 'Edit' : 'Register'} copy`} description="Each copy has its own accession number, condition, and shelf location." onClose={closeCopyEditor}>
        {actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}{state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}
        <InventoryForm key={editor.inventoryId ?? 'new-copy'} initial={editor} books={data.books || []} disabled={busy} cancel={closeCopyEditor}
          save={values => write(editor.inventoryId ? `inventory/${editor.inventoryId}` : 'inventory', editor.inventoryId ? 'PUT' : 'POST', { ...values, collegeId: Number(collegeId) }, editor.inventoryId ? 'Copy updated.' : 'Copy registered.', closeCopyEditor)} />
      </Dialog>}
      {deleteTarget && <Dialog danger title="Remove this copy?" description={`${deleteTarget.accessionNo} · ${deleteTarget.bookTitle || 'Library copy'}`} onClose={() => setDeleteTarget(null)}>
        {state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}<p>This removes the individual inventory record. The catalog title remains.</p>
        <div className="librarian-modal-actions"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button><button type="button" className="is-danger" disabled={busy} onClick={() => write(`inventory/${deleteTarget.inventoryId}`, 'DELETE', undefined, 'Copy removed.', () => setDeleteTarget(null))}><FiTrash2 />{busy ? 'Removing…' : 'Remove copy'}</button></div>
      </Dialog>}
      {detail && <Dialog title={detail.accessionNo || 'Copy details'} description={detail.bookTitle || 'Inventory record'} onClose={() => setDetail(null)}><dl className="librarian-detail-list">{[['Book ID', detail.bookId], ['Condition', detail.condition], ['Shelf / rack', detail.shelfLocation], ['Notes', detail.remarks], ['Registered', detail.createdAt]].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{display(value)}</dd></div>)}</dl></Dialog>}
    </>
  } else if (screen === 'reservations') {
    const filtered = items.filter(row => (!filter || row.status === filter) && (!search.trim() || [row.bookTitle, row.memberName, row.memberType, row.accessionNo].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))))
    headingSummary = <MetricCards items={['Pending', 'Approved', 'Rejected'].map(status => [status, items.filter(row => row.status === status).length, status === 'Pending' ? FiClock : status === 'Approved' ? FiCheckCircle : FiX])} />
    content = <>
      <Toolbar query={search} onQuery={setSearch} placeholder="Search book, accession, or member" filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter reservation status" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All statuses</option>{['Pending', 'Approved', 'Rejected', 'Cancelled', 'Fulfilled'].map(value => <option key={value}>{value}</option>)}</select></label>} />
      <Table items={filtered.map(row => ({ ...row, id: row.reservationId }))}
      columns={ [['id', 'Reservation ID'], ['bookTitle', 'Book'], ['memberName', 'Member'], ['requestDate', 'Requested', dateOnly], ['status', 'Status']] }
      emptyTitle={search || filter ? 'No matching requests' : 'No reservation requests'} emptyDescription={search || filter ? 'Clear or adjust your search and status filter.' : 'New requests will appear here when a member reserves a book.'}
      actions={(permitted('edit') || permitted('delete')) && (row => <div className="librarian-row-actions librarian-decision-actions">
        {permitted('edit') && row.status === 'Pending' && ['Approved', 'Rejected'].map(status =>
          <button key={status} type="button" className={status === 'Approved' ? 'is-approve' : 'is-danger'} disabled={busy} onClick={() => write('reservations/' + row.id + '/status', 'PATCH', { status, remarks: row.remarks }, 'Reservation updated.')}>
            {status === 'Approved' ? <><FiCheck />Approve</> : <><FiX />Decline</>}
          </button>)}
        {permitted('delete') && <button type="button" className="is-danger" title="Delete reservation" aria-label={`Delete reservation ${row.id}`} disabled={busy} onClick={() => setReservationDelete(row)}><FiTrash2 /></button>}
      </div>)} />
      {reservationDelete && <Dialog danger title="Delete reservation request?" description={`${reservationDelete.bookTitle || 'This book'} · ${reservationDelete.memberName || 'Library member'}`} onClose={() => setReservationDelete(null)}>
        {state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}
        <p>This removes the reservation request from the library queue. It does not change the book catalog or the member account.</p>
        <div className="librarian-modal-actions"><button type="button" disabled={busy} onClick={() => setReservationDelete(null)}>Keep request</button><button type="button" className="is-danger" disabled={busy} onClick={() => write('reservations/' + reservationDelete.reservationId, 'DELETE', undefined, 'Reservation deleted.', () => setReservationDelete(null))}><FiTrash2 />{busy ? 'Deleting…' : 'Delete request'}</button></div>
      </Dialog>}
    </>
  } else if (screen === 'notifications') {
    const unread = items.filter(row => !Number(row.isRead))
    const unreadAnnouncements = unread.filter(row => row.notificationSource === 'announcement')
    const unreadLibrary = unread.filter(row => row.notificationSource === 'library')
    const filtered = items.filter(row => (!filter || (filter === 'Unread' ? !Number(row.isRead) : Boolean(Number(row.isRead)))) && (!search.trim() || [row.title, row.detail, row.notificationType].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))))
    headingSummary = <MetricCards items={ [['All notifications', items.length, FiLayers], ['Unread', unread.length, FiAlertCircle], ['Read', items.length - unread.length, FiCheckCircle]] } />
    content = <>
      {data.feedWarning && <p className="librarian-local-note" role="status"><FiAlertCircle aria-hidden="true" />{data.feedWarning}</p>}
      <Toolbar query={search} onQuery={setSearch} placeholder="Search announcements and library activity" filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter notifications" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All notifications</option><option>Unread</option><option>Read</option></select></label>} actions={(unreadAnnouncements.length > 0 || (unreadLibrary.length > 0 && permitted('edit'))) && <button type="button" className="librarian-secondary-button" disabled={busy} onClick={markAllNotificationsRead}><FiCheck />Mark all read</button>} />
      <Table items={filtered}
        columns={ [['notificationChannel', 'Source'], ['title', 'Title'], ['detail', 'Details'], ['createdAt', 'Date', dateOnly], ['isRead', 'Status', value => <span className={statusClass(Number(value) ? 'Read' : 'Unread')}>{Number(value) ? 'Read' : 'Unread'}</span>]] }
        emptyTitle={search || filter ? 'No matching notifications' : 'No notifications'} emptyDescription={search || filter ? 'Clear or adjust your search and status filter.' : 'New library notifications will appear here.'}
        actions={row => !Number(row.isRead) && (row.notificationSource === 'announcement' || permitted('edit')) && <button type="button" className="librarian-icon-button" aria-label={`Mark ${row.title} as read`} title="Mark read" disabled={busy} onClick={() => row.notificationSource === 'announcement' ? markAnnouncementRead(row) : write('notifications/' + row.notificationId + '/read', 'PATCH', undefined, 'Notification marked as read.')}><FiCheck /></button>} />
    </>
  } else if (screen === 'stock-verification' && data.details) {
    const metrics = [['totalTitles', 'Catalog titles'], ['catalogTotalCopies', 'Catalog copies'], ['catalogAvailableCopies', 'Catalog available'], ['totalRegisteredCopies', 'Registered copies'], ['availableCopies', 'Tracked available'], ['damagedCopies', 'Damaged'], ['lostCopies', 'Lost'], ['missingCopies', 'Missing'], ['withdrawnCopies', 'Withdrawn']]
    const mismatches = (data.stockRows || []).filter(row => row.status === 'Review')
    const metricItems = metrics.map(([key, caption], index) => [caption, data.details[key], [FiBookOpen, FiLayers, FiCheckCircle, FiCheckCircle, FiCheckCircle, FiAlertCircle, FiAlertCircle, FiAlertCircle, FiX][index]])
    headingSummary = null
    const filteredStockRows = (data.stockRows || []).filter(row =>
      (!search.trim() || [row.title, row.author, row.category, row.status].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))) &&
      (!filter || row.status === filter)
    )
    content = <><div className="librarian-stock-overview"><div><span>Stock check</span><strong>{mismatches.length ? `${mismatches.length} to review` : 'In balance'}</strong></div><button type="button" className="librarian-primary-button" onClick={() => navigate(`${basePath}/add-book`)}><FiPlus />Add catalog book</button></div><MetricCards className="librarian-stock-metrics" items={metricItems} /><section className="librarian-inventory-catalog"><h2>Title-by-title reconciliation</h2>{(data.stockRows || []).length ? <><Toolbar query={search} onQuery={value => { setSearch(value); setFilter('') }} placeholder="Search title, author, category, or check" filters={<label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter stock check" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All checks</option><option value="Review">To review</option><option value="Matched">Matched</option></select></label>} /><div className="librarian-stock-desktop-table"><Table items={filteredStockRows} columns={ [['title', 'Book title'], ['author', 'Author'], ['category', 'Category'], ['catalogTotal', 'Catalog copies'], ['catalogAvailable', 'Catalog available'], ['trackedTotal', 'Registered copies'], ['trackedAvailable', 'Tracked available'], ['status', 'Check']] } emptyTitle="No matching books" emptyDescription="Clear or adjust your search and check filter." actions={row => <button type="button" className="librarian-secondary-button" onClick={() => setDetail({ stockReview: row })}>Review</button>} /></div><div className="librarian-stock-mobile-list">{filteredStockRows.map(row => <article key={row.id}><div className="librarian-stock-mobile-list__heading"><div><strong>{row.title}</strong><span>{row.author} · {row.category}</span></div><span className={statusClass(row.status)}>{row.status}</span></div><div className="librarian-stock-mobile-list__counts"><span>Catalog<strong>{row.catalogTotal}</strong></span><span>Available<strong>{row.catalogAvailable}</strong></span><span>Registered<strong>{row.trackedTotal}</strong></span><span>Tracked available<strong>{row.trackedAvailable}</strong></span></div><button type="button" className="librarian-secondary-button" onClick={() => setDetail({ stockReview: row })}>Review copy records</button></article>)}</div></> : <div className="librarian-stock-empty"><FiBookOpen /><h3>No catalog books to review</h3><p>Add a book with its total physical copy count. Then return here to register and review each copy.</p><button type="button" className="librarian-primary-button" onClick={() => navigate(`${basePath}/add-book`)}><FiPlus />Add first book</button></div>}</section>{detail?.stockReview && <Dialog title={`Review ${detail.stockReview.title}`} description="Compare the catalog quantity with registered copy records, then update the actual copies in Inventory." onClose={() => setDetail(null)}><MetricCards items={[["Catalog copies", detail.stockReview.catalogTotal], ["Catalog available", detail.stockReview.catalogAvailable], ["Registered copies", detail.stockReview.trackedTotal], ["Tracked available", detail.stockReview.trackedAvailable]]} /><Table items={detail.stockReview.copies || []} columns={ [['accessionNo', 'Accession'], ['shelfLocation', 'Shelf / rack'], ['condition', 'Condition'], ['remarks', 'Notes']] } emptyTitle="No individual copies registered" emptyDescription="Register each physical copy here, using its accession number and shelf location." actions={permitted('edit') && (copy => <button type="button" className="librarian-icon-button" aria-label={`Edit ${copy.accessionNo}`} title="Edit copy" onClick={async () => { try { const result = record(unwrap(await request(`inventory/${copy.inventoryId}`, collegeId))); setDetail(null); setEditor(result); setActionError('') } catch (reason) { setActionError(reason?.message || 'The copy details could not be loaded.') } }}><FiEdit2 /></button>)} />{actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}<div className="librarian-modal-actions"><button type="button" onClick={() => setDetail(null)}>Close</button>{permitted('create') && <button type="button" className="is-primary" onClick={() => { setEditor({ bookId: detail.stockReview.id, condition: 'Available' }); setDetail(null); setActionError('') }}><FiPlus />Register physical copy</button>}</div></Dialog>}{editor && <Dialog title={`${editor.inventoryId ? 'Edit' : 'Register'} physical copy`} description="Save the real accession number and shelf details so this copy appears in Inventory and reconciliation." onClose={() => setEditor(null)}>{actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}{state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}<InventoryForm key={editor.inventoryId ?? 'verification-copy'} initial={editor} books={data.books || []} disabled={busy} cancel={() => setEditor(null)} save={values => write(editor.inventoryId ? `inventory/${editor.inventoryId}` : 'inventory', editor.inventoryId ? 'PUT' : 'POST', { ...values, collegeId: Number(collegeId) }, editor.inventoryId ? 'Copy updated.' : 'Physical copy registered.', () => setEditor(null))} /></Dialog>}</>
  }

  return <main className="librarian-records-page">
    <div className={`librarian-page-intro${headingSummary ? ' librarian-page-intro--with-summary' : ''}`}>
      <PageHeading title={title} />
      {headingSummary}
    </div>
    {state.waitingForContext ? <div className="librarian-state-card"><FiAlertCircle /><strong>Select a college</strong><p>Choose an authorized college to load its library records.</p></div> : <>
      {state.loading && <div className="librarian-state-card" role="status"><span className="librarian-loader" /><strong>Loading {title.toLowerCase()}…</strong><p>Fetching the latest records from the library service.</p></div>}
      {state.error && <div className="librarian-state-card is-error" role="alert"><FiAlertCircle /><strong>Couldn’t load {title.toLowerCase()}</strong><p>{state.error}</p><button type="button" className="librarian-primary-button" onClick={() => reload().catch(() => {})}><FiRefreshCw />Try again</button></div>}
      {state.saveError && !editor && !deleteTarget && <p className="librarian-inline-error" role="alert"><FiAlertCircle />{state.saveError}</p>}
      {actionError && !editor && !deleteTarget && !detail && <p className="librarian-inline-error" role="alert"><FiAlertCircle />{actionError}</p>}
      {notice && <p className="librarian-inline-success" role="status"><FiCheckCircle />{notice}</p>}
      {!state.error && !state.loading && <section className="librarian-card">{content}</section>}
    </>}
  </main>
}
