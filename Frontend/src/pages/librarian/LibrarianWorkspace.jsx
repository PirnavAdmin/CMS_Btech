import { useState } from 'react'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { MyProfile } from '../profile/MyProfile.jsx'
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
  if (configuration[area] || area === 'stock-verification') {
    return { details: record(unwrap(await request(area === 'stock-verification' ? 'inventory/stock-verification' : area, collegeId))) }
  }

  const path = directory[area]?.path || (inventoryScreens[area] ? 'inventory' : area)
  const condition = { 'damaged-books': 'Damaged', 'lost-books': 'Lost' }[area]
  return { items: await list('library/' + path, { collegeId, condition }) }
}

function Table({ items, columns, actions }) {
  if (!items.length) return <p>No records found.</p>
  return <div className="librarian-local-table"><table>
    <thead><tr>{columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}{actions && <th scope="col">Actions</th>}</tr></thead>
    <tbody>{items.map(row => <tr key={row.id}>
      {columns.map(([key, , format]) => <td key={key}>{(format ? format(row[key]) : row[key]) ?? '—'}</td>)}
      {actions && <td className="librarian-action-cell">{actions(row)}</td>}
    </tr>)}</tbody>
  </table></div>
}

function Field({ field, value, change, disabled }) {
  const [key, label, type, minOrLength, max] = field
  if (Array.isArray(type)) return <label>{label}<select value={value ?? ''} disabled={disabled} onChange={e => change(key, e.target.value)}>
    {type.map(option => <option key={option}>{option}</option>)}
  </select></label>

  const numeric = type === 'number' || type === 'decimal'
  const checkbox = type === 'checkbox'
  return <label>{label}<input
    type={numeric ? 'number' : type === 'optional' ? 'text' : type}
    value={checkbox ? undefined : value ?? ''}
    checked={checkbox ? Boolean(Number(value)) : undefined}
    required={type !== 'optional' && !checkbox}
    disabled={disabled}
    maxLength={numeric ? undefined : minOrLength}
    min={numeric ? minOrLength : undefined}
    max={max}
    step={type === 'decimal' ? '0.01' : undefined}
    onChange={e => change(key, checkbox ? e.target.checked : e.target.value)}
  /></label>
}

function RecordForm({ fields, initial, save, cancel, disabled }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(([key, , type]) => [
    key, type === 'time' ? String(initial[key] ?? '').slice(0, 5) : initial[key],
  ])))
  const change = (key, value) => setValues(current => ({ ...current, [key]: value }))
  const submit = event => {
    event.preventDefault()
    save(Object.fromEntries(fields.map(([key, , type]) => [
      key, type === 'number' || type === 'decimal' ? Number(values[key])
        : type === 'checkbox' ? Boolean(Number(values[key])) : values[key],
    ])))
  }

  return <form className="librarian-card librarian-settings-form" onSubmit={submit}>
    <div className="librarian-settings-grid">{fields.map(field => <Field key={field[0]} field={field} value={values[field[0]]} change={change} disabled={disabled} />)}</div>
    <button type="submit" className="librarian-primary-button" disabled={disabled}>Save</button>
    {cancel && <button type="button" onClick={cancel} disabled={disabled}>Cancel</button>}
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
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const permitted = action => canAction('/library', action)
  const write = async (path, method, body, message, close) => {
    setNotice('')
    if (await mutate(() => request(path, collegeId, { method, body }))) {
      close?.()
      setNotice(message)
    }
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
    const columns = fields.map(([key, label, type]) => [key, label, type === 'checkbox' ? value => Number(value) ? 'Yes' : 'No' : undefined])
    const filtered = items.filter(row => fields.some(([key]) => String(row[key] ?? '').toLowerCase().includes(search.trim().toLowerCase())))
    const open = row => { clearSaveError(); setEditor(row) }
    content = <>
      <div className="librarian-toolbar">
        <label>Search records <input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
        {permitted('create') && <button type="button" className="librarian-primary-button" disabled={busy} onClick={() => open(defaults)}>Add record</button>}
      </div>
      {editor && <RecordForm key={editor[id] ?? 'new'} fields={fields} initial={editor} disabled={busy}
        cancel={() => open(null)} save={values => write(editor[id] ? path + '/' + editor[id] : path,
          editor[id] ? 'PUT' : 'POST', { ...values, collegeId: Number(collegeId) }, 'Record saved.', () => setEditor(null))} />}
      <Table items={filtered.map(row => ({ ...row, id: row[id] }))} columns={columns} actions={(permitted('edit') || permitted('delete')) && (row => <>
        {permitted('edit') && <button type="button" disabled={busy} onClick={() => open(row)}>Edit</button>}
        {permitted('delete') && <button type="button" disabled={busy} onClick={() => setDeleteTarget(row)}>Delete</button>}
      </>)} />
      {deleteTarget && <div role="group" aria-label="Confirm deletion">
        <p>Delete {deleteTarget.categoryName || deleteTarget.name}?</p>
        <button type="button" disabled={busy} onClick={() => write(path + '/' + deleteTarget[id], 'DELETE', undefined, 'Record deleted.', () => { setDeleteTarget(null); setEditor(null) })}>Confirm delete</button>
        <button type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button>
      </div>}
    </>
  } else if (config && data.details) {
    content = <RecordForm fields={config.fields} initial={data.details} disabled={busy || !permitted('edit')}
      save={values => write(screen, 'PUT', { ...values, collegeId: Number(collegeId) }, 'Settings saved.')} />
  } else if (inventoryScreens[screen]) {
    content = <Table items={items.map(row => ({ ...row, id: row.inventoryId }))}
      columns={ [['accessionNo', 'Accession'], ['bookTitle', 'Book'], ['shelfLocation', 'Shelf'], ['condition', 'Condition']] }
      actions={permitted('edit') && (row => <select aria-label={'Condition for ' + row.accessionNo} value={row.condition} disabled={busy}
        onChange={e => write('inventory/' + row.id + '/condition', 'PATCH', { condition: e.target.value, remarks: row.remarks }, 'Condition updated.')}>
        {conditions.map(condition => <option key={condition}>{condition}</option>)}
      </select>)} />
  } else if (screen === 'reservations') {
    content = <Table items={items.map(row => ({ ...row, id: row.reservationId }))}
      columns={ [['id', 'Reservation ID'], ['bookTitle', 'Book'], ['memberName', 'Member'], ['requestDate', 'Requested', dateOnly], ['status', 'Status']] }
      actions={permitted('edit') && (row => row.status === 'Pending' && ['Approved', 'Rejected'].map(status =>
        <button key={status} type="button" disabled={busy} onClick={() => write('reservations/' + row.id + '/status', 'PATCH', { status, remarks: row.remarks }, 'Reservation updated.')}>
          {status === 'Approved' ? 'Approve' : 'Decline'}
        </button>))} />
  } else if (screen === 'notifications') {
    const unread = items.filter(row => !Number(row.isRead))
    content = <>
      {permitted('create') && <button type="button" disabled={busy || !unread.length} onClick={() => write('notifications/mark-all-read', 'POST', undefined, 'Notifications marked as read.')}>Mark all read</button>}
      <Table items={items.map(row => ({ ...row, id: row.notificationId }))}
        columns={ [['title', 'Title'], ['detail', 'Details'], ['createdAt', 'Date', dateOnly], ['isRead', 'Status', value => Number(value) ? 'Read' : 'Unread']] }
        actions={permitted('edit') && (row => !Number(row.isRead) && <button type="button" disabled={busy} onClick={() => write('notifications/' + row.id + '/read', 'PATCH', undefined, 'Notification marked as read.')}>Mark read</button>)} />
    </>
  } else if (screen === 'stock-verification' && data.details) {
    const metrics = [['totalTitles', 'Catalog titles'], ['catalogTotalCopies', 'Catalog copies'], ['totalRegisteredCopies', 'Registered copies'], ['availableCopies', 'Available'], ['damagedCopies', 'Damaged'], ['lostCopies', 'Lost'], ['missingCopies', 'Missing'], ['withdrawnCopies', 'Withdrawn']]
    content = <dl>{metrics.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{data.details[key]}</dd></div>)}</dl>
  }

  return <main>
    <header className="librarian-content-heading"><h1>{title}</h1></header>
    {state.waitingForContext ? <p>College information is unavailable.</p> : <>
      {state.loading && <p role="status">Loading records…</p>}
      {state.error && <div role="alert">{state.error} <button type="button" onClick={() => reload().catch(() => {})}>Retry</button></div>}
      {state.saveError && <p role="alert">{state.saveError}</p>}
      {notice && <p role="status">{notice}</p>}
      {!state.error && (!state.loading || state.saving) && <section className="librarian-card">{content}</section>}
    </>}
  </main>
}
