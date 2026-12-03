import { useEffect, useMemo, useState } from 'react'
import { FiAlertCircle, FiArrowRight, FiCalendar, FiCheckCircle, FiPackage, FiTool, FiGrid, FiPlus, FiSearch } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import { getAuthStorage } from '../../auth/auth.js'
import { backendTimetableService } from '../../services/backendTimetableService.js'
import { useLabAssistantDemo } from './labAssistantDemoStore.js'
import StaffDashboardData from './StaffDashboardData.jsx'
import './lab-assistant-portal.css'
import './lab-assistant-workflows.css'

const PANELS = {
  'my-laboratories': { eyebrow: 'FACILITIES', title: 'My Laboratories', description: 'Assigned laboratory details and current availability.' },
  'lab-timetable': { eyebrow: 'SCHEDULE', title: 'Lab Timetable', description: 'Daily and weekly practical sessions for your laboratories.' },
  'equipment-inventory': { eyebrow: 'ASSET REGISTER', title: 'Equipment & Inventory', description: 'Equipment IDs, quantities, location, condition and availability.' },
  'maintenance-requests': { eyebrow: 'SERVICE DESK', title: 'Maintenance Requests', description: 'Report damaged equipment and track maintenance progress.' },
  'stock-management': { eyebrow: 'CONSUMABLES', title: 'Stock Management', description: 'Track usage, low stock and replenishment requests.' },
  'practical-support': { eyebrow: 'SESSION READINESS', title: 'Practical Session Support', description: 'Prepare equipment and record practical session readiness.' },
  'safety-inspection': { eyebrow: 'COMPLIANCE', title: 'Safety Inspection', description: 'Review safety controls and record inspection observations.' },
}

const SHORTCUTS = [
  ['my-laboratories', 'Assigned laboratories', FiGrid], ['lab-timetable', "Today's timetable", FiCalendar],
  ['equipment-inventory', 'Equipment status', FiTool], ['stock-management', 'Low stock alerts', FiPackage],
]

const nextId = (prefix, rows) => `${prefix}-${String(Math.max(0, ...rows.map(row => Number(String(row.id).match(/\d+$/)?.[0]) || 0)) + 1).padStart(3, '0')}`
const todayLabel = () => new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const todayWeekday = () => new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' })
const collegeDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  return `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`
}
const collegeTimeMinutes = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  return Number(parts.find(part => part.type === 'hour')?.value || 0) * 60 + Number(parts.find(part => part.type === 'minute')?.value || 0)
}
const sessionStatus = (session, now = collegeTimeMinutes()) => {
  const start = timeToMinutes(session.startTime)
  const end = timeToMinutes(session.endTime)
  if (start == null || end == null) return 'Upcoming'
  if (now < start) return 'Upcoming'
  if (now < end) return 'Ongoing'
  return 'Completed'
}
const timeToMinutes = value => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || '').trim())
  return match && Number(match[1]) < 24 && Number(match[2]) < 60 ? Number(match[1]) * 60 + Number(match[2]) : null
}
const responseRows = response => {
  if (Array.isArray(response)) return response
  for (const value of [response?.occurrences, response?.items, response?.data]) if (Array.isArray(value)) return value
  throw new Error('The timetable API returned an unsupported response format.')
}
const normalizeTodaySession = row => {
  const startTime = row.startTime ?? row.timetableSlot?.startTime ?? ''
  const endTime = row.endTime ?? row.timetableSlot?.endTime ?? ''
  if (String(row.entryType || '').toUpperCase() !== 'PRACTICAL' || timeToMinutes(startTime) == null || timeToMinutes(endTime) == null) return null
  return {
    id: row.timetableEntryId ?? row.id ?? `${startTime}-${row.subjectId ?? 'session'}`,
    subject: row.subjectName || (row.subjectId ? `Subject ${row.subjectId}` : 'Subject not provided'),
    lab: row.classroom || 'Laboratory not provided',
    department: 'Not provided by timetable API',
    faculty: row.facultyName || (row.facultyId ? `Faculty ${row.facultyId}` : 'Faculty not provided'),
    batch: [row.sectionName || (row.sectionId ? `Section ${row.sectionId}` : ''), row.academicYearId ? `Academic year ID ${row.academicYearId}` : ''].filter(Boolean).join(' · ') || 'Batch / year not provided',
    startTime,
    endTime,
  }
}
const timeLabel = value => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || '').trim())
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : value
}
const countEquipment = rows => rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0)

function DemoBanner({ dashboard = false }) {
  return <div className="la-demo" role="note"><strong>Sample data · Demo only</strong><span>{dashboard ? 'Laboratory, equipment, stock and activity examples are stored in this browser. The timetable card loads live backend sessions when available and labels any fallback demo records.' : 'These example records are stored in this browser and are not live college data. They are not submitted to the backend.'}</span></div>
}

function MissingData({ items }) {
  return <div className="la-missing" role="status"><FiAlertCircle aria-hidden="true" /><div><strong>Backend integration unavailable</strong>{items.map(item => <p key={item}>{item}</p>)}</div></div>
}

function SearchFilter({ query, setQuery, status, setStatus, statuses = [] }) {
  return <div className="la-toolbar"><label className="la-search"><FiSearch /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search records..." aria-label="Search records" /></label>{statuses.length > 0 && <label className="la-filter">Status <select value={status} onChange={event => setStatus(event.target.value)}><option>All</option>{statuses.map(item => <option key={item}>{item}</option>)}</select></label>}</div>
}

function Status({ value }) {
  return <span className={`la-status ${String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

function FeatureScreen({ screen, employee }) {
  const panel = PANELS[screen]
  const { data, update } = useLabAssistantDemo(employee)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedLab, setSelectedLab] = useState(null)
  const [toast, setToast] = useState('')
  const [issueForm, setIssueForm] = useState({ equipmentId: '', lab: '', description: '', priority: 'Medium', image: '' })
  const [stockForm, setStockForm] = useState({ item: '', quantity: '', reason: '' })
  const [showIssue, setShowIssue] = useState(false)
  const [showStockRequest, setShowStockRequest] = useState(false)
  const [day, setDay] = useState(todayWeekday)
  const [labFilter, setLabFilter] = useState('All laboratories')
  const [facultyFilter, setFacultyFilter] = useState('All faculty')
  const [weekView, setWeekView] = useState(false)
  const [safetySubmitted, setSafetySubmitted] = useState(false)
  const [inspectionPeriod, setInspectionPeriod] = useState('Daily')
  const [safetyEvidence, setSafetyEvidence] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 5

  const notify = message => { setToast(message); window.setTimeout(() => setToast(''), 3000) }
  const sourceRows = data[screen === 'my-laboratories' ? 'laboratories' : screen === 'lab-timetable' ? 'timetable' : screen === 'equipment-inventory' ? 'equipment' : screen === 'maintenance-requests' ? 'maintenance' : screen === 'stock-management' ? 'stock' : screen === 'practical-support' ? 'practicals' : 'safety'] || []
  const rows = useMemo(() => sourceRows.filter(row => {
    const text = Object.values(row).flat().join(' ').toLowerCase()
    const status = row.status || row.availability || ''
    return text.includes(query.trim().toLowerCase()) && (statusFilter === 'All' || status === statusFilter)
      && (screen !== 'lab-timetable' || ((day === 'All days' || row.day === day) && (labFilter === 'All laboratories' || row.lab === labFilter) && (facultyFilter === 'All faculty' || row.faculty === facultyFilter)))
  }), [sourceRows, query, statusFilter, screen, day, labFilter, facultyFilter])
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize)
  useEffect(() => { setPage(1) }, [query, statusFilter, day, labFilter, facultyFilter, screen])

  const submitMaintenance = event => {
    event.preventDefault()
    if (!issueForm.equipmentId || !issueForm.lab || issueForm.description.trim().length < 8) return
    update(current => {
      const equipment = current.equipment.find(item => item.id === issueForm.equipmentId)
      const request = { id: nextId('MT-2026', current.maintenance), item: `${equipment?.name || 'Equipment'} ${issueForm.equipmentId}`, equipmentId: issueForm.equipmentId, lab: issueForm.lab, priority: issueForm.priority, reported: todayLabel(), reportedBy: getAuthStorage()?.getItem('btech-user-name') || 'Ravi Kumar', technician: 'Pending assignment', status: 'Pending', description: issueForm.description.trim(), image: issueForm.image, resolution: '' }
      return { ...current, maintenance: [request, ...current.maintenance], equipment: current.equipment.map(item => item.id === issueForm.equipmentId ? { ...item, condition: 'Needs Repair', availability: 'Unavailable' } : item), recentActivity: [`${request.id} reported for ${request.item}`, ...(current.recentActivity || [])] }
    })
    setIssueForm({ equipmentId: '', lab: '', description: '', priority: 'Medium', image: '' }); setShowIssue(false); notify('Sample maintenance request added. It has not been sent to the backend.')
  }

  const submitStockRequest = event => {
    event.preventDefault()
    const quantity = Number(stockForm.quantity)
    if (!stockForm.item || !Number.isInteger(quantity) || quantity < 1 || stockForm.reason.trim().length < 5) return
    update(current => {
      const requests = current.stockRequests || []
      const request = { id: nextId('SR-2026', requests), item: stockForm.item, quantity, reason: stockForm.reason.trim(), requested: todayLabel(), status: 'Pending review' }
      return { ...current, stockRequests: [request, ...requests], recentActivity: [`Stock request ${request.id} submitted for ${request.item}`, ...(current.recentActivity || [])] }
    })
    setStockForm({ item: '', quantity: '', reason: '' }); setShowStockRequest(false); notify('Sample stock request saved in this browser only.')
  }

  const recordStockUse = itemName => update(current => ({ ...current, stock: current.stock.map(item => item.item === itemName && item.available > 0 ? { ...item, available: item.available - 1, used: item.used + 1, status: item.available - 1 <= item.minimum ? 'Low Stock' : 'In Stock' } : item), recentActivity: [`One unit of ${itemName} recorded as used`, ...(current.recentActivity || [])] }))

  const togglePracticalStep = (practicalIndex, step) => update(current => ({ ...current, practicals: current.practicals.map((item, index) => {
    if (index !== practicalIndex) return item
    const checked = item.checked || []
    const next = checked.includes(step) ? checked.filter(value => value !== step) : [...checked, step]
    return { ...item, checked: next, status: next.length === item.checklist.length ? 'Ready' : next.length ? 'In Preparation' : 'Preparation Pending' }
  }) }))

  const submitInspection = () => {
    update(current => ({ ...current, safetyHistory: [{ id: nextId('SI-2026', current.safetyHistory || []), date: todayLabel(), period: inspectionPeriod, inspector: getAuthStorage()?.getItem('btech-user-name') || 'Ravi Kumar', status: current.safety.some(item => item.status === 'Critical') ? 'Critical issue escalated' : 'Submitted for supervisor review', evidence: safetyEvidence, items: current.safety.length }, ...(current.safetyHistory || [])], recentActivity: ['Safety inspection submitted for supervisor review', ...(current.recentActivity || [])] }))
    setSafetySubmitted(true); notify('Demo inspection saved in this browser and marked for supervisor review.')
  }

  const tableConfig = {
    'my-laboratories': [['id', 'Lab ID'], ['name', 'Laboratory'], ['building', 'Building'], ['block', 'Block'], ['floor', 'Floor'], ['room', 'Room'], ['capacity', 'Capacity'], ['faculty', 'Assigned faculty'], ['availability', 'Availability']],
    'lab-timetable': [['day', 'Day'], ['time', 'Session'], ['subject', 'Subject'], ['batch', 'Batch'], ['faculty', 'Faculty'], ['lab', 'Laboratory'], ['students', 'Students'], ['status', 'Status']],
    'equipment-inventory': [['id', 'Asset ID'], ['name', 'Equipment'], ['brand', 'Brand / model'], ['serial', 'Serial no.'], ['quantity', 'Qty'], ['location', 'Laboratory'], ['condition', 'Condition'], ['availability', 'Availability']],
    'maintenance-requests': [['id', 'Request'], ['item', 'Equipment'], ['lab', 'Laboratory'], ['priority', 'Priority'], ['reported', 'Reported'], ['technician', 'Technician'], ['status', 'Status'], ['description', 'Issue']],
    'stock-management': [['item', 'Consumable'], ['category', 'Category'], ['available', 'Available'], ['used', 'Used'], ['minimum', 'Minimum'], ['status', 'Stock status']],
  }
  const statuses = screen === 'my-laboratories' ? ['Available', 'In Use', 'Unavailable'] : screen === 'equipment-inventory' ? ['Available', 'Unavailable'] : screen === 'maintenance-requests' ? ['Pending', 'Assigned', 'In Progress', 'Resolved', 'Rejected'] : screen === 'stock-management' ? ['In Stock', 'Low Stock'] : []

  return <div className="la-page">
    <header className="la-heading"><div><p className="la-eyebrow">{employee?.department || 'LABORATORY'} / {panel.eyebrow}</p><h1>{panel.title}</h1><p>{panel.description}</p></div>{['maintenance-requests', 'equipment-inventory'].includes(screen) && <button className="la-button" type="button" onClick={() => setShowIssue(value => !value)}><FiPlus /> Report issue</button>}{screen === 'stock-management' && <button className="la-button" type="button" onClick={() => setShowStockRequest(value => !value)}><FiPlus /> Request stock</button>}</header>
    <DemoBanner />

    {['maintenance-requests', 'equipment-inventory'].includes(screen) && showIssue && <form className="la-card la-form" onSubmit={submitMaintenance}><h2>Report equipment issue</h2><div className="la-form-grid"><label>Equipment<select required value={issueForm.equipmentId} onChange={event => { const item = data.equipment.find(row => row.id === event.target.value); const assignedLab = data.laboratories.some(lab => lab.name === item?.location) ? item.location : ''; setIssueForm(value => ({ ...value, equipmentId: event.target.value, lab: assignedLab || value.lab })) }}><option value="">Select equipment</option>{data.equipment.map(item => <option key={item.id} value={item.id}>{item.id} · {item.name}</option>)}</select></label><label>Laboratory<select required value={data.laboratories.some(lab => lab.name === issueForm.lab) ? issueForm.lab : ''} onChange={event => setIssueForm(value => ({ ...value, lab: event.target.value }))}><option value="">Select lab</option>{data.laboratories.map(item => <option key={item.id}>{item.name}</option>)}</select></label><label>Priority<select value={issueForm.priority} onChange={event => setIssueForm(value => ({ ...value, priority: event.target.value }))}>{['Low', 'Medium', 'High', 'Critical'].map(item => <option key={item}>{item}</option>)}</select></label><label>Issue photo<input type="file" accept="image/*" onChange={event => setIssueForm(value => ({ ...value, image: event.target.files?.[0]?.name || '' }))} /></label><label className="la-form-wide">Description<textarea required minLength={8} value={issueForm.description} onChange={event => setIssueForm(value => ({ ...value, description: event.target.value }))} placeholder="Describe the fault and any steps already tried." /></label></div><div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setShowIssue(false)}>Cancel</button><button className="la-button" type="submit">Save demo request</button></div><p className="la-form-note">This creates a local demo record. Image content and request are not uploaded.</p></form>}

    {screen === 'stock-management' && showStockRequest && <form className="la-card la-form" onSubmit={submitStockRequest}><h2>Request consumables</h2><div className="la-form-grid"><label>Stock item<select required value={stockForm.item} onChange={event => setStockForm(value => ({ ...value, item: event.target.value }))}><option value="">Select an item</option>{data.stock.map(item => <option key={item.item}>{item.item}</option>)}</select></label><label>Request quantity<input required type="number" min="1" step="1" value={stockForm.quantity} onChange={event => setStockForm(value => ({ ...value, quantity: event.target.value }))} /></label><label className="la-form-wide">Reason<textarea required minLength={5} value={stockForm.reason} onChange={event => setStockForm(value => ({ ...value, reason: event.target.value }))} placeholder="Why is this stock required?" /></label></div><div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setShowStockRequest(false)}>Cancel</button><button className="la-button" type="submit">Save demo request</button></div><p className="la-form-note">This request stays in this browser; it is not routed for approval or stock issue.</p></form>}

    {screen === 'lab-timetable' && <><SearchFilter query={query} setQuery={setQuery} status={statusFilter} setStatus={setStatusFilter} /><div className="la-toolbar la-timetable-filters"><label>View <select value={weekView ? 'Weekly' : 'Daily'} onChange={event => { const weekly = event.target.value === 'Weekly'; setWeekView(weekly); setDay(weekly ? 'All days' : todayWeekday()) }}><option>Daily</option><option>Weekly</option></select></label><label>Day <select value={day} onChange={event => setDay(event.target.value)}><option>All days</option>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(item => <option key={item}>{item}</option>)}</select></label><label>Laboratory <select value={labFilter} onChange={event => setLabFilter(event.target.value)}><option>All laboratories</option>{data.laboratories.map(item => <option key={item.id}>{item.name}</option>)}</select></label><label>Faculty <select value={facultyFilter} onChange={event => setFacultyFilter(event.target.value)}><option>All faculty</option>{[...new Set(data.timetable.map(item => item.faculty))].map(item => <option key={item}>{item}</option>)}</select></label><span className="la-view-note">{weekView ? 'Weekly sample schedule' : `${day} sample schedule`}</span></div></>}

    {screen === 'my-laboratories' && <SearchFilter query={query} setQuery={setQuery} status={statusFilter} setStatus={setStatusFilter} statuses={statuses} />}
    {['equipment-inventory', 'maintenance-requests', 'stock-management'].includes(screen) && <SearchFilter query={query} setQuery={setQuery} status={statusFilter} setStatus={setStatusFilter} statuses={statuses} />}

    {tableConfig[screen] && <section className="la-card la-records"><header className="la-records-header"><div><h2>{panel.title}</h2><p>{rows.length} sample records</p></div><span className="la-record-count">{rows.length} records</span></header><div className="la-table-wrap"><table className="la-table"><thead><tr>{tableConfig[screen].map(([key, label]) => <th key={key}>{label}</th>)}{['equipment-inventory', 'stock-management', 'my-laboratories'].includes(screen) && <th>Actions</th>}</tr></thead><tbody>{visibleRows.map((row, index) => <tr key={row.id || row.item || `${screen}-${index}`}>{tableConfig[screen].map(([key]) => <td key={key}>{key === 'status' || key === 'availability' || key === 'condition' || key === 'priority' ? <Status value={row[key]} /> : key === 'brand' ? `${row.brand} ${row.model}` : key === 'description' ? <span className="la-description">{row[key]}</span> : row[key]}</td>)}{screen === 'my-laboratories' && <td><button className="la-text-button" type="button" onClick={() => setSelectedLab(row)}>View details</button></td>}{screen === 'equipment-inventory' && <td><button className="la-text-button" type="button" onClick={() => { const lab = data.laboratories.some(item => item.name === row.location) ? row.location : ''; setIssueForm(value => ({ ...value, equipmentId: row.id, lab })); setShowIssue(true) }}>Report damage</button></td>}{screen === 'stock-management' && <td><button className="la-text-button" type="button" disabled={row.available < 1} onClick={() => { recordStockUse(row.item); notify(`Recorded one ${row.item} used in sample data.`) }}>Record use</button></td>}</tr>)}</tbody></table>{rows.length === 0 && <p className="la-inline-empty">No sample records match these filters.</p>}</div>{pageCount > 1 && <div className="la-pagination"><span>Page {page} of {pageCount}</span><div><button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button type="button" disabled={page >= pageCount} onClick={() => setPage(value => value + 1)}>Next</button></div></div>}<details className="la-api-note"><summary>Backend integration status</summary><MissingData items={screen === 'my-laboratories' ? ['A staff-scoped laboratory assignment endpoint is not available; existing rooms data is college-wide.'] : screen === 'lab-timetable' ? ['Timetable entries do not expose a lab-assistant assignment scope.'] : screen === 'equipment-inventory' ? ['No equipment register API is implemented.'] : screen === 'maintenance-requests' ? ['No maintenance request API or image upload workflow is implemented.'] : ['No consumables, stock transaction or request API is implemented.']} /></details></section>}

    {screen === 'maintenance-requests' && <section className="la-card la-records"><header className="la-records-header"><div><h2>Maintenance history</h2><p>Sample repair tracking</p></div></header><div className="la-table-wrap"><table className="la-table"><thead><tr><th>Request ID</th><th>Reported</th><th>Equipment</th><th>Assigned technician</th><th>Status</th><th>Resolution</th></tr></thead><tbody>{rows.map(item => <tr key={item.id}><td>{item.id}</td><td>{item.reported}</td><td>{item.item}</td><td>{item.technician || 'Pending assignment'}</td><td><Status value={item.status} /></td><td>{item.resolution || 'Awaiting update'}</td></tr>)}</tbody></table></div></section>}
    {screen === 'stock-management' && <section className="la-card la-records"><header className="la-records-header"><div><h2>Stock request history</h2><p>Local demo requests</p></div></header><div className="la-table-wrap"><table className="la-table"><thead><tr><th>Request ID</th><th>Item</th><th>Quantity</th><th>Reason</th><th>Requested</th><th>Status</th></tr></thead><tbody>{(data.stockRequests || []).map(item => <tr key={item.id}><td>{item.id}</td><td>{item.item}</td><td>{item.quantity}</td><td>{item.reason}</td><td>{item.requested}</td><td><Status value={item.status} /></td></tr>)}</tbody></table>{!data.stockRequests?.length && <p className="la-inline-empty">No demo stock requests yet.</p>}</div></section>}

    {screen === 'practical-support' && <section className="la-practical-list">{data.practicals.map((session, sessionIndex) => <article className="la-card la-practical" key={`${session.subject}-${session.batch}`}><header><div><p className="la-eyebrow">{session.time} · {session.batch}</p><h2>{session.subject}</h2><p>{session.faculty} · {session.lab} · {session.students} students · {session.requiredSystems} systems</p></div><Status value={session.status} /></header><div className="la-practical-body"><div><h3>Required materials</h3><ul>{session.materials.map(item => <li key={item}>{item}</li>)}</ul></div><div><h3>Preparation checklist</h3>{session.checklist.map(step => <label className="la-check-row" key={step}><input type="checkbox" checked={(session.checked || []).includes(step)} onChange={() => togglePracticalStep(sessionIndex, step)} />{step}</label>)}</div></div><label className="la-remarks">Session remarks<textarea value={session.remarks || ''} onChange={event => update(current => ({ ...current, practicals: current.practicals.map((item, index) => index === sessionIndex ? { ...item, remarks: event.target.value } : item) }))} placeholder="Record setup notes or equipment issues" /></label><button className="la-button la-button-secondary" type="button" disabled={(session.checked || []).length < session.checklist.length} onClick={() => { update(current => ({ ...current, practicals: current.practicals.map((item, index) => index === sessionIndex ? { ...item, status: 'Completed' } : item), recentActivity: [`${session.subject} preparation marked complete`, ...(current.recentActivity || [])] })); notify('Practical preparation completed in sample data.') }}>Mark preparation complete</button></article>)}</section>}

    {screen === 'safety-inspection' && <><section className="la-card la-records"><header className="la-records-header"><div><h2>Programming Lab checklist</h2><p>Inspection date: {todayLabel()} · Inspector: Ravi Kumar</p></div><label className="la-filter">Inspection <select value={inspectionPeriod} onChange={event => setInspectionPeriod(event.target.value)}><option>Daily</option><option>Monthly</option></select></label><button className="la-button" type="button" onClick={submitInspection}>Submit demo inspection</button></header><div className="la-table-wrap"><table className="la-table"><thead><tr><th>Safety item</th><th>Area</th><th>Result</th><th>Observation</th><th>Last checked</th></tr></thead><tbody>{data.safety.map((item, index) => <tr key={item.item}><td>{item.item}</td><td>{item.area}</td><td><select aria-label={`${item.item} status`} value={item.status} onChange={event => update(current => ({ ...current, safety: current.safety.map((row, rowIndex) => rowIndex === index ? { ...row, status: event.target.value } : row) }))}><option>Pass</option><option>Attention</option><option>Critical</option></select></td><td><input aria-label={`${item.item} observation`} value={item.note} onChange={event => update(current => ({ ...current, safety: current.safety.map((row, rowIndex) => rowIndex === index ? { ...row, note: event.target.value } : row) }))} /></td><td>{item.checked}</td></tr>)}</tbody></table></div><div className="la-evidence"><label>Photo evidence (optional)<input type="file" accept="image/*" onChange={event => setSafetyEvidence(event.target.files?.[0]?.name || '')} /></label>{safetyEvidence && <span>{safetyEvidence}</span>}</div>{data.safety.some(item => item.status === 'Critical') && <div className="la-critical" role="alert"><FiAlertCircle /> Critical safety item recorded. Escalate this issue to the supervisor immediately.</div>}{safetySubmitted && <p className="la-success" role="status">Demo inspection submitted for supervisor review.</p>}<details className="la-api-note"><summary>Backend integration status</summary><MissingData items={['Safety inspection records, photo evidence and supervisor review APIs are not available.']} /></details></section><section className="la-card la-records"><header className="la-records-header"><div><h2>Inspection history</h2><p>Sample local submission log</p></div></header><div className="la-table-wrap"><table className="la-table"><thead><tr><th>Inspection</th><th>Date</th><th>Type</th><th>Inspector</th><th>Status</th><th>Evidence</th></tr></thead><tbody>{(data.safetyHistory || []).map(item => <tr key={item.id}><td>{item.id}</td><td>{item.date}</td><td>{item.period}</td><td>{item.inspector}</td><td><Status value={item.status} /></td><td>{item.evidence || 'None'}</td></tr>)}</tbody></table>{!data.safetyHistory?.length && <p className="la-inline-empty">No inspection has been submitted in this browser demo.</p>}</div></section></>}

    {screen === 'my-laboratories' && selectedLab && <dialog className="la-dialog" open><header><div><p className="la-eyebrow">{selectedLab.id}</p><h2>{selectedLab.name}</h2></div><button className="la-icon-button" type="button" onClick={() => setSelectedLab(null)} aria-label="Close lab details">×</button></header><dl><dt>Building and block</dt><dd>{selectedLab.building} · {selectedLab.block} · {selectedLab.floor} · Room {selectedLab.room}</dd><dt>Capacity</dt><dd>{selectedLab.capacity} students</dd><dt>Assigned faculty</dt><dd>{selectedLab.faculty}</dd><dt>Lab in-charge</dt><dd>{selectedLab.inCharge}</dd><dt>Equipment</dt><dd>{selectedLab.equipment} assets</dd><dt>Availability</dt><dd><Status value={selectedLab.availability} /></dd><dt>Description</dt><dd>{selectedLab.description}</dd></dl></dialog>}
    {toast && <div className="la-toast" role="status">{toast}</div>}
  </div>
}

function Dashboard({ employee }) {
  const name = employee?.name || getAuthStorage()?.getItem('btech-user-name')?.trim() || 'Staff member'
  const weekday = todayWeekday()
  const department = employee?.department || 'your department'
  const { data } = useLabAssistantDemo(employee)
  const [timetable, setTimetable] = useState({ loading: true, source: 'live', sessions: [] })
  const [, setClock] = useState(0)
  useEffect(() => {
    let active = true
    const date = collegeDate()
    setTimetable({ loading: true, source: 'live', sessions: [] })
    backendTimetableService.occurrences({ date }).then(response => {
      const sessions = responseRows(response).map(normalizeTodaySession).filter(Boolean)
        .sort((left, right) => timeToMinutes(left.startTime) - timeToMinutes(right.startTime))
      if (active) setTimetable({ loading: false, source: 'live', sessions })
    }).catch(() => {
      const demoSessions = data.timetable.filter(item => item.day === weekday).map((item, index) => {
        const [startTime = '', endTime = ''] = String(item.time || '').split('-')
        return { id: `demo-${date}-${index}-${item.batch}`, subject: item.subject, lab: item.lab, department: employee?.department || 'Laboratory', faculty: item.faculty, batch: item.batch, startTime, endTime }
      }).filter(item => timeToMinutes(item.startTime) != null && timeToMinutes(item.endTime) != null)
        .sort((left, right) => timeToMinutes(left.startTime) - timeToMinutes(right.startTime))
      if (active) setTimetable({ loading: false, source: 'demo', sessions: demoSessions })
    })
    return () => { active = false }
  }, [employee?.department, weekday, data.timetable])
  useEffect(() => {
    const timer = window.setInterval(() => setClock(value => value + 1), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const totalEquipment = countEquipment(data.equipment)
  const availableEquipment = countEquipment(data.equipment.filter(item => item.availability === 'Available'))
  const lowStock = data.stock.filter(item => item.available <= item.minimum)
  const metrics = [
    ['Assigned laboratories', FiGrid, data.laboratories.length], ['Today\'s practicals', FiCalendar, timetable.sessions.length], ['Total equipment', FiTool, totalEquipment], ['Working equipment', FiCheckCircle, availableEquipment], ['Pending maintenance', FiAlertCircle, data.maintenance.filter(item => !['Resolved', 'Rejected'].includes(item.status)).length], ['Low stock items', FiPackage, lowStock.length],
  ]
  const activity = [...(data.recentActivity || []), `${data.maintenance[0]?.id || 'Maintenance'}: ${data.maintenance[0]?.status || 'No recent request'}`, `${lowStock.length} consumables are at or below minimum level`].slice(0, 4)
  return <div className="la-page"><header className="la-heading"><div><p className="la-eyebrow">DIGITAL CAMPUS / {employee?.department || 'LABORATORY'} OPERATIONS</p><h1>Good day, {name}</h1><p>Review your laboratory assignments, practical schedule, equipment and safety activity.</p></div><Link className="la-button" to="/staff-portal/my-laboratories">My laboratories <FiArrowRight /></Link></header><StaffDashboardData /><DemoBanner dashboard />
    <section className="la-metrics" aria-label="Laboratory overview metrics">{metrics.map(([label, Icon, value]) => <article className="la-metric" key={label}><span><Icon /></span><p>{label}</p><strong>{value}</strong><small>{label === "Today's practicals" ? timetable.source === 'demo' ? 'Demo data' : 'Live timetable' : 'Sample data'}</small></article>)}</section>
    <div className="la-dashboard-grid">
      <section className="la-card"><header><div><h2>Today's laboratory timetable</h2><p>{collegeDate()} · {timetable.source === 'demo' ? 'Demo timetable' : 'Today’s practical sessions'}</p></div><Link to="/staff-portal/lab-timetable">View all <FiArrowRight /></Link></header><div className="la-today-list">{timetable.loading ? <p className="la-inline-empty" role="status">Loading today’s practical sessions…</p> : timetable.sessions.length ? timetable.sessions.slice(0, 6).map(session => <article key={session.id}><time>{timeLabel(session.startTime)} – {timeLabel(session.endTime)}</time><div><strong>{session.subject}</strong><span>Laboratory: {session.lab} · Department: {session.department} · Faculty: {session.faculty} · Batch / year: {session.batch}</span></div><Status value={sessionStatus(session)} /></article>) : <p className="la-inline-empty">No practical sessions are scheduled for today.</p>}</div>{timetable.source === 'demo' && !timetable.loading && <small className="la-timetable-demo-label">Demo data · Not live college data</small>}</section>
      <section className="la-card"><header><div><h2>Assigned laboratories</h2><p>Capacity and current availability</p></div><Link to="/staff-portal/my-laboratories">View all <FiArrowRight /></Link></header><div className="la-lab-summary">{data.laboratories.map(lab => <div key={lab.id}><span><strong>{lab.name}</strong><small>{lab.block} · {lab.capacity} seats · {lab.faculty}</small></span><Status value={lab.availability} /></div>)}{!data.laboratories.length && <p className="la-inline-empty">No laboratories are assigned to this employee yet.</p>}</div></section>
      <section className="la-card"><header><div><h2>Recent maintenance</h2><p>Current repair requests</p></div><Link to="/staff-portal/maintenance-requests">View all <FiArrowRight /></Link></header><div className="la-lab-summary">{data.maintenance.slice(0, 3).map(item => <div key={item.id}><span><strong>{item.id} · {item.item}</strong><small>{item.lab} · Priority {item.priority}</small></span><Status value={item.status} /></div>)}</div></section>
      <section className="la-card"><header><div><h2>Low-stock alerts</h2><p>Items at or below minimum</p></div><Link to="/staff-portal/stock-management">Manage stock <FiArrowRight /></Link></header><div className="la-lab-summary">{lowStock.map(item => <div key={item.item}><span><strong>{item.item}</strong><small>{item.available} {item.unit} available · Minimum {item.minimum}</small></span><Status value="Low Stock" /></div>)}{!lowStock.length && <p className="la-inline-empty">No low stock items.</p>}</div></section>
      <section className="la-card"><header><div><h2>Session readiness</h2><p>Preparation status updates from Practical Support</p></div><Link to="/staff-portal/practical-support">Open checklist <FiArrowRight /></Link></header><div className="la-lab-summary">{data.practicals.map(item => <div key={item.subject}><span><strong>{item.subject} · {item.batch}</strong><small>{(item.checked || []).length} of {item.checklist.length} preparation tasks complete</small></span><Status value={item.status} /></div>)}</div></section>
      <section className="la-card"><header><div><h2>Safety reminders</h2><p>Items requiring attention</p></div><Link to="/staff-portal/safety-inspection">Open checklist <FiArrowRight /></Link></header><div className="la-lab-summary">{data.safety.filter(item => item.status !== 'Pass').map(item => <div key={item.item}><span><strong>{item.item} · {item.area}</strong><small>{item.note}</small></span><Status value={item.status} /></div>)}{!data.safety.some(item => item.status !== 'Pass') && <p className="la-inline-empty">No safety items currently need attention.</p>}</div></section>
      <section className="la-card"><header><div><h2>Recent laboratory activity</h2><p>Updates from your demo workspace</p></div></header><div className="la-activity-list">{activity.map((item, index) => <p key={`${item}-${index}`}><FiTool /> {item}<time>Demo</time></p>)}</div></section>
      <section className="la-card"><header><div><h2>Important notices</h2><p>Staff announcements and reminders</p></div><Link to="/staff-portal/notices">View notices <FiArrowRight /></Link></header><div className="la-activity-list"><p><FiCalendar /> {department} laboratory maintenance and availability updates <time>Important</time></p><p><FiCheckCircle /> Complete the monthly equipment inspection by 5 Dec <time>Reminder</time></p><p><FiAlertCircle /> Prepare assigned laboratories for practical examinations <time>Announcement</time></p></div></section>
      <section className="la-shortcuts la-card"><h2>Workspace</h2>{SHORTCUTS.map(([key, label, Icon]) => <Link key={key} to={`/staff-portal/${key}`}><Icon /><span>{label}</span><FiArrowRight /></Link>)}</section>
    </div>
  </div>
}

export default function LabAssistantOperations({ screen, employee }) {
  return screen === 'dashboard' ? <Dashboard employee={employee} /> : <FeatureScreen screen={screen} employee={employee} />
}
