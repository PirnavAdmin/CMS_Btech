import { useState } from 'react'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useEffect } from 'react'
import { FiAlertCircle, FiBookOpen, FiCheck, FiCheckCircle, FiClock, FiEdit2, FiEye, FiFilter, FiLayers, FiPlus, FiRefreshCw, FiSearch, FiTrash2, FiX } from 'react-icons/fi'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { MyProfile } from '../profile/MyProfile.jsx'
import { facultyApi } from '../../api/apiEndpoints.js'
import { call, dateOnly, list, record, unwrap } from '../../services/scopedModulesService.js'
import useScopedModule from '../../services/useScopedModule.js'
import './LibrarianPortal.css'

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
    path: 'faculty-accounts', id: 'accountId', title: 'Faculty Library Accounts',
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
  if (area === 'faculty-accounts') {
    const faculty = await facultyApi.getAll({ collegeId })
    const belongs = row => Number(row.collegeId ?? row.college_id ?? row.CollegeId) === Number(collegeId)
    const accounts = new Map(items.map(row => [String(row.employeeId).toLowerCase(), row]))
    const directoryRows = faculty.filter(belongs).map(row => {
      const employeeId = row.employeeId || row.employeeCode || row.facultyCode || String(row.facultyId ?? row.id ?? '')
      const account = accounts.get(String(employeeId).toLowerCase())
      return {
        ...account,
        accountId: account?.accountId,
        employeeId,
        name: row.fullName || row.facultyName || row.name || [row.firstName, row.lastName].filter(Boolean).join(' '),
        department: row.departmentName || row.department || row.branchName || row.branch || account?.department || '',
        membershipStatus: account?.membershipStatus || 'Not enrolled',
        borrowLimit: account?.borrowLimit,
        facultyDirectoryId: row.facultyId ?? row.id,
      }
    }).filter(row => row.name)
    return { items: directoryRows, books }
  }
  return { items, books }
}

const label = value => String(value ?? '').replace(/[_-]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
const statusClass = value => `librarian-status is-${String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
const display = value => value == null || value === '' ? '—' : value
const isChecked = value => value === true || Number(value) === 1

function Table({ items, columns, actions, emptyTitle = 'No records found', emptyDescription = 'Try changing the search or filter.' }) {
  if (!items.length) return <div className="librarian-empty"><FiBookOpen aria-hidden="true" /><strong>{emptyTitle}</strong><span>{emptyDescription}</span></div>
  return <div className="librarian-local-table"><table>
    <thead><tr>{columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}{actions && <th scope="col">Actions</th>}</tr></thead>
    <tbody>{items.map(row => <tr key={row.id}>
      {columns.map(([key, , format]) => <td key={key}>{format ? format(row[key], row) : key.toLowerCase().includes('status') || key === 'condition' || key === 'type' ? <span className={statusClass(row[key])}>{label(row[key])}</span> : display(row[key])}</td>)}
      {actions && <td className="librarian-action-cell">{actions(row)}</td>}
    </tr>)}</tbody>
  </table></div>
}

function PageHeading({ eyebrow = 'LIBRARY MANAGEMENT', title, description, action }) {
  return <header className="librarian-content-heading"><div><p className="librarian-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action}</header>
}

function MetricCards({ items }) {
  return <div className="librarian-inventory-summary">{items.map(([name, value, Icon = FiLayers]) => <article key={name}><span><Icon aria-hidden="true" />{name}</span><strong>{value ?? '—'}</strong></article>)}</div>
}

function Dialog({ title, description, onClose, children, danger = false }) {
  useEffect(() => {
    const closeOnEscape = event => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  return <div className="librarian-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="librarian-modal" role={danger ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="librarian-dialog-title">
      <button className="librarian-dialog-close" type="button" onClick={onClose} aria-label="Close"><FiX /></button>
      <h2 id="librarian-dialog-title">{title}</h2>{description && <p className="librarian-dialog-description">{description}</p>}{children}
    </section>
  </div>
}

function Toolbar({ query, onQuery, placeholder, children }) {
  return <div className="librarian-toolbar"><label className="librarian-search-field"><FiSearch aria-hidden="true" /><input type="search" value={query} onChange={event => onQuery(event.target.value)} placeholder={placeholder || 'Search records'} aria-label={placeholder || 'Search records'} /></label>{children}</div>
}

function Field({ field, value, change, disabled }) {
  const [key, label, type, minOrLength, max] = field
  if (Array.isArray(type)) return <label>{label}<select value={value ?? ''} disabled={disabled} onChange={e => change(key, e.target.value)}>
    {type.map(option => <option key={option}>{option}</option>)}
  </select></label>

  const numeric = type === 'number' || type === 'decimal'
  const checkbox = type === 'checkbox'
  return <label className={checkbox ? 'librarian-record-form__checkbox' : type === 'optional' ? 'librarian-record-form__wide' : undefined}>{checkbox ? <><span>{label}</span><input
    type="checkbox"
    checked={isChecked(value)}
    disabled={disabled}
    onChange={e => change(key, e.target.checked)}
  /></> : <><span>{label}</span><input
    type={numeric ? 'number' : type === 'optional' ? 'text' : type}
    value={value ?? ''}
    required={type !== 'optional' && !checkbox}
    disabled={disabled}
    maxLength={numeric ? undefined : minOrLength}
    min={numeric ? minOrLength : undefined}
    max={max}
    step={type === 'decimal' ? '0.01' : undefined}
    onChange={e => change(key, e.target.value)}
  /></>}</label>
}

function RecordForm({ fields, initial, save, cancel, disabled, dialog = false }) {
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
    <div className="librarian-settings-grid">{fields.map(field => <Field key={field[0]} field={field} value={values[field[0]]} change={change} disabled={disabled} />)}</div>
    <div className={dialog ? 'librarian-modal-actions librarian-record-form__wide' : 'librarian-settings-form__actions'}>
      {cancel && <button type="button" onClick={cancel} disabled={disabled}>Cancel</button>}
      <button type="submit" className={dialog ? 'is-primary' : 'librarian-primary-button'} disabled={disabled}>Save changes</button>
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
    <label>Catalog book<select name="bookId" value={values.bookId} onChange={change} required disabled={disabled}><option value="">Select a book</option>{books.map(book => <option key={book.bookId ?? book.id} value={book.bookId ?? book.id}>{book.title} · {book.accessionNo || book.isbn || `Book ${book.bookId ?? book.id}`}</option>)}</select></label>
    <label>Copy accession number<input name="accessionNo" value={values.accessionNo} onChange={change} required maxLength={50} disabled={disabled} /></label>
    <label>Shelf / rack location<input name="shelfLocation" value={values.shelfLocation} onChange={change} maxLength={100} disabled={disabled} /></label>
    <label>Condition<select name="condition" value={values.condition} onChange={change} disabled={disabled}>{conditions.map(value => <option key={value}>{value}</option>)}</select></label>
    <label className="librarian-record-form__wide">Notes<textarea name="remarks" value={values.remarks} onChange={change} maxLength={500} rows="3" disabled={disabled} /></label>
    <div className="librarian-modal-actions librarian-record-form__wide"><button type="button" disabled={disabled} onClick={cancel}>Cancel</button><button type="submit" className="is-primary" disabled={disabled || !books.length}><FiCheck />Save copy</button></div>
    {!books.length && <p className="librarian-inline-error librarian-record-form__wide">Add a book to the catalog before registering individual copies.</p>}
  </form>
}

function ProfileContent({ children }) {
  return children
}

export default function LibrarianWorkspace({ screen }) {
  const { selectedCollegeId } = useAcademic()
  if (screen === 'profile') return <MyProfile layout={ProfileContent} />
  return <LibraryRecords key={selectedCollegeId} screen={screen} collegeId={selectedCollegeId} />
}

function LibraryRecords({ screen, collegeId }) {
  const { canAction } = useScreenAccess()
  const { data, state, reload, mutate, clearSaveError } = useScopedModule(loadWorkspace, { collegeId, area: screen, enabled: Number(collegeId) > 0 }, empty)
  const [editor, setEditor] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [reservationDelete, setReservationDelete] = useState(null)
  const [detail, setDetail] = useState(null)
  const [notificationDraft, setNotificationDraft] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const permitted = action => canAction('/library', action)
  const write = async (path, method, body, message, close) => {
    setNotice('')
    if (await mutate(() => request(path, collegeId, { method, body }))) {
      close?.()
      setNotice(message)
    }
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
  const items = data.items || []
  const definition = directory[screen]
  const config = configuration[screen]
  const title = definition?.title || config?.title || inventoryScreens[screen] || {
    reservations: 'Reservation Requests', notifications: 'Notifications', 'stock-verification': 'Stock Verification',
  }[screen]
  let content

  if (definition) {
    const { id, path, fields, defaults } = definition
    const columns = fields.map(([key, label, type]) => [key, label, type === 'checkbox' ? value => Number(value) ? 'Active' : 'Inactive' : undefined])
    const filtered = items.filter(row => fields.some(([key]) => String(row[key] ?? '').toLowerCase().includes(search.trim().toLowerCase())) && (!filter || (screen === 'book-categories' ? String(Boolean(Number(row.status))) === filter : screen === 'authors-publishers' ? row.type === filter : filter === 'Not enrolled' ? !row.accountId : row.membershipStatus === filter)))
    const options = screen === 'book-categories' ? [['true', 'Active'], ['false', 'Inactive']] : screen === 'authors-publishers' ? [['Author', 'Authors'], ['Publisher', 'Publishers']] : [['Active', 'Active'], ['Suspended', 'Suspended'], ['Inactive', 'Inactive'], ['Not enrolled', 'Not enrolled']]
    const closeEditor = () => { setEditor(null); setActionError('') }
    const beginCreate = () => { clearSaveError(); setActionError(''); setEditor(defaults || {}) }
    const saveEditor = values => {
      const idValue = editor[id]
      write(idValue ? path + '/' + idValue : path, idValue ? 'PUT' : 'POST', { ...values, collegeId: Number(collegeId) }, idValue ? 'Record updated successfully.' : 'Record created successfully.', closeEditor)
    }
    content = <>
      <MetricCards items={screen === 'book-categories' ? [['Total categories', items.length], ['Active categories', items.filter(row => Number(row.status)).length, FiCheckCircle], ['Inactive categories', items.filter(row => !Number(row.status)).length, FiX]] : screen === 'authors-publishers' ? [['Total records', items.length], ['Authors', items.filter(row => row.type === 'Author').length, FiBookOpen], ['Publishers', items.filter(row => row.type === 'Publisher').length, FiLayers]] : [['Faculty members', items.length], ['Enrolled', items.filter(row => row.accountId).length, FiCheckCircle], ['Not enrolled', items.filter(row => !row.accountId).length, FiAlertCircle]]} />
      <Toolbar query={search} onQuery={setSearch} placeholder={screen === 'authors-publishers' ? 'Search names or associated books' : screen === 'faculty-accounts' ? 'Search name, employee ID, or department' : 'Search category name or code'}>
        <label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter records" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All records</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        {permitted('create') && <button type="button" className="librarian-primary-button" disabled={busy} onClick={beginCreate}><FiPlus />Add {screen === 'book-categories' ? 'category' : screen === 'authors-publishers' ? 'record' : 'account'}</button>}
      </Toolbar>
      <Table items={filtered.map(row => ({ ...row, id: row[id] || row.employeeId }))} columns={columns}
        emptyTitle={search || filter ? 'No matching records' : `No ${title.toLowerCase()} yet`}
        emptyDescription={search || filter ? 'Clear or adjust the search and filters.' : 'Add your first record to get started.'}
        actions={row => <div className="librarian-row-actions">
          {screen === 'faculty-accounts' && !row.accountId ? <button type="button" aria-label={`Enroll ${row.name}`} title="Create library account" disabled={busy} onClick={() => { clearSaveError(); setEditor({ employeeId: row.employeeId, name: row.name, department: row.department, membershipStatus: 'Active', borrowLimit: 5 }) }}><FiPlus /></button> : <button type="button" aria-label={`View ${row.name || row.categoryName || title}`} title="View details" disabled={busy || detailLoading} onClick={() => openRecord(row)}><FiEye /></button>}
          {permitted('edit') && (screen !== 'faculty-accounts' || row.accountId) && <button type="button" aria-label={`Edit ${row.name || row.categoryName || title}`} title={screen === 'faculty-accounts' ? 'Edit membership' : 'Edit record'} disabled={busy} onClick={() => openRecord(row, true)}><FiEdit2 /></button>}
          {permitted('delete') && (screen !== 'faculty-accounts' || row.accountId) && <button type="button" className="is-danger" aria-label={`Delete ${row.name || row.categoryName || title}`} title={screen === 'faculty-accounts' ? 'Delete membership' : 'Delete record'} disabled={busy} onClick={() => setDeleteTarget(row)}><FiTrash2 /></button>}
        </div>} />
      {editor && <Dialog title={`${editor[id] ? 'Edit' : 'Add'} ${screen === 'book-categories' ? 'category' : screen === 'authors-publishers' ? 'author or publisher' : 'faculty library account'}`} description={screen === 'book-categories' ? 'Use a short code and clear name so books can be organized consistently.' : screen === 'authors-publishers' ? 'Maintain the contributor details shown in your library catalog.' : 'This links the faculty member to the selected college’s library borrowing records.'} onClose={closeEditor}>
        {actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}{state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}
        <RecordForm key={editor[id] ?? 'new'} fields={fields} initial={editor} disabled={busy} cancel={closeEditor} save={saveEditor} dialog />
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
    content = <>
      <MetricCards items={screen === 'fine-rules' ? [['Fine per day', `₹${Number(data.details.finePerDay).toFixed(2)}`, FiAlertCircle], ['Grace period', `${data.details.gracePeriodDays} days`, FiClock], ['Maximum fine', `₹${Number(data.details.maximumFine).toFixed(2)}`, FiLayers]] : [['Library', data.details.libraryName, FiBookOpen], ['Open', data.details.openingTime, FiClock], ['Close', data.details.closingTime, FiClock]]} />
      <section className="librarian-settings-panel"><div className="librarian-settings-panel__heading"><span className="librarian-settings-panel__icon">{screen === 'fine-rules' ? <FiAlertCircle /> : <FiLayers />}</span><div><h2>{screen === 'fine-rules' ? 'Fine schedule' : 'Library preferences'}</h2><p>{screen === 'fine-rules' ? 'Set how overdue, lost, and damaged items are charged.' : 'Set library hours and borrowing limits for this college.'}</p></div></div>
        <RecordForm fields={fieldsForCards} initial={data.details} disabled={busy || !permitted('edit')}
          save={values => write(screen, 'PUT', { ...values, collegeId: Number(collegeId) }, screen === 'fine-rules' ? 'Fine rules saved.' : 'Library settings saved.')} />
      </section>
      <div className="librarian-local-note"><FiAlertCircle />These values are saved in the selected college’s library settings. The current circulation API does not read these settings or fine rules when issuing, renewing, or calculating fines, so saving them does not change those workflows yet.</div>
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
    content = <>
      <MetricCards items={counts} />
      <Toolbar query={search} onQuery={setSearch} placeholder="Search accession, title, author, or shelf">
        <label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter by copy condition" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All conditions</option>{conditions.map(value => <option key={value}>{value}</option>)}</select></label>
        {permitted('create') && <button type="button" className="librarian-primary-button" disabled={busy || !(data.books || []).length} onClick={() => { setActionError(''); setEditor({ condition: 'Available' }) }}><FiPlus />Add copy</button>}
      </Toolbar>
      {screen === 'inventory' && <section className="librarian-inventory-catalog"><div className="librarian-settings-panel__heading"><span className="librarian-settings-panel__icon"><FiBookOpen /></span><div><h2>Catalog stock</h2><p>Book titles and copy totals from the live catalog, including titles without registered copy records.</p></div></div>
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
    content = <>
      <MetricCards items={['Pending', 'Approved', 'Rejected'].map(status => [status, items.filter(row => row.status === status).length, status === 'Pending' ? FiClock : status === 'Approved' ? FiCheckCircle : FiX])} />
      <Toolbar query={search} onQuery={setSearch} placeholder="Search book, accession, or member"><label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter reservation status" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All statuses</option>{['Pending', 'Approved', 'Rejected', 'Cancelled', 'Fulfilled'].map(value => <option key={value}>{value}</option>)}</select></label></Toolbar>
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
    const filtered = items.filter(row => (!filter || (filter === 'Unread' ? !Number(row.isRead) : Boolean(Number(row.isRead)))) && (!search.trim() || [row.title, row.detail, row.notificationType].some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))))
    const createNotification = event => {
      event.preventDefault()
      const values = Object.fromEntries(new FormData(event.currentTarget).entries())
      write('notifications', 'POST', { collegeId: Number(collegeId), title: values.title.trim(), detail: values.detail.trim(), notificationType: values.notificationType.trim() || 'GENERAL' }, 'Notification created.', () => setNotificationDraft(false))
    }
    content = <>
      <MetricCards items={ [['All notifications', items.length, FiLayers], ['Unread', unread.length, FiAlertCircle], ['Read', items.length - unread.length, FiCheckCircle]] } />
      <Toolbar query={search} onQuery={setSearch} placeholder="Search notification title or details"><label className="librarian-filter-field"><FiFilter aria-hidden="true" /><select aria-label="Filter notifications" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All notifications</option><option>Unread</option><option>Read</option></select></label>
        <div className="librarian-toolbar-actions">{permitted('create') && <><button type="button" className="librarian-secondary-button" disabled={busy || !unread.length} onClick={() => write('notifications/mark-all-read', 'POST', undefined, 'All notifications marked as read.')}><FiCheck />Mark all read</button><button type="button" className="librarian-primary-button" disabled={busy} onClick={() => { clearSaveError(); setNotificationDraft(true) }}><FiPlus />New notification</button></>}</div>
      </Toolbar>
      <Table items={filtered.map(row => ({ ...row, id: row.notificationId }))}
        columns={ [['title', 'Title'], ['detail', 'Details'], ['createdAt', 'Date', dateOnly], ['isRead', 'Status', value => <span className={statusClass(Number(value) ? 'Read' : 'Unread')}>{Number(value) ? 'Read' : 'Unread'}</span>]] }
        emptyTitle={search || filter ? 'No matching notifications' : 'No notifications'} emptyDescription={search || filter ? 'Clear or adjust your search and status filter.' : 'New library notifications will appear here.'}
        actions={permitted('edit') && (row => !Number(row.isRead) && <button type="button" className="librarian-icon-button" aria-label={`Mark ${row.title} as read`} title="Mark read" disabled={busy} onClick={() => write('notifications/' + row.id + '/read', 'PATCH', undefined, 'Notification marked as read.')}><FiCheck /></button>)} />
      {notificationDraft && <Dialog title="Create library notification" description="Publish an alert to the selected college’s library notification center." onClose={() => setNotificationDraft(false)}>
        {state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}
        <form className="librarian-record-form" onSubmit={createNotification}><label className="librarian-record-form__wide">Title<input name="title" required maxLength={255} /></label><label className="librarian-record-form__wide">Details<textarea name="detail" required maxLength={1000} rows="4" /></label><label>Notification type<input name="notificationType" maxLength={50} defaultValue="GENERAL" /></label><div className="librarian-modal-actions librarian-record-form__wide"><button type="button" disabled={busy} onClick={() => setNotificationDraft(false)}>Cancel</button><button type="submit" className="is-primary" disabled={busy}><FiPlus />Create notification</button></div></form>
      </Dialog>}
    </>
  } else if (screen === 'stock-verification' && data.details) {
    const metrics = [['totalTitles', 'Catalog titles'], ['catalogTotalCopies', 'Catalog copies'], ['catalogAvailableCopies', 'Catalog available'], ['totalRegisteredCopies', 'Registered copies'], ['availableCopies', 'Tracked available'], ['damagedCopies', 'Damaged'], ['lostCopies', 'Lost'], ['missingCopies', 'Missing'], ['withdrawnCopies', 'Withdrawn']]
    const mismatches = (data.stockRows || []).filter(row => row.status === 'Review')
    content = <><div className="librarian-stock-overview"><div><span className="librarian-eyebrow">CATALOG RECONCILIATION</span><strong>{mismatches.length ? `${mismatches.length} to review` : 'In balance'}</strong><p>Catalog copy totals compared with registered individual copy records</p></div><span className="librarian-stock-overview__icon"><FiCheckCircle /></span></div><MetricCards items={metrics.map(([key, caption], index) => [caption, data.details[key], [FiBookOpen, FiLayers, FiCheckCircle, FiCheckCircle, FiCheckCircle, FiAlertCircle, FiAlertCircle, FiAlertCircle, FiX][index]])} /><div className="librarian-local-note"><FiAlertCircle />Review a title to inspect its copy records. This screen compares system records; it does not record a physical shelf count. Use Inventory to register a real copy or update its condition and location after checking the shelves.</div><section className="librarian-inventory-catalog"><div className="librarian-settings-panel__heading"><span className="librarian-settings-panel__icon"><FiLayers /></span><div><h2>Title-by-title reconciliation</h2><p>Open Review to inspect the individual copies and choose an inventory action for that title.</p></div></div><div className="librarian-stock-desktop-table"><Table items={data.stockRows || []} columns={ [['title', 'Book title'], ['author', 'Author'], ['category', 'Category'], ['catalogTotal', 'Catalog copies'], ['catalogAvailable', 'Catalog available'], ['trackedTotal', 'Registered copies'], ['trackedAvailable', 'Tracked available'], ['status', 'Check']] } actions={row => <button type="button" className="librarian-secondary-button" onClick={() => setDetail({ stockReview: row })}>Review</button>} emptyTitle="No catalog titles" emptyDescription="Titles will appear here when the selected college has active library books." /></div><div className="librarian-stock-mobile-list">{(data.stockRows || []).map(row => <article key={row.id}><div className="librarian-stock-mobile-list__heading"><div><strong>{row.title}</strong><span>{row.author} · {row.category}</span></div><span className={statusClass(row.status)}>{row.status}</span></div><div className="librarian-stock-mobile-list__counts"><span>Catalog<strong>{row.catalogTotal}</strong></span><span>Available<strong>{row.catalogAvailable}</strong></span><span>Registered<strong>{row.trackedTotal}</strong></span><span>Tracked available<strong>{row.trackedAvailable}</strong></span></div><button type="button" className="librarian-secondary-button" onClick={() => setDetail({ stockReview: row })}>Review copy records</button></article>)}</div></section>{detail?.stockReview && <Dialog title={`Review ${detail.stockReview.title}`} description="Compare the catalog quantity with registered copy records, then update the actual copies in Inventory." onClose={() => setDetail(null)}><MetricCards items={[["Catalog copies", detail.stockReview.catalogTotal], ["Catalog available", detail.stockReview.catalogAvailable], ["Registered copies", detail.stockReview.trackedTotal], ["Tracked available", detail.stockReview.trackedAvailable]]} /><Table items={detail.stockReview.copies || []} columns={ [['accessionNo', 'Accession'], ['shelfLocation', 'Shelf / rack'], ['condition', 'Condition'], ['remarks', 'Notes']] } emptyTitle="No individual copies registered" emptyDescription="Catalog quantities are stored separately. Register each real physical copy here to track its accession, location and condition." actions={permitted('edit') && (copy => <button type="button" className="librarian-icon-button" aria-label={`Edit ${copy.accessionNo}`} title="Edit copy" onClick={async () => { try { const result = record(unwrap(await request(`inventory/${copy.inventoryId}`, collegeId))); setDetail(null); setEditor(result); setActionError('') } catch (reason) { setActionError(reason?.message || 'The copy details could not be loaded.') } }}><FiEdit2 /></button>)} />{actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}<div className="librarian-modal-actions"><button type="button" onClick={() => setDetail(null)}>Close</button>{permitted('create') && <button type="button" className="is-primary" onClick={() => { setEditor({ bookId: detail.stockReview.id, condition: 'Available' }); setDetail(null); setActionError('') }}><FiPlus />Register physical copy</button>}</div></Dialog>}{editor && <Dialog title={`${editor.inventoryId ? 'Edit' : 'Register'} physical copy`} description="Save the real accession number and shelf details so this copy appears in Inventory and reconciliation." onClose={() => setEditor(null)}>{actionError && <p className="librarian-inline-error" role="alert">{actionError}</p>}{state.saveError && <p className="librarian-inline-error" role="alert">{state.saveError}</p>}<InventoryForm key={editor.inventoryId ?? 'verification-copy'} initial={editor} books={data.books || []} disabled={busy} cancel={() => setEditor(null)} save={values => write(editor.inventoryId ? `inventory/${editor.inventoryId}` : 'inventory', editor.inventoryId ? 'PUT' : 'POST', { ...values, collegeId: Number(collegeId) }, editor.inventoryId ? 'Copy updated.' : 'Physical copy registered.', () => setEditor(null))} /></Dialog>}</>
  }

  const descriptions = {
    'book-categories': 'Organize books into clear subject collections and keep catalog classifications current.',
    'authors-publishers': 'Maintain the contributor directory used by catalog records.',
    'faculty-accounts': 'Manage faculty library membership and borrowing limits.',
    'fine-rules': 'Configure overdue, lost, and damaged item charges for this college.',
    settings: 'Manage opening hours and borrowing limits for your library.',
    inventory: 'Track each physical copy by accession number, location, and condition.',
    'book-copies': 'Register and maintain individual copies linked to catalog titles.',
    'damaged-books': 'Review damaged copies and update their recorded condition.',
    'lost-books': 'Review lost copies and maintain accurate inventory status.',
    reservations: 'Review book reservation requests and update their status.',
    notifications: 'Review library alerts and mark completed items as read.',
    'stock-verification': 'Compare catalog quantities with registered copy records and see which titles need reconciliation.',
  }
  return <main className="librarian-records-page">
    <PageHeading title={title} description={descriptions[screen] || 'Manage library records for the selected college.'} action={<button type="button" className="librarian-refresh-button" disabled={busy} onClick={() => reload().catch(() => {})}><FiRefreshCw className={state.loading ? 'is-spinning' : ''} />Refresh</button>} />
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
