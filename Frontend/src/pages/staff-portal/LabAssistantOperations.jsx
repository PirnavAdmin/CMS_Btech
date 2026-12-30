import { useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiArrowRight, FiCalendar, FiCheckCircle, FiClipboard, FiGrid, FiPackage, FiPlus, FiSearch, FiShield, FiTool } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import labOperationsBanner from '../../assets/lab-operations-dashboard.png'
import labEquipmentInventoryIcon from '../../assets/lab-equipment-inventory-icon.png'
import labSafetyInspectionIcon from '../../assets/lab-safety-inspection-icon.png'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import Pagination, { DEFAULT_PAGE_SIZE as PAGE_SIZE } from '../../components/common/Pagination.jsx'
import EmployeeInventoryPortal from '../../components/inventory/EmployeeInventoryPortal.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import { inventoryApi } from '../inventory/inventoryApi.js'
import { labAssistantApi } from './labAssistantApi.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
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
const inspectionResults = ['Safe', 'Issue Found', 'Not Applicable']
const simpleChecklistLabels = {
  'Electrical switches and sockets condition': 'Switches and sockets',
  'Electrical wiring condition': 'Wiring',
  'UPS and power connections': 'UPS and power connections',
  'Power distribution board condition': 'Power board',
  'Computer systems working condition': 'Computers',
  'Monitor and CPU connections': 'Monitor and CPU connections',
  'Power cables condition': 'Power cables',
  'Equipment ventilation': 'Equipment ventilation',
  'Equipment overheating': 'Equipment overheating',
  'Fire extinguisher availability': 'Fire extinguisher is available',
  'Fire extinguisher expiry date': 'Fire extinguisher expiry date',
  'Emergency exits accessibility': 'Emergency exits are clear',
  'First-aid kit availability': 'First-aid kit is available',
  'Emergency safety instructions': 'Emergency instructions',
  'Laboratory cleanliness': 'Lab is clean',
  'Air conditioning and ventilation': 'Air and ventilation',
  'Lighting condition': 'Lights',
  'Floor safety and cleanliness': 'Floor is clean and safe',
  'Safety instructions displayed': 'Safety instructions are displayed',
  'Restricted electrical panel access': 'Electrical panel is secured',
  'Clear laboratory walkways': 'Walkways are clear',
  'Chemical storage and container labels': 'Chemicals are stored and labeled',
  'Personal protective equipment availability': 'Safety gear is available',
  'Fume hood and ventilation condition': 'Fume hood and ventilation',
  'Chemical spill kit availability': 'Chemical spill kit is available',
  'Chemical waste disposal': 'Chemical waste is disposed safely',
  'Experimental apparatus condition': 'Experiment equipment',
  'Moving parts and guards': 'Moving parts are guarded',
  'Electrical experiment connections': 'Electrical connections',
  'Secure experimental setup': 'Experiment setup is secure',
  'Equipment calibration labels': 'Equipment calibration labels',
  'Electrical equipment condition': 'Electrical equipment',
  'Circuit connections and insulation': 'Circuit connections and insulation',
  'Bench power supply condition': 'Bench power supply',
  'Soldering station safety': 'Soldering station safety',
  'Component storage and handling': 'Components are stored safely',
}
const simpleChecklistLabel = item => simpleChecklistLabels[item] || item
export const safetyChecklist = [
  { category: 'Electrical Safety', labs: ['computer', 'electronics', 'physics', 'chemistry', 'general'], items: ['Electrical switches and sockets condition', 'Electrical wiring condition', 'UPS and power connections', 'Power distribution board condition'] },
  { category: 'Equipment Safety', labs: ['computer', 'electronics', 'physics', 'chemistry', 'general'], items: ['Computer systems working condition', 'Monitor and CPU connections', 'Power cables condition', 'Equipment ventilation', 'Equipment overheating'] },
  { category: 'Fire and Emergency Safety', labs: ['computer', 'electronics', 'physics', 'chemistry', 'general'], items: ['Fire extinguisher availability', 'Fire extinguisher expiry date', 'Emergency exits accessibility', 'First-aid kit availability', 'Emergency safety instructions'] },
  { category: 'Laboratory Environment', labs: ['computer', 'electronics', 'physics', 'chemistry', 'general'], items: ['Laboratory cleanliness', 'Air conditioning and ventilation', 'Lighting condition', 'Floor safety and cleanliness'] },
  { category: 'Other Configured Items', labs: ['computer', 'electronics', 'physics', 'chemistry', 'general'], items: ['Safety instructions displayed', 'Restricted electrical panel access', 'Clear laboratory walkways'] },
  { category: 'Computer and Electrical Safety', labs: ['computer'], items: ['Computer systems working condition', 'Monitor and CPU connections', 'Power cables condition', 'Equipment ventilation', 'Equipment overheating', 'UPS and power connections'] },
  { category: 'Electronics and Circuit Safety', labs: ['electronics'], items: ['Electrical equipment condition', 'Circuit connections and insulation', 'Bench power supply condition', 'Soldering station safety', 'Component storage and handling'] },
  { category: 'Physics Equipment and Experimental Safety', labs: ['physics'], items: ['Experimental apparatus condition', 'Moving parts and guards', 'Electrical experiment connections', 'Secure experimental setup', 'Equipment calibration labels'] },
  { category: 'Chemical, PPE and Ventilation Safety', labs: ['chemistry'], items: ['Chemical storage and container labels', 'Personal protective equipment availability', 'Fume hood and ventilation condition', 'Chemical spill kit availability', 'Chemical waste disposal'] },
]
const inspectionCategories = safetyChecklist.map(({ category, items }) => [category, new RegExp(items.map(item => item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i')])
inspectionCategories.splice(1, 0,
  ['Electronics and Circuit Safety', /circuit|soldering|bench power|component storage/i],
  ['Physics Equipment and Experimental Safety', /experimental|moving parts|calibration labels/i],
  ['Chemical, PPE and Ventilation Safety', /chemical|personal protective equipment|fume hood|spill kit/i],
)
const equipmentKey = item => `${item?.source || 'Lab'}:${item?.id}`
const initialIssue = { equipmentId: '', priority: 'Medium', description: '', photo: null }
const initialStock = { id: '', quantity: '1', reason: '' }
const initialEquipment = { classroomId: '', assetCode: '', name: '', brand: '', model: '', serial: '', quantity: '1', condition: 'Good', availability: 'Available' }
const laboratoryPreviewWorkspace = date => ({
  laboratories: [
    { id: 41, name: 'Computer Laboratory', room: 'B-110', building: 'Block B', capacity: 40, department: 'Computer Science', status: 'Active' },
    { id: 42, name: 'Electronics Laboratory', room: 'E-204', building: 'Engineering Block', capacity: 32, department: 'Electronics', status: 'Active' },
  ],
  timetable: [
    { id: 4101, classroomId: 41, date, day: 'Wednesday', time: '09:00 AM – 11:00 AM', subject: 'Database Management Systems Lab', batch: 'CSE-A', faculty: 'Dr. Ananya Rao', lab: 'Computer Laboratory', students: 38, status: 'Ready' },
    { id: 4102, classroomId: 42, date, day: 'Wednesday', time: '01:00 PM – 03:00 PM', subject: 'Digital Systems Lab', batch: 'ECE-B', faculty: 'Prof. Ravi Teja', lab: 'Electronics Laboratory', students: 30, status: 'Scheduled' },
  ],
  equipment: [
    { id: 4201, classroomId: 41, source: 'Lab', assetCode: 'LAB-PC-101', name: 'Desktop computer', brand: 'Dell', model: 'OptiPlex 7010', serial: 'DL-7010-041', quantity: 20, condition: 'Good', availability: 'Available', location: 'Computer Laboratory' },
    { id: 4202, classroomId: 41, source: 'Lab', assetCode: 'LAB-PRJ-012', name: 'Projector', brand: 'Epson', model: 'EB-X06', serial: 'EP-X06-012', quantity: 1, condition: 'Needs Repair', availability: 'Unavailable', location: 'Computer Laboratory' },
    { id: 4203, classroomId: 42, source: 'Lab', assetCode: 'ECE-PS-031', name: 'Bench power supply', brand: 'Aplab', model: 'L-3202', serial: 'AP-3202-031', quantity: 12, condition: 'Good', availability: 'In Use', location: 'Electronics Laboratory' },
  ],
  maintenance: [{ id: 4301, equipmentId: 4202, equipmentName: 'Projector', assetCode: 'LAB-PRJ-012', description: 'Display flickers after warm-up; lamp needs inspection.', priority: 'Medium', status: 'In Progress', reportedAt: '2026-12-28', location: 'Computer Laboratory' }],
  stock: [
    { id: 4401, classroomId: 41, item: 'Ethernet patch cable', name: 'Ethernet patch cable', available: 14, minimum: 10, unit: 'pcs', status: 'Available', source: 'Lab' },
    { id: 4402, classroomId: 42, item: 'Jumper wire set', name: 'Jumper wire set', available: 6, minimum: 12, unit: 'sets', status: 'Low stock', source: 'Lab' },
  ],
  stockRequests: [{ id: 4501, classroomId: 42, item: 'Jumper wire set', quantity: 10, reason: 'Replenish for digital systems practicals', status: 'Pending', requestedAt: '2026-12-29' }],
  practicals: [{ id: 4601, classroomId: 41, title: 'Database Management Systems Lab', subject: 'Database Management Systems Lab', status: 'Ready', checklist: ['Lab systems are powered on', 'Required software is available', 'Network access has been checked'], remarks: 'Ready for the morning session.' }],
  safety: [
    { id: 4701, classroomId: 41, item: 'Computer systems working condition', category: 'Equipment Safety', result: 'Safe', status: 'Pass', note: 'Systems checked before practical.' },
    { id: 4702, classroomId: 41, item: 'Emergency exits accessibility', category: 'Fire and Emergency Safety', result: 'Safe', status: 'Pass', note: 'Exit path is clear.' },
    { id: 4703, classroomId: 42, item: 'Electrical wiring condition', category: 'Electrical Safety', result: 'Safe', status: 'Pass', note: 'No visible damage.' },
  ],
  safetyHistory: [{ id: 4801, classroomId: 41, period: 'Daily', status: 'Completed', inspectedAt: '2026-12-29', inspectorName: 'Sirisha K.', remarks: 'All required checks passed.' }],
})

function Status({ value }) {
  return <span className={`la-status ${String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

function Records({ title, rows, columns, rowKey = row => row.id, action, empty = 'No records available.' }) {
  const [page, setPage] = useState(1)
  const pageSize = PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const rowSignature = rows.map((row, index) => rowKey(row) ?? index).join('|')
  useEffect(() => { setPage(1) }, [rowSignature])
  const firstRecord = rows.length ? (currentPage - 1) * pageSize + 1 : 0
  const lastRecord = Math.min(currentPage * pageSize, rows.length)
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
    <Pagination currentPage={currentPage} totalPages={pageCount} pageSize={pageSize} onPageChange={setPage} recordCount={rows.length} firstRecord={firstRecord} lastRecord={lastRecord} showStepButtons={false} />
  </section>
}

const statusCell = row => <Status value={row.status} />
const inspectionCategory = item => inspectionCategories.find(([, pattern]) => pattern.test(item.item || ''))?.[0] || 'Other Configured Items'
const inspectionInspector = (id, employee) => String(id) === String(employee?.userId) && employee?.name
  ? employee.name
  : `Staff #${id}`
const groupInspectionItems = items => {
  const groups = new Map(inspectionCategories.map(([category]) => [category, []]))
  groups.set('Other Configured Items', [])
  items.forEach(item => {
    const category = inspectionCategory(item)
    groups.set(category, [...(groups.get(category) || []), item])
  })
  return [...groups.entries()].filter(([, items]) => items.length)
}
const inspectionResultLabel = value => value === 'Pass' ? 'Safe' : value === 'NotApplicable' ? 'Not Applicable' : ['Attention', 'Critical'].includes(value) ? 'Issue Found' : value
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

function LabAssistantWorkspace({ screen, employee }) {
  const today = labDate()
  const [selectedDate, setSelectedDate] = useState(today)
  const [weekly, setWeekly] = useState(false)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [labFilter, setLabFilter] = useState('')
  const [practicalLab, setPracticalLab] = useState('')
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
  const [editingEquipmentId, setEditingEquipmentId] = useState(null)
  const [labIssueEquipment, setLabIssueEquipment] = useState(null)
  const [adminScopeTab, setAdminScopeTab] = useState(() => isPortalPreview() ? 'lab' : 'admin') // 'admin' | 'supplies' | 'lab'
  const [autoOpenSupplyModal, setAutoOpenSupplyModal] = useState(false)
  const [stockRequest, setStockRequest] = useState(null)
  const [selectedLab, setSelectedLab] = useState(null)
  const [laboratoriesView, setLaboratoriesView] = useState('laboratories')
  const [inspectionLab, setInspectionLab] = useState('')
  const [inspectionPage, setInspectionPage] = useState(1)
  const inspectionPageSize = PAGE_SIZE
  const [inspectionPeriod, setInspectionPeriod] = useState('Daily')
  const [inspectionDraft, setInspectionDraft] = useState({})
  const [inspectionPhoto, setInspectionPhoto] = useState(null)
  const [inspectionPhotoRevision, setInspectionPhotoRevision] = useState(0)
  const [inspectionDetails, setInspectionDetails] = useState(null)
  const [remarks, setRemarks] = useState({})

  const timetable = screen === 'lab-timetable' || (screen === 'my-laboratories' && laboratoriesView === 'timetable')
  const sessionSchedule = timetable || screen === 'practical-support'
  const date = sessionSchedule ? weekly ? weekStart(selectedDate) : selectedDate : today
  const days = sessionSchedule && weekly ? 5 : 1
  const workspaceKey = `${employee?.userId || ''}:${date}:${days}`
  const [loadedKey, setLoadedKey] = useState('')
  const workspace = loadedKey === workspaceKey ? data : null
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    if (isPortalPreview()) {
      setData(laboratoryPreviewWorkspace(date))
      setLoadedKey(workspaceKey)
      setLoading(false)
      return () => controller.abort()
    }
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
    setAdminScopeTab(isPortalPreview() ? 'lab' : 'admin')
    setAutoOpenSupplyModal(false)
    setLabIssueEquipment(null)
    setIssue(null)
    setStatus('')
    setQuery('')
  }, [screen])

  useEffect(() => {
    if (!['dashboard', 'lab-timetable', 'practical-support'].includes(screen)) return undefined
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1)
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [screen])

  useEffect(() => {
    if (screen !== 'practical-support' || !workspace?.laboratories?.length) return
    if (!workspace.laboratories.some(lab => String(lab.id) === practicalLab))
      setPracticalLab(String(workspace.laboratories[0].id))
  }, [screen, workspace, practicalLab])

  const rooms = useMemo(() => new Map((workspace?.laboratories || []).map(room => [String(room.id), room])), [workspace])
  const roomName = id => rooms.get(String(id))?.name || '—'
  const roomNumber = id => rooms.get(String(id))?.room || '—'
  const recentInspections = workspace?.safetyHistory || []
  const checklist = (workspace?.safety || []).filter(item => String(item.classroomId) === inspectionLab)
  const checklistGroups = inspectionLab ? groupInspectionItems(checklist) : []
  const checklistEntries = checklistGroups.flatMap(([category, items]) => items.map(item => ({ category, item })))
  const inspectionPageCount = Math.max(1, Math.ceil(checklistEntries.length / inspectionPageSize))
  const currentInspectionPage = Math.min(inspectionPage, inspectionPageCount)
  const firstInspectionRecord = checklistEntries.length ? (currentInspectionPage - 1) * inspectionPageSize + 1 : 0
  const lastInspectionRecord = Math.min(currentInspectionPage * inspectionPageSize, checklistEntries.length)
  const visibleChecklistEntries = checklistEntries.slice((currentInspectionPage - 1) * inspectionPageSize, currentInspectionPage * inspectionPageSize)
  useEffect(() => { setInspectionPage(1) }, [inspectionLab, checklistEntries.map(({ item }) => item.id).join('|')])

  useEffect(() => {
    if (screen !== 'safety-inspection' || !workspace) return
    const laboratories = workspace.laboratories || []
    if (!laboratories.length) {
      if (inspectionLab) setInspectionLab('')
      return
    }
    if (!laboratories.some(lab => String(lab.id) === inspectionLab)) {
      setInspectionLab(String(laboratories[0].id))
      setInspectionDraft({})
    }
  }, [screen, workspace, inspectionLab])

  const runAction = async (operation, success, done) => {
    if (isPortalPreview()) {
      setMessage('Preview only. This action does not update laboratory records.')
      return
    }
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
    if (!checklist.length || checklist.some(item => !inspectionDraft[item.id]?.result)) return
    if (inspectionPeriod === 'Weekly') {
      setActionError('Weekly inspections are not supported by the current backend. Choose Daily or Monthly.')
      return
    }
    if (checklist.some(item => inspectionDraft[item.id]?.result === 'Issue Found' && !inspectionDraft[item.id]?.note?.trim())) {
      setActionError('Add an observation for every item marked Issue Found.')
      return
    }
    runAction(() => labAssistantApi.inspection({
      classroomId: Number(inspectionLab), period: inspectionPeriod, photo: inspectionPhoto,
      results: checklist.map(item => ({
        itemId: item.id,
        status: inspectionDraft[item.id].result === 'Safe' ? 'Pass'
          : inspectionDraft[item.id].result === 'Not Applicable' ? 'NotApplicable' : 'Attention',
        note: inspectionDraft[item.id].note?.trim() || null,
      })),
    }), 'Inspection submitted.', () => {
      setInspectionDraft({})
      setInspectionPhoto(null)
      setInspectionPhotoRevision(value => value + 1)
    })
  }

  const searchRows = rows => rows.filter(row => Object.values(row).join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const displayRows = rows => searchRows(rows)
    .filter(row => !status || [row.status, row.availability, row.condition].includes(status))
  const filterRows = {
    'my-laboratories': workspace?.laboratories || [],
    'equipment-inventory': workspace?.equipment || [],
    'maintenance-requests': workspace?.maintenance || [],
    'stock-management': [...(workspace?.stock || []), ...(workspace?.stockRequests || [])],
    'safety-inspection': workspace?.safetyHistory || [],
  }[screen] || []
  const statusOptions = [...new Set(filterRows.map(row => row.status || row.availability || row.condition).filter(Boolean))]
  const equipmentRows = workspace ? displayRows(workspace.equipment) : []
  const localStockItems = (workspace?.stock || []).filter(item => item.source !== 'Admin')
  const hasLocalStock = localStockItems.length > 0
  const hasLabMaintenance = (workspace?.maintenance || []).length > 0
  const isInventoryScreen = ['equipment-inventory', 'maintenance-requests', 'stock-management'].includes(screen)
  const isStockSuppliesTab = screen === 'stock-management' && adminScopeTab === 'supplies'
  const showLabConsumablesTab = screen === 'stock-management' && hasLocalStock
  const showInventoryTabs = screen === 'equipment-inventory' || screen === 'stock-management'
  const showAdminStore = !isPortalPreview() && (screen === 'maintenance-requests'
    || (screen === 'equipment-inventory' && adminScopeTab === 'admin')
    || (screen === 'stock-management' && (adminScopeTab === 'admin' || isStockSuppliesTab || !hasLocalStock)))
  const showLegacyMaintenanceBelow = screen === 'maintenance-requests' && hasLabMaintenance
  const practicalSessions = workspace ? displayRows(workspace.timetable)
    .filter(session => !practicalLab || String(session.classroomId) === practicalLab) : []
  const dashboard = screen === 'dashboard'
  const [title, description] = panels[screen] || [`Good day, ${employee?.name || 'Staff member'}`, 'Prepare equipment for today’s practicals and keep every laboratory safe and ready for students.']
  const controlsDisabled = isPortalPreview() || busy || loading || Boolean(loadError)
  const selectedIssueEquipment = workspace?.equipment.find(item => equipmentKey(item) === String(issue?.equipmentId))
  const openAdminSupplyRequest = () => {
    setStockRequest(null)
    setQuery('')
    setStatus('')
    setAdminScopeTab('supplies')
    setAutoOpenSupplyModal(true)
  }

  return <div className="la-page">
    <header className={`la-heading${dashboard ? ' la-heading--dashboard' : ''}`}>
      {!dashboard && <div><p className="la-eyebrow">{employee?.department || 'Laboratory'}</p><h1>{title}</h1><p>{description}</p></div>}
      {dashboard && <figure className="la-dashboard-hero">
        <img src={labOperationsBanner} alt="Lab assistant organizing equipment in a modern engineering laboratory" />
        <figcaption className="la-dashboard-greeting"><p className="la-eyebrow">{employee?.department || 'Laboratory'}</p><h1>{title}</h1><p>{description}</p></figcaption>
      </figure>}
      {screen === 'practical-support' && <Link className="la-button" to="/staff-portal/lab-timetable"><FiCalendar /> View Lab Timetable</Link>}
      {screen === 'equipment-inventory' && !showAdminStore && <div className="la-heading-actions">
        <button className="la-button" type="button" onClick={() => {
          setEditingEquipmentId(null)
          setEquipmentDraft({ ...initialEquipment, classroomId: String(workspace?.laboratories?.[0]?.id || '') })
          setEquipmentFormOpen(true)
        }}><FiPlus /> Add equipment</button>
      </div>}
      {screen === 'stock-management' && !showAdminStore && hasLocalStock && <button className="la-button" type="button" disabled={controlsDisabled} onClick={() => setStockRequest(initialStock)}><FiPlus /> Request stock</button>}
    </header>
    {isPortalPreview() && <p className="la-prerequisite-note" role="status">Sample laboratory records are shown for review. Write actions are disabled in this preview.</p>}

    {showInventoryTabs && <div className="la-laboratories-tabs" role="tablist" aria-label="Inventory view">
      <button type="button" role="tab" aria-selected={adminScopeTab === 'admin'} className={adminScopeTab === 'admin' ? 'is-active' : ''} onClick={() => { setAdminScopeTab('admin'); setQuery(''); setStatus('') }}>
        <FiPackage aria-hidden="true" /> {screen === 'equipment-inventory' ? 'My Assigned Assets (Admin)' : 'Issued Supplies (Admin)'}
      </button>
      {screen === 'stock-management' && <button type="button" role="tab" aria-selected={adminScopeTab === 'supplies'} className={adminScopeTab === 'supplies' ? 'is-active' : ''} onClick={() => { setAdminScopeTab('supplies'); setQuery(''); setStatus('') }}>
        <FiClipboard aria-hidden="true" /> Supply Requests (to Admin)
      </button>}
      {(screen === 'equipment-inventory' || showLabConsumablesTab) && <button type="button" role="tab" aria-selected={adminScopeTab === 'lab'} className={adminScopeTab === 'lab' ? 'is-active' : ''} onClick={() => { setAdminScopeTab('lab'); setQuery(''); setStatus('') }}>
        <FiTool aria-hidden="true" /> {screen === 'equipment-inventory' ? 'Lab Equipment Register' : 'Lab Consumables'}
      </button>}
    </div>}

    {showAdminStore && <EmployeeInventoryPortal
      key={`lab-admin-${screen}-${adminScopeTab}`}
      defaultTab={screen === 'maintenance-requests' ? 'requests' : screen === 'stock-management' ? (isStockSuppliesTab ? 'supplies' : 'issued') : 'assets'}
      visibleTabs={screen === 'maintenance-requests' ? ['requests'] : screen === 'stock-management' ? (isStockSuppliesTab ? ['supplies'] : ['issued']) : ['assets']}
      showKpis={false}
      hideTabBarWhenSingle
      defaultDepartment={employee?.department || 'Laboratory'}
      defaultLocation="Lab"
      locationGroupLabel="All lab locations"
      assetsTabLabel="My Assigned Assets (Admin)"
      requestPrefix="LAB-PR"
      suppliesNote="Request laboratory consumables (markers, stationery, cables, cleaning supplies, or lab items) from the Central Store. Admin approves and either issues stock or creates a Purchase Order."
      requestModalSubtitle="Submit a purchase or supply request to Admin Central Store for laboratory consumables or equipment."
      purposePlaceholder="e.g. Monthly whiteboard markers, lab gloves, A4 sheets, and cable ties."
      issuePlaceholder="e.g. Monitor flickers or power cable is damaged."
      returnPlaceholder="e.g. Replaced with upgraded unit or no longer needed in lab."
      emptySuppliesHint="Click Request supplies to request laboratory consumables or equipment from Admin Inventory."
      autoOpenRequestModal={isStockSuppliesTab && autoOpenSupplyModal}
      onRequestModalHandled={() => setAutoOpenSupplyModal(false)}
      showHeading={false}
    />}

    {showLegacyMaintenanceBelow && <section style={{ marginTop: 18 }}>
      <Records title="Lab-local maintenance history" rows={workspace.maintenance}
        columns={[[ 'Request', 'id' ], [ 'Equipment', 'item' ], [ 'Laboratory', 'lab' ], [ 'Priority', row => <Status value={row.priority} /> ], [ 'Reported', row => displayDate(row.reported) ],
          [ 'Technician', 'technician' ], [ 'Status', statusCell ], [ 'Issue', 'description' ], [ 'Resolution', 'resolution' ]]}
        action={row => row.hasImage && <button type="button" className="la-text-button" disabled={busy} onClick={() => download('maintenance', row.id)}>Download photo</button>} />
    </section>}

    {!showAdminStore && <>

    {loadError && <div className="la-timetable-error" role="alert"><p>{loadError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
    {loading && <p role="status">Loading laboratory records…</p>}
    {actionError && <p className="la-timetable-error" role="alert">{actionError}</p>}
    {message && <p className="la-success" role="status">{message}</p>}
    {equipmentFormOpen && screen === 'equipment-inventory' && <dialog className="la-dialog la-equipment-dialog" open aria-labelledby="la-add-equipment-title">
      <header><div><h2 id="la-add-equipment-title">{editingEquipmentId ? 'Edit equipment' : 'Add equipment'}</h2><p>Manage equipment registered in one of your assigned laboratories.</p></div>
        <button className="la-icon-button" type="button" onClick={() => setEquipmentFormOpen(false)} aria-label="Close add equipment form">×</button>
      </header>
      <form className="la-form" onSubmit={event => {
        event.preventDefault()
        const payload = {
          ...equipmentDraft,
          classroomId: Number(equipmentDraft.classroomId),
          quantity: Number(equipmentDraft.quantity),
        }
        runAction(() => editingEquipmentId ? labAssistantApi.updateEquipment(editingEquipmentId, payload) : labAssistantApi.addEquipment(payload),
          editingEquipmentId ? 'Equipment updated.' : 'Equipment added to inventory.', () => setEquipmentFormOpen(false))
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

    {labIssueEquipment && screen === 'equipment-inventory' && <ViewDialog
      title={`Report issue · ${labIssueEquipment.assetCode}`}
      subtitle={`${labIssueEquipment.name} · ${labIssueEquipment.location}`}
      icon={FiTool}
      onClose={() => { if (!busy) { setLabIssueEquipment(null); setIssue(null) } }}
      showExport={false}
      hideFooter
    >
      <form className="la-form" onSubmit={event => {
        event.preventDefault()
        runAction(() => labAssistantApi.maintenance({
          equipmentId: labIssueEquipment.id,
          priority: issue?.priority || 'Medium',
          description: (issue?.description || '').trim(),
          photo: issue?.photo || null,
        }), `Maintenance request submitted for ${labIssueEquipment.assetCode}.`, () => {
          setLabIssueEquipment(null)
          setIssue(null)
        })
      }}>
        <div className="la-form-grid">
          <label>Priority<select id="la-modal-issue-priority" name="priority" value={issue?.priority || 'Medium'} onChange={event => setIssue({ ...(issue || initialIssue), priority: event.target.value })}>{['Low', 'Medium', 'High', 'Critical'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Issue photo<input id="la-modal-issue-photo" name="photo" type="file" accept={photoTypes} onChange={event => setIssue({ ...(issue || initialIssue), photo: event.target.files?.[0] || null })} /></label>
          <label className="la-form-wide">Description<textarea id="la-modal-issue-description" name="description" required minLength={8} maxLength={2000} value={issue?.description || ''} onChange={event => setIssue({ ...(issue || initialIssue), description: event.target.value })} placeholder="Describe the fault or repair needed." /></label>
        </div>
        <div className="la-form-actions">
          <button className="la-button la-button-secondary" type="button" disabled={busy} onClick={() => { setLabIssueEquipment(null); setIssue(null) }}>Cancel</button>
          <button className="la-button" type="submit" disabled={busy || (issue?.description || '').trim().length < 8}>{busy ? 'Submitting…' : 'Submit request'}</button>
        </div>
      </form>
    </ViewDialog>}

    {sessionSchedule && <div className="la-toolbar la-timetable-filters">
      <label>Date <input type="date" value={selectedDate} onChange={event => { if (event.target.value) setSelectedDate(event.target.value) }} /></label>
      <label>View <select value={weekly ? 'weekly' : 'daily'} onChange={event => setWeekly(event.target.value === 'weekly')}><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
      <label>Laboratory <select value={timetable ? labFilter : practicalLab} onChange={event => timetable ? setLabFilter(event.target.value) : setPracticalLab(event.target.value)}><option value="">All laboratories</option>{[...rooms.values()].map(room => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      {timetable && <label>Faculty <select value={facultyFilter} onChange={event => setFacultyFilter(event.target.value)}><option value="">All faculty</option>{[...new Set((workspace?.timetable || []).map(row => row.faculty).filter(Boolean))].map(faculty => <option key={faculty}>{faculty}</option>)}</select></label>}
    </div>}

    {workspace && <>
      {dashboard && <Dashboard data={workspace} employee={employee} />}
      {['my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'practical-support', 'safety-inspection'].includes(screen) && <div className="la-toolbar">
        <label className="la-search"><FiSearch /><input id="la-records-search" name="recordsSearch" type="search" autoComplete="off" aria-label="Search records" placeholder="Search records…" value={query} onChange={event => setQuery(event.target.value)} /></label>
        {!timetable && statusOptions.length > 0 && <label className="la-filter" htmlFor="la-records-status">Status <select id="la-records-status" name="recordsStatus" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>
          {statusOptions.map(value => <option key={value}>{value}</option>)}</select></label>}
      </div>}

      {issue && !labIssueEquipment && <form className="la-card la-form" onSubmit={event => {
        event.preventDefault()
        const fullDescription = [issueContext, issue.description.trim()].filter(Boolean).join('\n\n')
        if (selectedIssueEquipment?.source === 'Admin') {
          const reason = (issue.priority && issue.priority !== 'Medium' ? `[${issue.priority}] ${fullDescription}` : fullDescription).slice(0, 300)
          runAction(async () => {
            let assignmentId = selectedIssueEquipment.assignmentId
            if (!assignmentId) {
              const myAssets = await inventoryApi.pages('my-assets')
              const match = myAssets.find(asset =>
                String(asset.assetId) === String(selectedIssueEquipment.id)
                || String(asset.assetTag || '').toLowerCase() === String(selectedIssueEquipment.assetCode || '').toLowerCase())
              assignmentId = match?.assignmentId
            }
            if (!assignmentId) {
              throw new Error(`Could not link ${selectedIssueEquipment.assetCode} to your active assignment. Use My Assigned Assets (Admin) to report this issue.`)
            }
            return inventoryApi.operation(`my-assets/${assignmentId}/maintenance-request`, 'POST', { reason })
          }, `Maintenance request sent to Admin Inventory for ${selectedIssueEquipment.assetCode}. Track it under Admin Repairs & Returns.`, () => { setIssue(null); setIssueContext('') })
          return
        }
        const request = { ...issue, equipmentId: selectedIssueEquipment?.id ?? issue.equipmentId, inventoryAssetId: selectedIssueEquipment?.inventoryAssetId, description: fullDescription }
        runAction(() => labAssistantApi.maintenance(request), 'Maintenance request submitted.', () => { setIssue(null); setIssueContext('') })
      }}>
        <h2>Report equipment issue</h2>
        {!workspace.equipment.length && <p className="la-prerequisite-note" role="status">No equipment is assigned to this laboratory yet. Ask your laboratory administrator to add equipment before submitting an issue report.</p>}
        {issueContext && <p className="la-form-note">{issueContext} will be included in the maintenance request description.</p>}
        {workspace.equipment.length > 0 && <div className="la-form-grid">
          <label>Equipment <select id="la-issue-equipment" name="issueEquipment" required value={issue.equipmentId} onChange={event => setIssue({ ...issue, equipmentId: event.target.value })}>
            <option value="">Select equipment</option>{workspace.equipment.map(item => <option key={equipmentKey(item)} value={equipmentKey(item)}>[{item.source || 'Lab'}] {item.assetCode} · {item.name} · {item.location}</option>)}
          </select></label>
          <label>Priority <select id="la-issue-priority" name="issuePriority" value={issue.priority} onChange={event => setIssue({ ...issue, priority: event.target.value })}>{['Low', 'Medium', 'High', 'Critical'].map(value => <option key={value}>{value}</option>)}</select></label>
          {selectedIssueEquipment?.source !== 'Admin' && <label>Issue photo <input id="la-issue-photo" name="issuePhoto" type="file" accept={photoTypes} onChange={event => setIssue({ ...issue, photo: event.target.files?.[0] })} /></label>}
          {selectedIssueEquipment?.source === 'Admin' && <p className="la-form-note">This asset is managed by Admin Central Store. Submitting sends the repair request directly to Admin Inventory (max 300 characters).</p>}
          <label className="la-form-wide">Description <textarea id="la-issue-description" name="issueDescription" required minLength={8} maxLength={selectedIssueEquipment?.source === 'Admin' ? 300 : 2000} value={issue.description} onChange={event => setIssue({ ...issue, description: event.target.value })} /></label>
        </div>}
        <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => { setIssue(null); setIssueContext('') }}>{workspace.equipment.length ? 'Cancel' : 'Close'}</button>{workspace.equipment.length > 0 && <button className="la-button" disabled={controlsDisabled || !issue.equipmentId || issue.description.trim().length < 8}>Submit request</button>}</div>
      </form>}

      {stockRequest && <form className="la-card la-form" onSubmit={event => {
        event.preventDefault()
        const [itemId, classroomId] = String(stockRequest.id).split(':').map(Number)
        runAction(() => labAssistantApi.stockRequest(itemId, { quantity: Number(stockRequest.quantity), reason: stockRequest.reason, classroomId }),
          itemId < 0 ? 'Stock request sent to Admin for review.' : 'Stock request submitted.', () => setStockRequest(null))
      }}>
        <h2>Request inventory stock</h2>
        {!localStockItems.length && <p className="la-stock-request-empty" role="status">No lab-local stock items are mapped to your assigned laboratories yet. Use Admin Central Store to request consumables or equipment.</p>}
        {localStockItems.length > 0 && <div className="la-form-grid">
          <label>Inventory item <select id="la-stock-item" name="stockItem" required value={stockRequest.id} onChange={event => setStockRequest({ ...stockRequest, id: event.target.value })}><option value="">Select an item</option>
            {localStockItems.map(item => <option key={`${item.id}-${item.classroomId}`} value={`${item.id}:${item.classroomId}`}>{item.item} · {roomName(item.classroomId)}</option>)}</select></label>
          <label>Quantity <input id="la-stock-qty" name="stockQuantity" required type="number" min="1" max="100000" step="1" value={stockRequest.quantity} onChange={event => setStockRequest({ ...stockRequest, quantity: event.target.value })} /></label>
          <label className="la-form-wide">Reason <textarea id="la-stock-reason" name="stockReason" required minLength={5} maxLength={Number(String(stockRequest.id).split(':')[0]) < 0 ? 480 : 1000} value={stockRequest.reason} onChange={event => setStockRequest({ ...stockRequest, reason: event.target.value })} /></label>
        </div>}
        <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setStockRequest(null)}>{localStockItems.length ? 'Cancel' : 'Close'}</button><button type="button" className="la-button la-button-secondary" onClick={openAdminSupplyRequest}>Request from Admin Store</button>{localStockItems.length > 0 && <button className="la-button" disabled={controlsDisabled || !stockRequest.id || !Number.isInteger(Number(stockRequest.quantity)) || Number(stockRequest.quantity) < 1 || Number(stockRequest.quantity) > 100000 || stockRequest.reason.trim().length < 5}>Submit request</button>}</div>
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
          ['Good Condition', workspace.equipment.filter(item => /good|working/i.test(item.condition || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'green'],
          ['Damaged / Repair', workspace.equipment.filter(item => /damaged|repair|maintenance/i.test(item.condition || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'red'],
          ['In Use', workspace.equipment.filter(item => /in use/i.test(item.availability || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'amber'],
          ['Available', workspace.equipment.filter(item => /available/i.test(item.availability || '')).reduce((sum, item) => sum + Number(item.quantity || 0), 0), 'teal'],
        ]} />
        <p className="la-info-note" role="note">Admin-assigned equipment is synced from Central Store (use the <strong>My Assigned Assets (Admin)</strong> tab to acknowledge, return, or report repairs to Admin). Lab-managed equipment can be edited or deleted here.</p>
        <Records title="Combined equipment register" rowKey={row => `${row.source || 'Lab'}-${row.id}`} rows={equipmentRows}
        columns={[[ 'Source', row => row.source || 'Lab' ], [ 'Asset ID', 'assetCode' ], [ 'Equipment', 'name' ], [ 'Brand / model', row => [row.brand, row.model].filter(Boolean).join(' ') || '—' ],
          [ 'Serial no.', 'serial' ], [ 'Qty', 'quantity' ], [ 'Location', 'location' ], [ 'Condition', row => <Status value={row.condition} /> ], [ 'Availability', row => <Status value={row.availability} /> ]]}
        action={row => row.source === 'Admin' ? <span className="la-admin-pill">Admin managed</span> : <span className="la-row-actions"><button type="button" className="la-action-btn" onClick={() => {
          setIssue({ ...initialIssue, equipmentId: equipmentKey(row) })
          setLabIssueEquipment(row)
        }}>Report issue</button><button type="button" className="la-action-btn" onClick={() => {
          setEditingEquipmentId(row.id)
          setEquipmentDraft({ classroomId: String(row.classroomId || workspace.laboratories.find(lab => lab.name === row.location)?.id || ''), assetCode: row.assetCode || '', name: row.name || '', brand: row.brand || '', model: row.model || '', serial: row.serial || '', quantity: String(row.quantity || 1), condition: row.condition || 'Good', availability: row.availability || 'Available' })
          setEquipmentFormOpen(true)
        }}>Edit</button><button type="button" className="la-action-btn is-danger" disabled={busy} onClick={() => {
          if (window.confirm(`Delete ${row.name}?`)) runAction(() => labAssistantApi.deleteEquipment(row.id), 'Equipment deleted.')
        }}>Delete</button></span>}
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
      {screen === 'maintenance-requests' && <p className="la-info-note" role="note">Admin-assigned asset repair requests are sent directly to Admin Inventory and tracked under the <strong>Admin Repairs &amp; Returns</strong> tab. Lab-local equipment repairs appear above.</p>}
      {screen === 'stock-management' && <>
        <SummaryCards items={[
          ['Stock items', workspace.stock.length, 'blue'],
          ['Available stock', workspace.stock.reduce((sum, item) => sum + Number(item.available || 0), 0), 'green'],
          ['Low stock', workspace.stock.filter(item => Number(item.available) <= Number(item.minimum)).length, 'amber'],
          ['Pending requests', workspace.stockRequests.filter(row => /pending/i.test(row.status || '')).length, 'purple'],
        ]} />
        <Records title="Lab-local stock" rowKey={row => `${row.id}-${row.classroomId}`} rows={displayRows(workspace.stock)}
          columns={[[ 'Source', row => row.source || 'Lab' ], [ 'Consumable', 'item' ], [ 'Laboratory', row => roomName(row.classroomId) ], [ 'Category', 'category' ], [ 'Available', row => `${row.available} ${row.unit || ''}`.trim() ], [ 'Used', 'used' ], [ 'Minimum', 'minimum' ], [ 'Stock status', statusCell ]]}
          action={row => row.source === 'Admin' ? <span className="la-admin-pill">Admin managed</span> : <button type="button" className="la-action-btn" disabled={controlsDisabled || row.available < 1} onClick={() => runAction(() => labAssistantApi.stockUsage(row.id, row.classroomId), `Recorded one unit of ${row.item} used.`)}>Record use</button>} />
        <p className="la-info-note" role="note">Lab-local consumables are separate from Admin Central Store. Switch to the <strong>Issued Supplies (Admin)</strong> tab to view stock issued by Admin, or <strong>Supply Requests (to Admin)</strong> to raise Purchase Requests.</p>
        <Records title="Lab stock request history" rows={displayRows(workspace.stockRequests)}
          columns={[[ 'Request ID', 'id' ], [ 'Item', 'item' ], [ 'Quantity', 'quantity' ], [ 'Reason', 'reason' ], [ 'Requested', row => displayDate(row.requested) ], [ 'Status', statusCell ], [ 'Admin decision', 'decisionNotes' ]]} />
      </>}

      {screen === 'practical-support' && <section className="la-practical-list">
        <SummaryCards items={[
          ['Scheduled sessions', workspace.timetable.length, 'blue'],
          ['Preparation templates', workspace.practicals.length, 'purple'],
          ['Preparation completed', workspace.practicals.filter(row => ['Ready', 'Completed'].includes(row.status)).length, 'green'],
          ['Preparation pending', workspace.practicals.filter(row => !['Ready', 'Completed'].includes(row.status)).length, 'teal'],
        ]} />
        <p className="la-info-note" role="note">Preparation and safety inspection are tracked separately. Completing preparation does not mark the laboratory ready for practical use.</p>
        {practicalSessions.length ? practicalSessions.map(session => {
          const key = sessionKey(session)
          const preparation = workspace.practicals.find(row => String(row.id) === String(session.id) && row.date === session.date)
          const checked = preparation?.checked || []
          const checklist = preparation?.checklist || []
          const materials = preparation?.materials || []
          const note = remarks[key] ?? preparation?.remarks ?? ''
          const complete = checklist.length > 0 && checklist.every(step => checked.includes(step))
          const statusLabel = !preparation ? 'Checklist unavailable'
            : ['Completed', 'Ready'].includes(preparation.status) || complete ? 'Preparation Completed'
              : 'Preparation Pending'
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
        }) : <div className="la-card la-practical-empty"><h2>No practical sessions scheduled</h2><p>The live timetable has no sessions for the selected date, view, and assigned laboratory.</p></div>}
      </section>}

      {screen === 'safety-inspection' && <>
        <SummaryCards items={[
          ['Total inspections', recentInspections.length, 'blue'],
          ['Pending review', recentInspections.filter(row => /review/i.test(row.status || '')).length, 'purple'],
          ['Inspections with critical issues', recentInspections.filter(row => /critical/i.test(row.status || '')).length, 'red'],
          ['Assigned laboratories', workspace.laboratories.length, 'teal'],
        ]} />
        <p className="la-info-note" role="note">Check each item. Choose “Issue Found” and add a note if something needs fixing. You can attach a photo.</p>
        <form className="la-card la-records la-inspection-form" onSubmit={submitInspection}>
          <header className="la-records-header la-inspection-header"><div><h2>Laboratory safety checklist</h2><p>Inspection date: {displayDate(today)} · Inspector: {employee?.name || 'Signed-in staff member'}</p></div>
            <label className="la-filter">Laboratory <select required value={inspectionLab} onChange={event => { setInspectionLab(event.target.value); setInspectionDraft({}) }}>
              <option value="">Select laboratory</option>{workspace.laboratories.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select></label>
            <label className="la-filter">Frequency <select value={inspectionPeriod} onChange={event => setInspectionPeriod(event.target.value)}><option>Daily</option><option>Weekly</option><option>Monthly</option></select></label>
            <button className="la-button" type="submit" disabled={controlsDisabled || !checklist.length}>{busy ? 'Submitting…' : 'Submit inspection'}</button>
          </header>
          <p className="la-inspection-frequency-note">Choose Daily or Monthly.</p>
          {!!checklist.length && <p className="la-inspection-frequency-note">{checklist.filter(item => inspectionDraft[item.id]?.result).length} done · {checklist.filter(item => !inspectionDraft[item.id]?.result).length} left</p>}
          <div className="la-table-wrap"><table className="la-table"><thead><tr><th>Check</th><th>Result</th><th>Notes</th></tr></thead>
            <tbody>{visibleChecklistEntries.map(({ category, item }, index) => {
                const draft = inspectionDraft[item.id] || {}
                const previousCategory = visibleChecklistEntries[index - 1]?.category
                return <>{category !== previousCategory && <tr key={`${category}-heading`} className="la-inspection-category"><th colSpan="3">{category}</th></tr>}<tr key={item.id} className={draft.result === 'Issue Found' ? 'la-inspection-issue' : undefined}>
                  <td>{simpleChecklistLabel(item.item)}</td><td>
                    <select aria-label={`${simpleChecklistLabel(item.item)} result`} required value={draft.result || ''} onChange={event => setInspectionDraft(current => ({
                      ...current,
                      [item.id]: { result: event.target.value, note: event.target.value === 'Issue Found' ? current[item.id]?.note || '' : '' },
                    }))}>
                      <option value="">Choose result</option>{inspectionResults.map(result => <option key={result}>{result}</option>)}
                    </select>
                  </td><td>{draft.result === 'Issue Found'
                    ? <textarea aria-label={`${simpleChecklistLabel(item.item)} notes`} required maxLength={1000} value={draft.note || ''} onChange={event => setInspectionDraft(current => ({ ...current, [item.id]: { ...current[item.id], note: event.target.value } }))} placeholder="What needs fixing?" />
                    : <span className="la-form-note">—</span>}</td>
                </tr></>
              })}</tbody>
          </table>
          {!checklist.length && <div className="la-inline-empty">{inspectionLab ? <><p>The inspection API returned no checklist items for this laboratory. Checklist templates are provisioned by the updated Lab Assistant backend. After that backend is running, reload the laboratory data.</p><button type="button" className="la-text-button" disabled={loading} onClick={() => setRevision(value => value + 1)}>Reload laboratory checklist</button></> : 'Select a laboratory to load its checklist.'}</div>}</div>
          <Pagination currentPage={currentInspectionPage} totalPages={inspectionPageCount} pageSize={inspectionPageSize} onPageChange={setInspectionPage} recordCount={checklistEntries.length} firstRecord={firstInspectionRecord} lastRecord={lastInspectionRecord} recordLabel="safety items" />
          <div className="la-evidence"><label>Inspection photo evidence (optional) <input key={inspectionPhotoRevision} type="file" accept={photoTypes} onChange={event => {
            const file = event.target.files?.[0] || null
            if (file && (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
              setInspectionPhoto(null)
              setInspectionPhotoRevision(value => value + 1)
              setActionError('Choose a JPEG or PNG image no larger than 2 MB.')
              return
            }
            setInspectionPhoto(file)
          }} /></label></div>
        </form>
        <Records title="Inspection history" rows={displayRows(recentInspections)}
          columns={[[ 'Inspection', 'id' ], [ 'Laboratory', row => roomName(row.classroomId) ], [ 'Date', row => displayDate(row.date) ],
            [ 'Inspector', row => inspectionInspector(row.inspectorId, employee) ],
            [ 'Issues', () => '—' ], [ 'Status', statusCell ]]}
          action={row => <><button type="button" className="la-text-button" disabled={busy} onClick={() => runAction(() => labAssistantApi.inspectionDetails(row.id), '', setInspectionDetails)}>View results</button>
            {row.hasEvidence && <button type="button" className="la-text-button" disabled={busy} onClick={() => download('safety/inspections', row.id)}>Download evidence</button>}</>} />
        <p className="la-info-note" role="note">Issue counts are not included in the history summary; open an inspection to see its individual results. For other inspectors, the backend provides only their staff ID.</p>
      </>}

      {selectedLab && <dialog className="la-dialog" open><header><h2>{selectedLab.name}</h2><button className="la-icon-button" type="button" onClick={() => setSelectedLab(null)} aria-label="Close lab details">×</button></header>
        <dl><dt>Room</dt><dd>{selectedLab.room}</dd><dt>Block</dt><dd>{selectedLab.block || '—'}</dd><dt>Floor</dt><dd>{selectedLab.floor || '—'}</dd><dt>Capacity</dt><dd>{selectedLab.capacity ?? '—'}</dd><dt>Availability</dt><dd><Status value={selectedLab.availability} /></dd></dl>
      </dialog>}
      {inspectionDetails && <dialog className="la-dialog" open><header><h2>Inspection {inspectionDetails.id}</h2><button className="la-icon-button" type="button" onClick={() => setInspectionDetails(null)} aria-label="Close inspection results">×</button></header>
        <p className="la-inspection-detail-summary">{roomName(inspectionDetails.classroomId)} · {displayDate(inspectionDetails.date)} · {inspectionInspector(inspectionDetails.inspectorId, employee)} · {inspectionDetails.period}</p>
        <p className="la-inspection-detail-summary">Issues reported: {inspectionDetails.results.filter(result => ['Attention', 'Critical'].includes(result.status)).length}</p>
        <dl>{inspectionDetails.results.map(result => {
          const item = workspace.safety.find(candidate => String(candidate.id) === String(result.itemId))
          return <div key={result.itemId}><dt>{item?.item || `Item ${result.itemId}`}</dt><dd><Status value={inspectionResultLabel(result.status)} /> {result.note || '—'}</dd></div>
        })}</dl>
      </dialog>}
    </>}
    </>}
  </div>
}

function LaboratoryOperationsHub({ employee, initialSection, availableSections }) {
  const sections = availableSections?.length ? availableSections : ['practical-support', 'safety-inspection']
  const [section, setSection] = useState(sections.includes(initialSection) ? initialSection : sections[0])
  return <div className="la-operations-hub">
    <nav className="la-operations-tabs la-laboratories-tabs" role="tablist" aria-label="Laboratory Operations sections">
      {sections.includes('practical-support') && <button type="button" role="tab" aria-selected={section === 'practical-support'} className={section === 'practical-support' ? 'is-active' : ''} onClick={() => setSection('practical-support')}>
        <FiClipboard aria-hidden="true" />Practical Session Support
      </button>}
      {sections.includes('safety-inspection') && <button type="button" role="tab" aria-selected={section === 'safety-inspection'} className={section === 'safety-inspection' ? 'is-active' : ''} onClick={() => setSection('safety-inspection')}>
        <FiShield aria-hidden="true" />Safety Inspection Checklist
      </button>}
    </nav>
    <LabAssistantWorkspace screen={section} employee={employee} />
  </div>
}

export default function LabAssistantOperations({ screen, employee, initialSection = 'practical-support', availableSections }) {
  return screen === 'laboratory-operations'
    ? <LaboratoryOperationsHub employee={employee} initialSection={initialSection} availableSections={availableSections} />
    : <LabAssistantWorkspace screen={screen} employee={employee} />
}
