import { useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiArrowRight, FiCalendar, FiCheckCircle, FiGrid, FiPackage, FiPlus, FiSearch, FiTool } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import labOperationsBanner from '../../assets/lab-operations-dashboard.png'
import labEquipmentInventoryIcon from '../../assets/lab-equipment-inventory-icon.png'
import labSafetyInspectionIcon from '../../assets/lab-safety-inspection-icon.png'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import { labAssistantApi } from './labAssistantApi.js'
import './lab-assistant-portal.css'
import './lab-assistant-workflows.css'

const panels = {
  'my-laboratories': ['My Laboratories', 'View the laboratories assigned to you.'],
  'lab-timetable': ['Lab Timetable', 'View daily and weekly sessions for your laboratories.'],
  'equipment-inventory': ['Equipment Inventory', 'Review equipment, quantities, and condition.'],
  'maintenance-requests': ['Maintenance Requests', 'Report equipment issues and track repairs.'],
  'stock-management': ['Stock Management', 'Track usage, low stock, and replenishment requests.'],
  'practical-support': ['Practical Support', 'Prepare equipment and record session readiness.'],
  'safety-inspection': ['Safety Inspection', 'Review safety controls and record inspection observations.'],
}
const quickActionIconModules = {
  'my-laboratories': 'workspace_academic_structure',
  'lab-timetable': 'timetable',
  'maintenance-requests': 'settings',
  'stock-management': 'administration',
  'practical-support': 'examinations',
}

const labDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const displayDate = value => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value)) : '—'
const weekStart = value => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}
const photoTypes = 'image/jpeg,image/png'
const initialIssue = { equipmentId: '', priority: 'Medium', description: '', photo: null }
const initialStock = { id: '', quantity: '1', reason: '' }
const initialEquipment = { classroomId: '', assetCode: '', name: '', brand: '', model: '', serial: '', quantity: '1', condition: 'Good', availability: 'Available' }

function Status({ value }) {
  return <span className={`la-status ${String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

function Records({ title, rows, columns, rowKey = row => row.id, action, empty = 'No records available.' }) {
  const [page, setPage] = useState(1)
  const pageSize = 5
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  return <section className="la-card la-records">
    <header className="la-records-header"><h2>{title}</h2><span className="la-record-count">{rows.length} records</span></header>
    <div className="la-table-wrap"><table className="la-table">
      <thead><tr>{columns.map(([label]) => <th key={label}>{label}</th>)}{action && <th>Actions</th>}</tr></thead>
      <tbody>{visibleRows.map(row => <tr key={rowKey(row)} className={row.date === labDate() ? 'la-row-today' : undefined}>
        {columns.map(([label, value]) => <td key={label}>{typeof value === 'function' ? value(row) : row[value] ?? '—'}</td>)}
        {action && <td>{action(row)}</td>}
      </tr>)}</tbody>
    </table>{!rows.length && <div className="la-inline-empty">{empty}</div>}</div>
    {pageCount > 1 && <div className="la-pagination">
      <span>Page {currentPage} of {pageCount}</span><div>
        <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>
    </div>}
  </section>
}

const statusCell = row => <Status value={row.status} />
function SummaryCards({ items }) {
  return <section className="la-section-metrics" aria-label="Section summary">
    {items.map(([label, value, tone]) => <article className={`la-section-metric la-section-metric--${tone}`} key={label}>
      <span>{label}</span><strong>{value}</strong>
    </article>)}
  </section>
}
const timetableColumns = [
  ['Day', 'day'], ['Session', 'time'], ['Subject', 'subject'], ['Batch', 'batch'],
  ['Faculty', 'faculty'], ['Laboratory', 'lab'], ['Students', 'students'], ['Status', statusCell],
]
const sessionKey = row => `${row.date}-${row.id}`
const orderedSessions = rows => [...rows].sort((left, right) => `${left.date || ''} ${left.startTime || left.time || ''}`.localeCompare(`${right.date || ''} ${right.startTime || right.time || ''}`))
const weekdayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

function Dashboard({ data, employee }) {
  const lowStock = data.stock.filter(item => item.available <= item.minimum)
  const countEquipment = rows => rows.reduce((sum, item) => sum + item.quantity, 0)
  const metrics = [
    ['Assigned laboratories', FiGrid, data.laboratories.length],
    ["Today's practicals", FiCalendar, data.timetable.length],
    ['Total equipment', FiTool, countEquipment(data.equipment)],
    ['Working equipment', FiCheckCircle, countEquipment(data.equipment.filter(item => item.availability === 'Available'))],
    ['Pending maintenance', FiAlertCircle, data.maintenance.filter(item => !['Resolved', 'Rejected'].includes(item.status)).length],
    ['Low stock items', FiPackage, lowStock.length],
  ]
  return <>
    <section className="la-metrics" aria-label="Laboratory overview metrics">
      {metrics.map(([label, Icon, value]) => <article className="la-metric" key={label}><span><Icon /></span><p>{label}</p><strong>{value}</strong></article>)}
    </section>
    <div className="la-dashboard-grid">
      <Records title="Today's laboratory timetable" rows={data.timetable} rowKey={sessionKey} columns={timetableColumns} />
      <Records title="Assigned laboratories" rows={data.laboratories}
        columns={[[ 'Laboratory', 'name' ], [ 'Room', 'room' ], [ 'Capacity', 'capacity' ]]} />
      <Records title="Recent maintenance" rows={data.maintenance.slice(0, 3)}
        columns={[[ 'Equipment', 'item' ], [ 'Laboratory', 'lab' ], [ 'Status', statusCell ]]} />
      <Records title="Low-stock alerts" rows={lowStock}
        columns={[[ 'Consumable', 'item' ], [ 'Available', 'available' ], [ 'Minimum', 'minimum' ]]} />
    </div>
    <section className="la-shortcuts la-card" aria-labelledby="la-quick-actions-title">
      <header className="la-quick-actions-heading"><div><h2 id="la-quick-actions-title">Quick Actions</h2><p>Jump to your laboratory workspaces.</p></div></header>
      <div className="la-quick-actions-grid">
        {Object.entries(panels).map(([key, [label]]) => {
          return <Link className={`la-quick-action la-quick-action--${key}`} key={key} to={`/staff-portal/${key}`}>
            <span className="la-quick-action__icon">{key === 'safety-inspection'
              ? <img className="la-safety-inspection-icon" src={labSafetyInspectionIcon} alt="" />
              : key === 'equipment-inventory'
                ? <img className="la-equipment-inventory-icon" src={labEquipmentInventoryIcon} alt="" />
                : <NavigationIcon moduleId={quickActionIconModules[key]} />}</span>
            <strong>{label}</strong><FiArrowRight className="la-quick-action__arrow" aria-hidden="true" />
          </Link>
        })}
      </div>
    </section>
  </>
}

export default function LabAssistantOperations({ screen, employee }) {
  const today = labDate()
  const [selectedDate, setSelectedDate] = useState(today)
  const [weekly, setWeekly] = useState(false)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [labFilter, setLabFilter] = useState('')
  const [facultyFilter, setFacultyFilter] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const [revision, setRevision] = useState(0)
  const [issue, setIssue] = useState(null)
  const [issueContext, setIssueContext] = useState('')
  const [equipmentFormOpen, setEquipmentFormOpen] = useState(false)
  const [equipmentDraft, setEquipmentDraft] = useState(initialEquipment)
  const [stockRequest, setStockRequest] = useState(null)
  const [selectedLab, setSelectedLab] = useState(null)
  const [laboratoriesView, setLaboratoriesView] = useState('laboratories')
  const [inspectionLab, setInspectionLab] = useState('')
  const [inspectionPeriod, setInspectionPeriod] = useState('Daily')
  const [inspectionDraft, setInspectionDraft] = useState({})
  const [inspectionPhoto, setInspectionPhoto] = useState(null)
  const [inspectionPhotoRevision, setInspectionPhotoRevision] = useState(0)
  const [inspectionDetails, setInspectionDetails] = useState(null)
  const [remarks, setRemarks] = useState({})

  const timetable = screen === 'lab-timetable' || (screen === 'my-laboratories' && laboratoriesView === 'timetable')
  const date = timetable ? weekly ? weekStart(selectedDate) : selectedDate : today
  const days = timetable && weekly ? 5 : 1
  const workspaceKey = `${employee?.userId || ''}:${date}:${days}`
  const [loadedKey, setLoadedKey] = useState('')
  const workspace = loadedKey === workspaceKey ? data : null
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    labAssistantApi.workspace(date, days, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setData(result)
      setLoadedKey(workspaceKey)
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error.status === 403
        ? 'Laboratory Operations view permission is required. Ask your college admin for access.'
        : error.message || 'Unable to load the laboratory workspace.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [date, days, workspaceKey, revision])
  useEffect(() => {
    if (!['dashboard', 'lab-timetable', 'practical-support'].includes(screen)) return undefined
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1)
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [screen])

  const rooms = useMemo(() => new Map((workspace?.laboratories || []).map(room => [String(room.id), room])), [workspace])
  const roomName = id => rooms.get(String(id))?.name || '—'
  const roomNumber = id => rooms.get(String(id))?.room || '—'
  const recentInspections = workspace?.safetyHistory || []
  const checklist = (workspace?.safety || []).filter(item => String(item.classroomId) === inspectionLab)

  const runAction = async (operation, success, done) => {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setActionError('')
    setMessage('')
    try {
      const result = await operation()
      done?.(result)
      if (success) {
        setMessage(success)
        setRevision(value => value + 1)
      }
    } catch (error) {
      setActionError(error.status === 403 ? 'Your role does not have permission to perform this action.' : error.message || 'The laboratory action could not be completed.')
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  const download = (group, id) => runAction(async () => {
    const { blob, contentType } = await labAssistantApi.photo(group, id)
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = `lab-evidence-${id}.${contentType === 'image/png' ? 'png' : 'jpg'}`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  })

  const savePractical = (session, checked, completed) => {
    const key = sessionKey(session)
    return runAction(() => labAssistantApi.checklist(session.id, {
      date: session.date, checked, completed, remarks: remarks[key] ?? session.remarks ?? '',
    }), completed ? 'Preparation completed.' : 'Practical preparation saved.')
  }

  const submitInspection = event => {
    event.preventDefault()
    if (!checklist.length || checklist.some(item => !inspectionDraft[item.id]?.status)) return
    runAction(() => labAssistantApi.inspection({
      classroomId: Number(inspectionLab), period: inspectionPeriod, photo: inspectionPhoto,
      results: checklist.map(item => ({ itemId: item.id, ...inspectionDraft[item.id] })),
    }), 'Inspection submitted.', () => {
      setInspectionDraft({})
      setInspectionPhoto(null)
      setInspectionPhotoRevision(value => value + 1)
    })
  }

  const displayRows = rows => rows.filter(row => Object.values(row).join(' ').toLowerCase().includes(query.trim().toLowerCase())
    && (!status || [row.status, row.availability, row.condition].includes(status)))
  const filterRows = {
    'my-laboratories': workspace?.laboratories || [],
    'equipment-inventory': workspace?.equipment || [],
    'maintenance-requests': workspace?.maintenance || [],
    'stock-management': [...(workspace?.stock || []), ...(workspace?.stockRequests || [])],
    'safety-inspection': workspace?.safetyHistory || [],
  }[screen] || []
  const statusOptions = [...new Set(filterRows.map(row => row.status || row.availability || row.condition).filter(Boolean))]
  const equipmentRows = workspace ? displayRows(workspace.equipment) : []
  const dashboard = screen === 'dashboard'
  const [title, description] = panels[screen] || [`Good day, ${employee?.name || 'Staff member'}`, 'Prepare equipment for today’s practicals and keep every laboratory safe and ready for students.']
  const controlsDisabled = busy || loading || Boolean(loadError)

  return <div className="la-page">
    <header className={`la-heading${dashboard ? ' la-heading--dashboard' : ''}`}>
      {!dashboard && <div><p className="la-eyebrow">{employee?.department || 'Laboratory'}</p><h1>{title}</h1><p>{description}</p></div>}
      {dashboard && <figure className="la-dashboard-hero">
        <img src={labOperationsBanner} alt="Lab assistant organizing equipment in a modern engineering laboratory" />
        <figcaption className="la-dashboard-greeting"><p className="la-eyebrow">{employee?.department || 'Laboratory'}</p><h1>{title}</h1><p>{description}</p></figcaption>
      </figure>}
      {screen === 'practical-support' && <Link className="la-button" to="/staff-portal/lab-timetable"><FiCalendar /> View Lab Timetable</Link>}
      {screen === 'equipment-inventory' && <div className="la-heading-actions">
        <button className="la-button la-button-secondary" type="button" onClick={() => {
          setEquipmentDraft({ ...initialEquipment, classroomId: String(workspace?.laboratories?.[0]?.id || '') })
          setEquipmentFormOpen(true)
        }}><FiPlus /> Add equipment</button>
      </div>}
      {screen === 'maintenance-requests' && <button className="la-button" type="button" disabled={controlsDisabled} onClick={() => setIssue(initialIssue)}><FiPlus /> Report issue</button>}
      {screen === 'stock-management' && <button className="la-button" type="button" disabled={controlsDisabled} onClick={() => setStockRequest(initialStock)}><FiPlus /> Request stock</button>}
    </header>

    {loadError && <div className="la-timetable-error" role="alert"><p>{loadError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
    {loading && <p role="status">Loading laboratory records…</p>}
    {actionError && <p className="la-timetable-error" role="alert">{actionError}</p>}
    {message && <p className="la-success" role="status">{message}</p>}
    {equipmentFormOpen && screen === 'equipment-inventory' && <dialog className="la-dialog la-equipment-dialog" open aria-labelledby="la-add-equipment-title">
      <header><div><h2 id="la-add-equipment-title">Add equipment</h2><p>Register equipment in one of your assigned laboratories.</p></div>
        <button className="la-icon-button" type="button" onClick={() => setEquipmentFormOpen(false)} aria-label="Close add equipment form">×</button>
      </header>
      <form className="la-form" onSubmit={event => {
        event.preventDefault()
        runAction(() => labAssistantApi.addEquipment({
          ...equipmentDraft,
          classroomId: Number(equipmentDraft.classroomId),
          quantity: Number(equipmentDraft.quantity),
        }), 'Equipment added to inventory.', () => setEquipmentFormOpen(false))
      }}>
        {!workspace?.laboratories?.length && <p className="la-prerequisite-note" role="status">No laboratories are assigned to your account. Ask your administrator to assign a laboratory before adding equipment.</p>}
        <div className="la-form-grid">
          <label>Laboratory<select required value={equipmentDraft.classroomId} onChange={event => setEquipmentDraft({ ...equipmentDraft, classroomId: event.target.value })}>
            <option value="">Select laboratory</option>{(workspace?.laboratories || []).map(lab => <option key={lab.id} value={lab.id}>{lab.name} · {lab.room}</option>)}
          </select></label>
          <label>Asset ID<input required maxLength={60} value={equipmentDraft.assetCode} onChange={event => setEquipmentDraft({ ...equipmentDraft, assetCode: event.target.value })} placeholder="e.g. LAB-PC-001" /></label>
          <label>Equipment name<input required maxLength={160} value={equipmentDraft.name} onChange={event => setEquipmentDraft({ ...equipmentDraft, name: event.target.value })} placeholder="e.g. Desktop computer" /></label>
          <label>Quantity<input required type="number" min="1" max="100000" value={equipmentDraft.quantity} onChange={event => setEquipmentDraft({ ...equipmentDraft, quantity: event.target.value })} /></label>
          <label>Brand<input maxLength={100} value={equipmentDraft.brand} onChange={event => setEquipmentDraft({ ...equipmentDraft, brand: event.target.value })} /></label>
          <label>Model<input maxLength={100} value={equipmentDraft.model} onChange={event => setEquipmentDraft({ ...equipmentDraft, model: event.target.value })} /></label>
          <label>Serial number<input maxLength={100} value={equipmentDraft.serial} onChange={event => setEquipmentDraft({ ...equipmentDraft, serial: event.target.value })} /></label>
          <label>Condition<select value={equipmentDraft.condition} onChange={event => setEquipmentDraft({ ...equipmentDraft, condition: event.target.value })}><option>Good</option><option>Fair</option><option>Needs Repair</option></select></label>
          <label>Availability<select value={equipmentDraft.availability} onChange={event => setEquipmentDraft({ ...equipmentDraft, availability: event.target.value })}><option>Available</option><option>In Use</option><option>Unavailable</option></select></label>
        </div>
        <div className="la-form-actions">
          <button className="la-button la-button-secondary" type="button" onClick={() => setEquipmentFormOpen(false)}>Cancel</button>
          <button className="la-button" type="submit" disabled={busy || loading || !workspace?.laboratories?.length}>{busy ? 'Saving…' : 'Save equipment'}</button>
        </div>
      </form>
    </dialog>}

    {timetable && <div className="la-toolbar la-timetable-filters">
      <label>Date <input type="date" value={selectedDate} onChange={event => { if (event.target.value) setSelectedDate(event.target.value) }} /></label>
      <label>View <select value={weekly ? 'weekly' : 'daily'} onChange={event => setWeekly(event.target.value === 'weekly')}><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
      <label>Laboratory <select value={labFilter} onChange={event => setLabFilter(event.target.value)}><option value="">All laboratories</option>{[...rooms.values()].map(room => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label>Faculty <select value={facultyFilter} onChange={event => setFacultyFilter(event.target.value)}><option value="">All faculty</option>{[...new Set((workspace?.timetable || []).map(row => row.faculty).filter(Boolean))].map(faculty => <option key={faculty}>{faculty}</option>)}</select></label>
    </div>}

    {workspace && <>
      {dashboard && <Dashboard data={workspace} employee={employee} />}
      {['my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'practical-support', 'safety-inspection'].includes(screen) && <div className="la-toolbar">
        <label className="la-search"><FiSearch /><input type="search" aria-label="Search records" placeholder="Search records…" value={query} onChange={event => setQuery(event.target.value)} /></label>
        {!timetable && statusOptions.length > 0 && <label className="la-filter">Status <select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>
          {statusOptions.map(value => <option key={value}>{value}</option>)}</select></label>}
      </div>}

      {issue && <form className="la-card la-form" onSubmit={event => {
        event.preventDefault()
        const request = { ...issue, description: [issueContext, issue.description.trim()].filter(Boolean).join('\n\n') }
        runAction(() => labAssistantApi.maintenance(request), 'Maintenance request submitted.', () => { setIssue(null); setIssueContext('') })
      }}>
        <h2>Report equipment issue</h2>
        {!workspace.equipment.length && <p className="la-prerequisite-note" role="status">No equipment is assigned to this laboratory yet. Ask your laboratory administrator to add equipment before submitting an issue report.</p>}
        {issueContext && <p className="la-form-note">{issueContext} will be included in the maintenance request description.</p>}
        {workspace.equipment.length > 0 && <div className="la-form-grid">
          <label>Equipment <select required value={issue.equipmentId} onChange={event => setIssue({ ...issue, equipmentId: event.target.value })}>
            <option value="">Select equipment</option>{workspace.equipment.map(item => <option key={item.id} value={item.id}>{item.assetCode} · {item.name} · {item.location}</option>)}
          </select></label>
          <label>Priority <select value={issue.priority} onChange={event => setIssue({ ...issue, priority: event.target.value })}>{['Low', 'Medium', 'High', 'Critical'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Issue photo <input type="file" accept={photoTypes} onChange={event => setIssue({ ...issue, photo: event.target.files?.[0] })} /></label>
          <label className="la-form-wide">Description <textarea required minLength={8} maxLength={2000} value={issue.description} onChange={event => setIssue({ ...issue, description: event.target.value })} /></label>
        </div>}
        <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => { setIssue(null); setIssueContext('') }}>{workspace.equipment.length ? 'Cancel' : 'Close'}</button>{workspace.equipment.length > 0 && <button className="la-button" disabled={controlsDisabled || !issue.equipmentId || issue.description.trim().length < 8}>Submit request</button>}</div>
      </form>}

      {stockRequest && <form className="la-card la-form" onSubmit={event => {
        event.preventDefault()
        runAction(() => labAssistantApi.stockRequest(stockRequest.id, { quantity: Number(stockRequest.quantity), reason: stockRequest.reason }),
          'Stock request submitted.', () => setStockRequest(null))
      }}>
        <h2>Request consumables</h2>
        {!workspace.stock.length && <p className="la-stock-request-empty" role="status">No consumable items are configured for this laboratory yet. Ask your laboratory administrator to add an item to inventory; you can submit a replenishment request once it appears here.</p>}
        {workspace.stock.length > 0 && <div className="la-form-grid">
          <label>Stock item <select required value={stockRequest.id} onChange={event => setStockRequest({ ...stockRequest, id: event.target.value })}><option value="">Select an item</option>
            {workspace.stock.map(item => <option key={item.id} value={item.id}>{item.item} · {roomName(item.classroomId)}</option>)}</select></label>
          <label>Quantity <input required type="number" min="1" max="100000" step="1" value={stockRequest.quantity} onChange={event => setStockRequest({ ...stockRequest, quantity: event.target.value })} /></label>
          <label className="la-form-wide">Reason <textarea required minLength={5} maxLength={1000} value={stockRequest.reason} onChange={event => setStockRequest({ ...stockRequest, reason: event.target.value })} /></label>
        </div>}
        <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setStockRequest(null)}>{workspace.stock.length ? 'Cancel' : 'Close'}</button>{workspace.stock.length > 0 && <button className="la-button" disabled={controlsDisabled || !stockRequest.id || !Number.isInteger(Number(stockRequest.quantity)) || Number(stockRequest.quantity) < 1 || Number(stockRequest.quantity) > 100000 || stockRequest.reason.trim().length < 5}>Submit request</button>}</div>
      </form>}

      {screen === 'my-laboratories' && <>
        <div className="la-laboratories-tabs" role="tablist" aria-label="Laboratories page views">
          <button type="button" role="tab" aria-selected={laboratoriesView === 'laboratories'} className={laboratoriesView === 'laboratories' ? 'is-active' : ''} onClick={() => setLaboratoriesView('laboratories')}><FiGrid aria-hidden="true" /> My Laboratories</button>
          <button type="button" role="tab" aria-selected={laboratoriesView === 'timetable'} className={laboratoriesView === 'timetable' ? 'is-active' : ''} onClick={() => setLaboratoriesView('timetable')}><FiCalendar aria-hidden="true" /> Timetable</button>
        </div>
        {laboratoriesView === 'laboratories' && <Records title={title} rows={displayRows(workspace.laboratories)}
          columns={[[ 'Laboratory', 'name' ], [ 'Block', 'block' ], [ 'Floor', 'floor' ], [ 'Room', 'room' ], [ 'Capacity', 'capacity' ], [ 'Availability', row => <Status value={row.availability} /> ]]}
          empty="No assigned laboratories match this view."
          action={row => <button type="button" className="la-text-button" onClick={() => setSelectedLab(row)}>View details</button>} />}
      </>}
      {timetable && (() => {
        const sessions = orderedSessions(displayRows(workspace.timetable).filter(row => (!labFilter || String(row.classroomId) === labFilter) && (!facultyFilter || row.faculty === facultyFilter)))
        const columns = [['Day', 'day'], ['Date', row => displayDate(row.date)], ['Session Time', 'time'], ['Subject', 'subject'], ['Batch', 'batch'], ['Faculty', 'faculty'], ['Laboratory', 'lab'], ['Students', 'students'], ['Status', row => <Status value={row.status || 'Scheduled'} />]]
        return weekly
          ? <div className="la-weekly-sessions">{weekdayNames.map(day => {
            const rows = sessions.filter(row => row.day === day)
            return <Records key={day} title={`${day}${rows[0]?.date ? ` · ${displayDate(rows[0].date)}` : ''}`} rows={rows} columns={columns} rowKey={sessionKey} empty="No sessions scheduled for this day." />
          })}</div>
          : <Records title={title} columns={columns} rowKey={sessionKey} rows={sessions} />
      })()}
      {screen === 'equipment-inventory' && <>
        <SummaryCards items={[
          ['Total Equipment', workspace.equipment.reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'blue'],
          ['Working Equipment', workspace.equipment.filter(item => /good|working/i.test(item.condition || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'green'],
          ['Damaged Equipment', workspace.equipment.filter(item => /damaged/i.test(item.condition || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'red'],
          ['Under Maintenance', workspace.equipment.filter(item => /maintenance|repair/i.test(item.condition || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'amber'],
          ['Available Equipment', workspace.equipment.filter(item => /available/i.test(item.availability || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'teal'],
        ]} />
        <p className="la-info-note" role="note">Equipment categories and edit or delete actions are not available from this workspace.</p>
        <Records title={title} rows={equipmentRows}
        columns={[[ 'Asset ID', 'assetCode' ], [ 'Equipment', 'name' ], [ 'Brand / model', row => [row.brand, row.model].filter(Boolean).join(' ') || '—' ],
          [ 'Serial no.', 'serial' ], [ 'Qty', 'quantity' ], [ 'Laboratory', 'location' ], [ 'Condition', row => <Status value={row.condition} /> ], [ 'Availability', row => <Status value={row.availability} /> ]]}
        empty={query || status ? 'No equipment records match your search or filters.' : 'No equipment records are available for your assigned laboratories.'} />
      </>}
      {screen === 'maintenance-requests' && <SummaryCards items={[
        ['Total requests', workspace.maintenance.length, 'blue'],
        ['Pending requests', workspace.maintenance.filter(row => /pending|submitted/i.test(row.status || '')).length, 'amber'],
        ['In progress', workspace.maintenance.filter(row => /progress|assigned|repair/i.test(row.status || '')).length, 'purple'],
        ['Completed', workspace.maintenance.filter(row => /resolved|completed/i.test(row.status || '')).length, 'green'],
      ]} />}
      {screen === 'maintenance-requests' && <Records title="Maintenance history" rows={displayRows(workspace.maintenance)}
        columns={[[ 'Request', 'id' ], [ 'Equipment', 'item' ], [ 'Laboratory', 'lab' ], [ 'Priority', row => <Status value={row.priority} /> ], [ 'Reported', row => displayDate(row.reported) ],
          [ 'Technician', 'technician' ], [ 'Status', statusCell ], [ 'Issue', 'description' ], [ 'Resolution', 'resolution' ]]}
        action={row => row.hasImage && <button type="button" className="la-text-button" disabled={busy} onClick={() => download('maintenance', row.id)}>Download photo</button>} />}
      {screen === 'stock-management' && <>
        <SummaryCards items={[
          ['Stock items', workspace.stock.length, 'blue'],
          ['Available stock', workspace.stock.reduce((sum, item) => sum + Number(item.available || 0), 0), 'green'],
          ['Low stock', workspace.stock.filter(item => Number(item.available) <= Number(item.minimum)).length, 'amber'],
          ['Pending requests', workspace.stockRequests.filter(row => /pending/i.test(row.status || '')).length, 'purple'],
        ]} />
        <Records title={title} rows={displayRows(workspace.stock)}
          columns={[[ 'Consumable', 'item' ], [ 'Laboratory', row => roomName(row.classroomId) ], [ 'Category', 'category' ], [ 'Available', 'available' ], [ 'Used', 'used' ], [ 'Minimum', 'minimum' ], [ 'Stock status', statusCell ]]}
          action={row => <button type="button" className="la-text-button" disabled={controlsDisabled || row.available < 1} onClick={() => runAction(() => labAssistantApi.stockUsage(row.id), `Recorded one unit of ${row.item} used.`)}>Record use</button>} />
        <p className="la-info-note" role="note">Usage is recorded through the stock API. The current backend provides aggregate used quantities but no transaction-history endpoint.</p>
        <Records title="Stock request history" rows={displayRows(workspace.stockRequests)}
          columns={[[ 'Request ID', 'id' ], [ 'Item', 'item' ], [ 'Quantity', 'quantity' ], [ 'Reason', 'reason' ], [ 'Requested', row => displayDate(row.requested) ], [ 'Status', statusCell ]]} />
        <p className="la-info-note" role="note">Stock request approval is not available in the current Lab Assistant API.</p>
      </>}

      {screen === 'practical-support' && <section className="la-practical-list">
        <SummaryCards items={[
          ['Scheduled sessions', workspace.timetable.length, 'blue'],
          ['Preparation templates', workspace.practicals.length, 'purple'],
          ['Ready', workspace.practicals.filter(row => row.status === 'Ready').length, 'green'],
          ['Completed', workspace.practicals.filter(row => row.status === 'Completed').length, 'teal'],
        ]} />
        {displayRows(workspace.timetable).length ? displayRows(workspace.timetable).map(session => {
          const key = sessionKey(session)
          const preparation = workspace.practicals.find(row => String(row.id) === String(session.id) && row.date === session.date)
          const checked = preparation?.checked || []
          const checklist = preparation?.checklist || []
          const materials = preparation?.materials || []
          const note = remarks[key] ?? preparation?.remarks ?? ''
          const complete = checklist.length > 0 && checklist.every(step => checked.includes(step))
          const statusLabel = !preparation ? 'Checklist unavailable'
            : preparation.status === 'Completed' ? 'Completed'
              : complete ? 'Ready'
                : preparation.status === 'Preparation Pending' ? 'Pending' : preparation.status
          return <article className="la-card la-practical" key={key}>
            <header><div><p className="la-eyebrow">{displayDate(session.date)} · {session.day} · {session.time} · {session.batch}</p><h2>{session.subject}</h2>
              <p>{session.faculty} · {session.lab || roomName(session.classroomId)} · Room {roomNumber(session.classroomId)}</p>
              <p>{session.students} students{preparation?.requiredSystems ? ` · ${preparation.requiredSystems} required systems` : ''}</p>
            </div><Status value={statusLabel} /></header>
            {preparation ? <>
              <div className="la-practical-body">
                <div><h3>Required materials</h3>{materials.length ? <ul>{materials.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p className="la-form-note">No materials are configured for this session.</p>}</div>
                <div><h3>Preparation checklist</h3>{checklist.length ? checklist.map((step, index) => <label className="la-check-row" key={`${step}-${index}`}>
                  <input type="checkbox" checked={checked.includes(step)} disabled={controlsDisabled} onChange={() => savePractical(preparation, checked.includes(step) ? checked.filter(item => item !== step) : [...checked, step])} />{step}
                </label>) : <p className="la-form-note">No checklist items are configured for this session.</p>}</div>
              </div>
              <label className="la-remarks">Session remarks <textarea maxLength={1000} value={note} disabled={controlsDisabled} onChange={event => setRemarks(current => ({ ...current, [key]: event.target.value }))} /></label>
              <div className="la-practical-actions">
                <button className="la-button la-button-secondary" type="button" disabled={controlsDisabled || note === (preparation.remarks || '')} onClick={() => savePractical(preparation, checked)}>Save remarks</button>
                <button className="la-button" type="button" disabled={controlsDisabled || !complete || preparation.status === 'Completed'} onClick={() => savePractical(preparation, checked, true)}>Complete preparation</button>
                <button className="la-button la-button-secondary" type="button" disabled={controlsDisabled || !workspace.equipment.length} onClick={() => {
                  setIssue({ ...initialIssue })
                  setIssueContext(`Practical preparation issue · ${session.subject} · ${session.batch} · ${session.date} ${session.time} · ${session.lab || roomName(session.classroomId)}`)
                }}>Report equipment issue</button>
              </div>
            </> : <p className="la-inline-empty">The timetable session is live, but no preparation template is configured for this laboratory and subject.</p>}
          </article>
        }) : <div className="la-card la-practical-empty"><h2>No practical sessions scheduled today</h2><p>The live timetable has no sessions for your assigned laboratories today.</p></div>}
      </section>}

      {screen === 'safety-inspection' && <>
        <SummaryCards items={[
          ['Inspections', recentInspections.length, 'blue'],
          ['Submitted for review', recentInspections.filter(row => /review/i.test(row.status || '')).length, 'purple'],
          ['Critical issues', recentInspections.filter(row => /critical/i.test(row.status || '')).length, 'red'],
          ['Assigned laboratories', workspace.laboratories.length, 'teal'],
        ]} />
        <p className="la-info-note" role="note">Inspections can be submitted and viewed for your assigned laboratories. The backend does not currently expose supervisor review or corrective-action update endpoints.</p>
        <form className="la-card la-records" onSubmit={submitInspection}>
          <header className="la-records-header"><div><h2>Laboratory safety checklist</h2><p>{displayDate(today)} · Inspector: {employee?.name || 'Signed-in staff member'}</p></div>
            <label className="la-filter">Laboratory <select required value={inspectionLab} onChange={event => { setInspectionLab(event.target.value); setInspectionDraft({}) }}>
              <option value="">Select laboratory</option>{workspace.laboratories.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select></label>
            <label className="la-filter">Inspection <select value={inspectionPeriod} onChange={event => setInspectionPeriod(event.target.value)}><option>Daily</option><option>Monthly</option></select></label>
            <button className="la-button" disabled={controlsDisabled || !checklist.length || checklist.some(item => !inspectionDraft[item.id]?.status)}>Submit inspection</button>
          </header>
          <div className="la-table-wrap"><table className="la-table"><thead><tr><th>Safety item</th><th>Area</th><th>Result</th><th>Observation</th><th>Last inspection</th></tr></thead>
            <tbody>{checklist.map(item => <tr key={item.id}><td>{item.item}</td><td>{item.area}</td><td>
              <select aria-label={`${item.item} result`} required value={inspectionDraft[item.id]?.status || ''} onChange={event => setInspectionDraft(current => ({ ...current, [item.id]: { ...current[item.id], status: event.target.value } }))}>
                <option value="">Choose result</option><option>Pass</option><option>Attention</option><option>Critical</option>
              </select></td><td><input aria-label={`${item.item} observation`} maxLength={1000} value={inspectionDraft[item.id]?.note || ''} onChange={event => setInspectionDraft(current => ({ ...current, [item.id]: { ...current[item.id], note: event.target.value } }))} /></td>
              <td>{displayDate(recentInspections.find(record => record.classroomId === item.classroomId)?.date)}</td></tr>)}</tbody>
          </table>
          {!checklist.length && <p className="la-inline-empty">{inspectionLab ? 'No safety checklist is configured for this laboratory.' : 'Select a laboratory to load its checklist.'}</p>}</div>
          <div className="la-evidence"><label>Photo evidence (optional) <input key={inspectionPhotoRevision} type="file" accept={photoTypes} onChange={event => setInspectionPhoto(event.target.files?.[0] || null)} /></label></div>
        </form>
        <Records title="Inspection history" rows={displayRows(recentInspections)}
          columns={[[ 'Inspection', 'id' ], [ 'Laboratory', row => roomName(row.classroomId) ], [ 'Date', row => displayDate(row.date) ], [ 'Type', 'period' ], [ 'Status', statusCell ], [ 'Items', 'items' ]]}
          action={row => <><button type="button" className="la-text-button" disabled={busy} onClick={() => runAction(() => labAssistantApi.inspectionDetails(row.id), '', setInspectionDetails)}>View results</button>
            {row.hasEvidence && <button type="button" className="la-text-button" disabled={busy} onClick={() => download('safety/inspections', row.id)}>Download evidence</button>}</>} />
      </>}

      {selectedLab && <dialog className="la-dialog" open><header><h2>{selectedLab.name}</h2><button className="la-icon-button" type="button" onClick={() => setSelectedLab(null)} aria-label="Close lab details">×</button></header>
        <dl><dt>Room</dt><dd>{selectedLab.room}</dd><dt>Block</dt><dd>{selectedLab.block || '—'}</dd><dt>Floor</dt><dd>{selectedLab.floor || '—'}</dd><dt>Capacity</dt><dd>{selectedLab.capacity ?? '—'}</dd><dt>Availability</dt><dd><Status value={selectedLab.availability} /></dd></dl>
      </dialog>}
      {inspectionDetails && <dialog className="la-dialog" open><header><h2>Inspection {inspectionDetails.id}</h2><button className="la-icon-button" type="button" onClick={() => setInspectionDetails(null)} aria-label="Close inspection results">×</button></header>
        <dl>{inspectionDetails.results.map(result => <div key={result.itemId}><dt>{workspace.safety.find(item => item.id === result.itemId)?.item || `Item ${result.itemId}`}</dt><dd><Status value={result.status} /> {result.note}</dd></div>)}</dl>
      </dialog>}
    </>}
  </div>
}
