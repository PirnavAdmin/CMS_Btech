import { useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiArrowRight, FiCalendar, FiCheckCircle, FiGrid, FiPackage, FiPlus, FiSearch, FiTool } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import { labAssistantApi } from './labAssistantApi.js'
import { createLabTimetableDemoWeek, LAB_TIMETABLE_DEMO_LABS } from './labTimetableDemoData.js'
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
const initialIssue = { classroomId: '', equipmentId: '', category: '', priority: 'Medium', description: '', photo: null }
const initialStock = { id: '', quantity: '1', reason: '' }
const emptyEquipment = { name: '', assetCode: '', brand: '', model: '', serial: '', quantity: '1', classroomId: '', condition: 'Good', availability: 'Available', purchaseDate: '', description: '' }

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
      <tbody>{visibleRows.map(row => <tr key={rowKey(row)}>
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
const timetableColumns = [
  ['Day', 'day'], ['Date', row => displayDate(row.date)], ['Session Time', 'time'], ['Subject', 'subject'], ['Batch', 'batch'],
  ['Faculty', 'faculty'], ['Laboratory', 'lab'], ['Students', 'students'], ['Status', statusCell],
  ['Source', row => <span className={`la-timetable-source ${row.origin === 'local' ? 'is-local' : row.origin === 'demo' ? 'is-demo' : ''}`}>{row.origin === 'demo' ? 'Demo' : row.origin === 'local' ? 'Local' : 'Server'}</span>],
]
const sessionKey = row => `${row.date}-${row.id}`
const initialTimetableDraft = date => ({ id: '', date, subject: '', subjectCode: '', batch: '', startTime: '', endTime: '', faculty: '', classroomId: '', roomNumber: '', students: '', sessionType: 'Practical', status: 'Scheduled', remarks: '' })
const localTimetableKey = employee => `cms-lab-assistant-local-timetable-v1:${encodeURIComponent(String(employee?.userId || employee?.employeeId || employee?.email || 'staff'))}`
const demoSeedKey = key => `${key}:demo-weeks`
const readLocalTimetables = key => {
  try {
    const rows = JSON.parse(window.localStorage.getItem(key) || '[]')
    return Array.isArray(rows) ? rows.filter(row => row && ['local', 'demo'].includes(row.origin) && row.id) : []
  } catch { return [] }
}
const readDemoWeeks = key => {
  try { const weeks = JSON.parse(window.localStorage.getItem(demoSeedKey(key)) || '[]'); return Array.isArray(weeks) ? weeks : [] } catch { return [] }
}
const field = (record, ...keys) => keys.map(key => record?.[key]).find(value => value !== undefined && value !== null)
const normalizeLaboratories = records => Array.isArray(records) ? records.map(record => ({
  ...record,
  id: field(record, 'id', 'Id', 'classroomId', 'ClassroomId', 'laboratoryId', 'LaboratoryId'),
  name: field(record, 'name', 'Name', 'laboratoryName', 'LaboratoryName', 'classroomName', 'ClassroomName') || '',
  room: field(record, 'room', 'Room', 'roomNumber', 'RoomNumber') || '',
  capacity: field(record, 'capacity', 'Capacity', 'maximumCapacity', 'MaximumCapacity'),
})).filter(laboratory => laboratory.id !== undefined && laboratory.name) : []
const normalizeWorkspace = result => {
  let payload = result
  while (payload?.data && typeof payload.data === 'object') payload = payload.data
  const laboratories = field(payload, 'laboratories', 'Laboratories', 'labs', 'Labs')
  return { ...payload, laboratories: normalizeLaboratories(laboratories) }
}
const sessionDay = date => date ? new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)) : ''
const minutes = time => { const [hours, mins] = String(time || '').split(':').map(Number); return hours * 60 + mins }
const timetableConflict = (candidate, sessions, laboratories, ignoreId = '') => {
  const start = minutes(candidate.startTime), end = minutes(candidate.endTime)
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return 'End time must be later than start time.'
  const lab = laboratories.find(item => String(item.id) === String(candidate.classroomId))
  if (lab?.capacity && Number(candidate.students) > Number(lab.capacity)) return `Student count exceeds this laboratory capacity of ${lab.capacity}.`
  const overlap = sessions.filter(row => String(row.id) !== String(ignoreId) && row.date === candidate.date
    && start < minutes(String(row.endTime || '').slice(0, 5)) && end > minutes(String(row.startTime || '').slice(0, 5)))
  if (overlap.some(row => String(row.classroomId) === String(candidate.classroomId))) return 'This laboratory already has an overlapping session on this date.'
  if (overlap.some(row => String(row.faculty).trim().toLowerCase() === String(candidate.faculty).trim().toLowerCase())) return 'This faculty member already has an overlapping session on this date.'
  if (overlap.some(row => String(row.batch).trim().toLowerCase() === String(candidate.batch).trim().toLowerCase())) return 'This batch already has an overlapping session on this date.'
  return ''
}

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
    <section className="la-shortcuts la-card" aria-label={`${employee?.department || 'Laboratory'} workspace`}>
      <h2>Workspace</h2>
      {Object.entries(panels).map(([key, [label]]) => <Link key={key} to={`/staff-portal/${key}`}><span>{label}</span><FiArrowRight /></Link>)}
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
  const [dayFilter, setDayFilter] = useState('')
  const [batchFilter, setBatchFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const [revision, setRevision] = useState(0)
  const [issue, setIssue] = useState(null)
  const [equipmentDraft, setEquipmentDraft] = useState(null)
  const [equipmentErrors, setEquipmentErrors] = useState({})
  const [issueContext, setIssueContext] = useState('')
  const [stockRequest, setStockRequest] = useState(null)
  const [selectedLab, setSelectedLab] = useState(null)
  const [selectedSession, setSelectedSession] = useState(null)
  const [inspectionLab, setInspectionLab] = useState('')
  const [inspectionPeriod, setInspectionPeriod] = useState('Daily')
  const [inspectionDraft, setInspectionDraft] = useState({})
  const [inspectionPhoto, setInspectionPhoto] = useState(null)
  const [inspectionPhotoRevision, setInspectionPhotoRevision] = useState(0)
  const [inspectionDetails, setInspectionDetails] = useState(null)
  const [remarks, setRemarks] = useState({})
  const [timetableFormOpen, setTimetableFormOpen] = useState(false)
  const [timetableDraft, setTimetableDraft] = useState(() => initialTimetableDraft(today))
  const [timetableFormError, setTimetableFormError] = useState('')
  const [editingTimetableId, setEditingTimetableId] = useState('')
  const [localTimetables, setLocalTimetables] = useState(() => readLocalTimetables(localTimetableKey(employee)))
  const [localTimetableStorageKey, setLocalTimetableStorageKey] = useState(() => localTimetableKey(employee))
  const [demoSeededWeeks, setDemoSeededWeeks] = useState(() => readDemoWeeks(localTimetableKey(employee)))


  const timetable = screen === 'lab-timetable'
  const date = timetable ? weekly ? weekStart(selectedDate) : selectedDate : today
  const days = timetable && weekly ? 7 : 1
  const workspaceKey = `${employee?.userId || ''}:${date}:${days}`
  const [loadedKey, setLoadedKey] = useState('')
  const workspace = loadedKey === workspaceKey ? data : null
  const currentLocalTimetableKey = localTimetableKey(employee)
  const actualLaboratories = workspace?.laboratories || []
  const demoMode = Boolean(workspace && !actualLaboratories.length)
  const timetableLabs = workspace ? actualLaboratories.length ? actualLaboratories : demoMode ? LAB_TIMETABLE_DEMO_LABS : [] : []
  const formLaboratories = useMemo(() => {
    if (!editingTimetableId) return timetableLabs
    const editing = localTimetables.find(row => String(row.id) === String(editingTimetableId))
    if (!String(editing?.classroomId || '').startsWith('demo-lab-') || timetableLabs.some(lab => String(lab.id) === String(editing.classroomId))) return timetableLabs
    const selectedDemoLab = LAB_TIMETABLE_DEMO_LABS.find(lab => String(lab.id) === String(editing.classroomId))
    return selectedDemoLab ? [...timetableLabs, selectedDemoLab] : timetableLabs
  }, [editingTimetableId, localTimetables, timetableLabs])
  useEffect(() => {
    if (localTimetableStorageKey !== currentLocalTimetableKey) {
      setLocalTimetableStorageKey(currentLocalTimetableKey)
      setLocalTimetables(readLocalTimetables(currentLocalTimetableKey))
      setDemoSeededWeeks(readDemoWeeks(currentLocalTimetableKey))
    }
  }, [currentLocalTimetableKey, localTimetableStorageKey])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    labAssistantApi.workspace(date, days, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setData(normalizeWorkspace(result))
      setLoadedKey(workspaceKey)
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error.status === 403
        ? 'Laboratory Operations view permission is required. Ask your college admin for access.'
        : error.message || 'Unable to load the laboratory workspace.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [date, days, workspaceKey, revision])

  const demoWeek = weekStart(selectedDate)
  useEffect(() => {
    if (!timetable || !demoMode || demoSeededWeeks.includes(demoWeek)) return
    const samples = createLabTimetableDemoWeek(demoWeek)
    const sampleIds = new Set(samples.map(row => String(row.id)))
    const next = [...localTimetables.filter(row => !sampleIds.has(String(row.id))), ...samples]
    const seeded = [...demoSeededWeeks, demoWeek]
    setLocalTimetables(next)
    setDemoSeededWeeks(seeded)
    try {
      window.localStorage.setItem(currentLocalTimetableKey, JSON.stringify(next))
      window.localStorage.setItem(demoSeedKey(currentLocalTimetableKey), JSON.stringify(seeded))
    } catch {
      setActionError('Demo timetable data is available for this visit, but browser storage could not persist it.')
    }
  }, [timetable, demoMode, demoWeek, demoSeededWeeks, localTimetables, currentLocalTimetableKey])

  const rooms = useMemo(() => new Map([...timetableLabs, ...LAB_TIMETABLE_DEMO_LABS].map(room => [String(room.id), room])), [timetableLabs])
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

  const openTimetableCreate = () => {
    setEditingTimetableId('')
    setTimetableDraft(initialTimetableDraft(selectedDate))
    setTimetableFormError('')
    setActionError('')
    setTimetableFormOpen(true)
  }
  const openTimetableEdit = row => {
    if (!['local', 'demo'].includes(row.origin)) {
      setActionError('This session comes from the backend timetable and is read-only for Lab Incharge accounts.')
      return
    }
    setEditingTimetableId(String(row.id))
    setTimetableDraft({ ...initialTimetableDraft(row.date), ...row, startTime: String(row.startTime || '').slice(0, 5), endTime: String(row.endTime || '').slice(0, 5), classroomId: String(row.classroomId || ''), students: String(row.students ?? '') })
    setTimetableFormError('')
    setTimetableFormOpen(true)
  }
  const saveTimetable = event => {
    event.preventDefault()
    setTimetableFormError('')
    if (!formLaboratories.length) return setTimetableFormError('No assigned laboratories are available. Ask your college administrator to assign a laboratory before creating a session.')
    const required = ['date','subject','batch','startTime','endTime','faculty','classroomId']
    if (required.some(key => !String(timetableDraft[key] ?? '').trim())) return setTimetableFormError('Complete all required fields before saving.')
    if (!formLaboratories.some(lab => String(lab.id) === String(timetableDraft.classroomId))) return setTimetableFormError('Select an available laboratory before saving.')
    const dateValue = new Date(`${timetableDraft.date}T12:00:00`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(timetableDraft.date) || Number.isNaN(dateValue.getTime()) || dateValue.toISOString().slice(0, 10) !== timetableDraft.date) return setTimetableFormError('Choose a valid session date.')
    if (minutes(timetableDraft.endTime) <= minutes(timetableDraft.startTime)) return setTimetableFormError('End time must be later than start time.')
    if (timetableDraft.students !== '' && (!Number.isInteger(Number(timetableDraft.students)) || Number(timetableDraft.students) < 1)) return setTimetableFormError('Student count must be a positive whole number.')
    const conflict = timetableConflict(timetableDraft, [...timetableSessions, ...localTimetables], formLaboratories, editingTimetableId)
    if (conflict) return setTimetableFormError(conflict)
    const laboratory = formLaboratories.find(item => String(item.id) === String(timetableDraft.classroomId))
    const id = editingTimetableId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const existingLocal = localTimetables.find(row => String(row.id) === String(editingTimetableId))
    const session = {
      ...timetableDraft, id, origin: existingLocal?.origin || 'local', day: sessionDay(timetableDraft.date),
      time: `${timetableDraft.startTime} - ${timetableDraft.endTime}`,
      classroomId: String(timetableDraft.classroomId), lab: laboratory?.name || '',
      roomNumber: timetableDraft.roomNumber || laboratory?.room || '',
      students: timetableDraft.students === '' ? '' : Number(timetableDraft.students),
    }
    const next = editingTimetableId
      ? localTimetables.map(row => String(row.id) === String(editingTimetableId) ? session : row)
      : [...localTimetables, session]
    try {
      window.localStorage.setItem(currentLocalTimetableKey, JSON.stringify(next))
      setLocalTimetables(next)
      setTimetableFormOpen(false)
      setEditingTimetableId('')
      setSelectedDate(session.date)
      setMessage(`Session ${editingTimetableId ? 'updated' : 'saved'} on this device. It has not been sent to the server.`)
    } catch {
      setTimetableFormError('This browser could not save the session locally. Check available browser storage and try again.')
    }
  }
  const deleteTimetable = row => {
    if (!window.confirm(`Delete the ${row.subject} session on ${displayDate(row.date)}?`)) return
    if (!['local', 'demo'].includes(row.origin)) {
      setActionError('This session comes from the backend timetable and is read-only for Lab Incharge accounts.')
      return
    }
    const next = localTimetables.filter(item => String(item.id) !== String(row.id))
    try {
      window.localStorage.setItem(currentLocalTimetableKey, JSON.stringify(next))
      setLocalTimetables(next)
      setMessage('Local timetable session deleted from this device.')
      setActionError('')
    } catch { setActionError('This browser could not update the saved local sessions. No session was deleted.') }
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
    && (!status || (row.status || row.availability) === status))
  const dashboard = screen === 'dashboard'
  const [title, description] = panels[screen] || [`Good day, ${employee?.name || 'Staff member'}`, 'Review your laboratory assignments, practical schedule, equipment, and safety activity.']
  const controlsDisabled = busy || loading || Boolean(loadError)
  const timetableSessions = workspace?.timetable || []
  const allTimetableSessions = [...timetableSessions, ...localTimetables]
  const filterLaboratories = [...new Map([
    ...timetableLabs,
    ...allTimetableSessions.filter(row => String(row.classroomId || '').startsWith('demo-lab-'))
      .map(row => LAB_TIMETABLE_DEMO_LABS.find(lab => String(lab.id) === String(row.classroomId))).filter(Boolean),
  ].map(lab => [String(lab.id), lab])).values()]
  const subjectOptions = [...new Set(allTimetableSessions.map(row => row.subject).filter(Boolean))]
  const batchOptions = [...new Set(allTimetableSessions.map(row => row.batch).filter(Boolean))]
  const facultyOptions = [...new Set(allTimetableSessions.map(row => row.faculty).filter(Boolean))]
  const monday = weekStart(selectedDate)
  const saturday = new Date(`${monday}T00:00:00Z`)
  saturday.setUTCDate(saturday.getUTCDate() + 5)
  const saturdayDate = saturday.toISOString().slice(0, 10)
  const weekDays = Array.from({ length: 6 }, (_, index) => {
    const dateValue = new Date(`${monday}T00:00:00Z`)
    dateValue.setUTCDate(dateValue.getUTCDate() + index)
    return { day: new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(dateValue), date: dateValue.toISOString().slice(0, 10) }
  })
  const timetableRows = allTimetableSessions.filter(row => (!weekly ? row.date === selectedDate : row.date >= monday && row.date <= saturdayDate)
    && (!labFilter || String(row.classroomId) === labFilter) && (!facultyFilter || row.faculty === facultyFilter)
    && (!dayFilter || String(row.day).toLowerCase() === dayFilter.toLowerCase())
    && (!batchFilter || row.batch === batchFilter) && (!subjectFilter || row.subject === subjectFilter)
    && (!status || row.status === status)
    && (!query.trim() || [row.subject,row.subjectCode,row.batch,row.faculty,row.lab,row.status].some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()))))
    .sort((a,b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || '').localeCompare(String(b.startTime || '')))

  return <div className="la-page">
    <header className="la-heading">
      <div><p className="la-eyebrow">{employee?.department || 'Laboratory'}</p><h1>{title}</h1><p>{description}</p></div>
      {dashboard && <Link className="la-button" to="/staff-portal/my-laboratories">My laboratories <FiArrowRight /></Link>}
      {screen === 'practical-support' && <Link className="la-button" to="/staff-portal/lab-timetable"><FiCalendar /> View Lab Timetable</Link>}
      {timetable && <button className="la-button" type="button" disabled={busy} onClick={openTimetableCreate}><FiPlus /> Add Timetable</button>}
      {screen === 'equipment-inventory' && <div className="la-heading-actions"><button className="la-button la-button-secondary" type="button" disabled={controlsDisabled || !workspace?.equipment.length} onClick={() => setIssue(initialIssue)}><FiPlus /> Report issue</button><button className="la-button" type="button" disabled={controlsDisabled || !workspace?.laboratories.length} onClick={() => { setEquipmentErrors({}); setEquipmentDraft({ ...emptyEquipment, classroomId: String(workspace?.laboratories[0]?.id || '') }) }}><FiPlus /> Add Equipment</button></div>}
      {screen === 'maintenance-requests' && <button className="la-button" type="button" disabled={controlsDisabled} onClick={() => { setIssue(initialIssue); setActionError(''); setMessage('') }}><FiPlus /> Report issue</button>}
      {screen === 'stock-management' && <button className="la-button" type="button" disabled={controlsDisabled} onClick={() => setStockRequest(initialStock)}><FiPlus /> Request stock</button>}
    </header>

    {loadError && <div className="la-timetable-error" role="alert"><p>{loadError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
    {loading && <p role="status">Loading laboratory records…</p>}
    {actionError && <p className="la-timetable-error" role="alert">{actionError}</p>}
    {message && <p className="la-success" role="status">{message}</p>}

    {timetable && <div className="la-toolbar la-timetable-filters">
      <label>Date <input type="date" value={selectedDate} onChange={event => { if (event.target.value) setSelectedDate(event.target.value) }} /></label>
      <label>View <select value={weekly ? 'weekly' : 'daily'} onChange={event => setWeekly(event.target.value === 'weekly')}><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
      <label>Laboratory <select value={labFilter} onChange={event => setLabFilter(event.target.value)}><option value="">All laboratories</option>{filterLaboratories.map(room => <option key={room.id} value={room.id}>{room.name}{String(room.id).startsWith('demo-lab-') ? ' · Demo' : ''}</option>)}</select></label>
      <label>Faculty <select value={facultyFilter} onChange={event => setFacultyFilter(event.target.value)}><option value="">All faculty</option>{facultyOptions.map(faculty => <option key={faculty}>{faculty}</option>)}</select></label>
      <label>Day <select value={dayFilter} onChange={event => setDayFilter(event.target.value)}><option value="">All days</option>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map(day => <option key={day}>{day}</option>)}</select></label>
      <label>Batch <select value={batchFilter} onChange={event => setBatchFilter(event.target.value)}><option value="">All batches</option>{batchOptions.map(batch => <option key={batch}>{batch}</option>)}</select></label>
      <label>Subject <select value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}><option value="">All subjects</option>{subjectOptions.map(subject => <option key={subject}>{subject}</option>)}</select></label>
      <label>Status <select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{['Scheduled','Completed','Cancelled'].map(value => <option key={value}>{value}</option>)}</select></label>
    </div>}

    {workspace && <>
      {dashboard && <Dashboard data={workspace} employee={employee} />}
      {['my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management'].includes(screen) && <div className="la-toolbar">
        <label className="la-search"><FiSearch /><input type="search" aria-label="Search records" placeholder="Search records…" value={query} onChange={event => setQuery(event.target.value)} /></label>
        {!timetable && <label className="la-filter">Status <select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>
          {[...new Set(({ 'my-laboratories': workspace.laboratories, 'equipment-inventory': workspace.equipment,
            'maintenance-requests': workspace.maintenance, 'stock-management': workspace.stock }[screen] || []).map(row => row.status || row.availability).filter(Boolean))]
            .map(value => <option key={value}>{value}</option>)}</select></label>}
      </div>}

      {issue && <form className="la-card la-form" onSubmit={event => {
        event.preventDefault()
        if (!issue.equipmentId || !issue.category || issue.description.trim().length < 8) {
          setActionError('Choose a laboratory, equipment, and issue category, then enter a description of at least 8 characters.')
          return
        }
        const laboratory = workspace.laboratories.find(row => String(row.id) === issue.classroomId)
        const request = { ...issue, description: [`Laboratory: ${laboratory?.name || '—'}`, `Category: ${issue.category}`, issueContext, issue.description.trim()].filter(Boolean).join('\n\n') }
        runAction(() => labAssistantApi.maintenance(request), 'Maintenance request submitted.', () => { setIssue(null); setIssueContext('') })
      }}>
        <h2>Report equipment issue</h2>
        {issueContext && <p className="la-form-note">{issueContext} will be included in the maintenance request description.</p>}
        <div className="la-form-grid">
          <label>Laboratory <select required value={issue.classroomId} onChange={event => setIssue({ ...issue, classroomId: event.target.value, equipmentId: '' })}>
            <option value="">Select laboratory</option>{workspace.laboratories.map(lab => <option key={lab.id} value={lab.id}>{lab.name}{lab.room ? ` · ${lab.room}` : ''}</option>)}
          </select></label>
          <label>Equipment <select required value={issue.equipmentId} disabled={!issue.classroomId} onChange={event => setIssue({ ...issue, equipmentId: event.target.value })}>
            <option value="">Select equipment</option>{workspace.equipment.filter(item => {
              const lab = workspace.laboratories.find(row => String(row.id) === issue.classroomId)
              return lab && String(item.location || '').trim().toLowerCase() === String(lab.name || '').trim().toLowerCase()
            }).map(item => <option key={item.id} value={item.id}>{item.assetCode} · {item.name} · {item.location}</option>)}
          </select></label>
          <label>Issue category <select required value={issue.category} onChange={event => setIssue({ ...issue, category: event.target.value })}><option value="">Select category</option>{['Electrical', 'Mechanical', 'Safety', 'Calibration', 'Other'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Priority <select value={issue.priority} onChange={event => setIssue({ ...issue, priority: event.target.value })}>{['Low', 'Medium', 'High', 'Critical'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Issue photo <input type="file" accept={photoTypes} onChange={event => setIssue({ ...issue, photo: event.target.files?.[0] })} /></label>
          <label className="la-form-wide">Description <textarea required minLength={8} maxLength={2000} value={issue.description} onChange={event => setIssue({ ...issue, description: event.target.value })} /></label>
        </div>
        {!workspace.laboratories.length && <p className="la-form-note">No assigned laboratories are available. Ask your college administrator to assign a laboratory.</p>}
        {issue.classroomId && !workspace.equipment.some(item => {
          const lab = workspace.laboratories.find(row => String(row.id) === issue.classroomId)
          return lab && String(item.location || '').trim().toLowerCase() === String(lab.name || '').trim().toLowerCase()
        }) && <p className="la-form-note">No equipment is registered for this laboratory. Add equipment before reporting an issue.</p>}
        <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => { setIssue(null); setIssueContext('') }}>Cancel</button><button className="la-button" disabled={controlsDisabled}>Submit request</button></div>
      </form>}

      {equipmentDraft && <dialog className="la-dialog la-equipment-dialog" open aria-labelledby="equipment-dialog-title">
        <header><div><h2 id="equipment-dialog-title">{equipmentDraft.id ? 'Edit equipment' : 'Add equipment'}</h2><p>Register equipment in one of your assigned laboratories.</p></div><button className="la-icon-button" type="button" aria-label="Close equipment form" onClick={() => setEquipmentDraft(null)}>×</button></header>
        <form className="la-form" noValidate onSubmit={event => {
          event.preventDefault()
          const draft = equipmentDraft
          const errors = {}
          for (const [key, label] of [['name', 'Equipment Name'], ['assetCode', 'Asset ID'], ['classroomId', 'Laboratory'], ['condition', 'Equipment Condition'], ['availability', 'Availability']]) if (!String(draft[key] || '').trim()) errors[key] = `${label} is required.`
          const quantity = Number(draft.quantity)
          if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = 'Quantity must be a positive whole number.'
          const duplicate = workspace.equipment.some(row => String(row.assetCode || '').trim().toLowerCase() === draft.assetCode.trim().toLowerCase() && String(row.id) !== String(draft.id || ''))
          if (duplicate) errors.assetCode = 'This Asset ID is already in use.'
          setEquipmentErrors(errors)
          if (Object.keys(errors).length) return
          const payload = { name: draft.name.trim(), assetCode: draft.assetCode.trim(), brand: draft.brand.trim(), model: draft.model.trim(), serial: draft.serial.trim(), quantity, classroomId: Number(draft.classroomId), condition: draft.condition, availability: draft.availability, purchaseDate: draft.purchaseDate || null, description: draft.description.trim() || null }
          runAction(() => draft.id ? labAssistantApi.updateEquipment(draft.id, payload) : labAssistantApi.createEquipment(payload), draft.id ? 'Equipment updated.' : 'Equipment saved.', () => { setEquipmentDraft(null); setEquipmentErrors({}) })
        }}>
          <div className="la-form-grid">
            {[
              ['name', 'Equipment Name', 'text'], ['assetCode', 'Asset ID', 'text'], ['brand', 'Brand', 'text'], ['model', 'Model', 'text'], ['serial', 'Serial Number', 'text'], ['quantity', 'Quantity', 'number'],
            ].map(([key, label, type]) => <label key={key}>{label}{['name', 'assetCode', 'quantity'].includes(key) && <span aria-hidden="true"> *</span>}<input aria-label={label} type={type} min={type === 'number' ? '1' : undefined} step={type === 'number' ? '1' : undefined} value={equipmentDraft[key]} onChange={event => { setEquipmentDraft({ ...equipmentDraft, [key]: event.target.value }); setEquipmentErrors({ ...equipmentErrors, [key]: '' }) }} aria-invalid={Boolean(equipmentErrors[key])} />{equipmentErrors[key] && <small className="la-field-error">{equipmentErrors[key]}</small>}</label>)}
            <label>Laboratory <span aria-hidden="true">*</span><select aria-label="Laboratory" value={equipmentDraft.classroomId} onChange={event => { setEquipmentDraft({ ...equipmentDraft, classroomId: event.target.value }); setEquipmentErrors({ ...equipmentErrors, classroomId: '' }) }}><option value="">Select laboratory</option>{workspace.laboratories.map(lab => <option key={lab.id} value={lab.id}>{lab.name}{lab.room ? ` · ${lab.room}` : ''}</option>)}</select>{equipmentErrors.classroomId && <small className="la-field-error">{equipmentErrors.classroomId}</small>}</label>
            <label>Equipment Condition <span aria-hidden="true">*</span><select value={equipmentDraft.condition} onChange={event => setEquipmentDraft({ ...equipmentDraft, condition: event.target.value })}>{['Good', 'Needs Repair', 'Damaged', 'Under Maintenance'].map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Availability <span aria-hidden="true">*</span><select value={equipmentDraft.availability} onChange={event => setEquipmentDraft({ ...equipmentDraft, availability: event.target.value })}>{['Available', 'In Use', 'Unavailable'].map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Purchase Date<input type="date" value={equipmentDraft.purchaseDate} onChange={event => setEquipmentDraft({ ...equipmentDraft, purchaseDate: event.target.value })} /></label>
            <label className="la-form-wide">Description<textarea maxLength={2000} value={equipmentDraft.description} onChange={event => setEquipmentDraft({ ...equipmentDraft, description: event.target.value })} /></label>
          </div>
          <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setEquipmentDraft(null)}>Cancel</button><button className="la-button" disabled={busy}>{equipmentDraft.id ? 'Save Changes' : 'Save Equipment'}</button></div>
        </form>
      </dialog>}

      {stockRequest && <form className="la-card la-form" onSubmit={event => {
        event.preventDefault()
        runAction(() => labAssistantApi.stockRequest(stockRequest.id, { quantity: Number(stockRequest.quantity), reason: stockRequest.reason }),
          'Stock request submitted.', () => setStockRequest(null))
      }}>
        <h2>Request consumables</h2>
        <div className="la-form-grid">
          <label>Stock item <select required value={stockRequest.id} onChange={event => setStockRequest({ ...stockRequest, id: event.target.value })}><option value="">Select an item</option>
            {workspace.stock.map(item => <option key={item.id} value={item.id}>{item.item} · {roomName(item.classroomId)}</option>)}</select></label>
          <label>Quantity <input required type="number" min="1" max="100000" step="1" value={stockRequest.quantity} onChange={event => setStockRequest({ ...stockRequest, quantity: event.target.value })} /></label>
          <label className="la-form-wide">Reason <textarea required minLength={5} maxLength={1000} value={stockRequest.reason} onChange={event => setStockRequest({ ...stockRequest, reason: event.target.value })} /></label>
        </div>
        <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setStockRequest(null)}>Cancel</button><button className="la-button" disabled={controlsDisabled}>Submit request</button></div>
      </form>}

      {screen === 'my-laboratories' && <Records title={title} rows={displayRows(workspace.laboratories)}
        columns={[[ 'Laboratory', 'name' ], [ 'Block', 'block' ], [ 'Floor', 'floor' ], [ 'Room', 'room' ], [ 'Capacity', 'capacity' ], [ 'Availability', row => <Status value={row.availability} /> ]]}
        empty="No assigned laboratories match this view."
        action={row => <button type="button" className="la-text-button" onClick={() => setSelectedLab(row)}>View details</button>} />}
      {timetable && <p className="la-timetable-local-note">Sessions marked <strong>Demo</strong> or <strong>Local</strong> are stored only in this browser and are not part of the server timetable.</p>}
      {timetable && demoMode && <p className="la-timetable-demo-banner" role="status">Demonstration mode: no assigned laboratories were returned. Demo laboratories and sample sessions are shown; actual lab records are unchanged.</p>}
      {timetable && (weekly
        ? <section className="la-week-calendar" aria-label="Weekly laboratory timetable">{weekDays.map(({ day, date: dayDate }) => {
            const sessions = timetableRows.filter(row => row.date === dayDate)
            return <article className="la-week-day" key={dayDate}>
              <header><strong>{day}</strong><span>{displayDate(dayDate)}</span></header>
              <div className="la-week-sessions">{sessions.map(row => <div className={`la-week-session status-${String(row.status || 'scheduled').toLowerCase()}`} key={sessionKey(row)}>
                <div className="la-week-session-top"><time>{row.time || `${String(row.startTime || '').slice(0, 5)} - ${String(row.endTime || '').slice(0, 5)}`}</time><Status value={row.status} /></div>
                <strong>{row.subject}</strong><span>{row.faculty}</span><span>{row.batch}</span>
                <small>{row.lab || roomName(row.classroomId)} · {row.roomNumber || rooms.get(String(row.classroomId))?.room || 'Room not specified'}</small>
                <div className="la-week-actions"><button type="button" className="la-text-button" onClick={() => setSelectedSession(row)}>View</button><button type="button" className="la-text-button" onClick={() => openTimetableEdit(row)}>Edit</button><button type="button" className="la-text-button la-danger-text" onClick={() => deleteTimetable(row)}>Delete</button></div>
              </div>)}{!sessions.length && <p className="la-week-empty">No sessions</p>}</div>
            </article>
          })}</section>
        : <Records title={title} columns={timetableColumns} rowKey={sessionKey} rows={timetableRows}
            action={row => <><button type="button" className="la-text-button" onClick={() => setSelectedSession(row)}>View</button><button type="button" className="la-text-button" onClick={() => openTimetableEdit(row)}>Edit</button><button type="button" className="la-text-button la-danger-text" onClick={() => deleteTimetable(row)}>Delete</button></>}
            empty="No sessions are scheduled for the selected date." />)}
      {timetableFormOpen && <div className="la-timetable-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTimetableFormOpen(false) }}>
        <section className="la-timetable-modal" role="dialog" aria-modal="true" aria-labelledby="la-timetable-modal-title">
          <header><div><h2 id="la-timetable-modal-title">{editingTimetableId ? 'Edit' : 'Add'} Timetable Session</h2><p>Set up a practical session in an assigned laboratory.</p></div><button type="button" className="la-icon-button" aria-label="Close" onClick={() => setTimetableFormOpen(false)}>×</button></header>
          <form onSubmit={saveTimetable}>
            <div className="la-timetable-form-grid">
              <label>Session Date <input required type="date" value={timetableDraft.date} onChange={event => setTimetableDraft(previous => ({ ...previous,date:event.target.value }))} /></label>
              <label>Day <input readOnly value={sessionDay(timetableDraft.date)} /></label>
              <label>Subject {subjectOptions.length ? <select required value={timetableDraft.subject} onChange={event => setTimetableDraft(previous => ({ ...previous,subject:event.target.value }))}><option value="">Select subject</option>{subjectOptions.map(value => <option key={value}>{value}</option>)}</select> : <input required value={timetableDraft.subject} onChange={event => setTimetableDraft(previous => ({ ...previous,subject:event.target.value }))} placeholder="Enter subject" />}</label>
              <label>Subject Code <input value={timetableDraft.subjectCode} onChange={event => setTimetableDraft(previous => ({ ...previous,subjectCode:event.target.value }))} /></label>
              <label>Batch {batchOptions.length ? <select required value={timetableDraft.batch} onChange={event => setTimetableDraft(previous => ({ ...previous,batch:event.target.value }))}><option value="">Select batch</option>{batchOptions.map(value => <option key={value}>{value}</option>)}</select> : <input required value={timetableDraft.batch} onChange={event => setTimetableDraft(previous => ({ ...previous,batch:event.target.value }))} placeholder="Enter batch" />}</label>
              <label>Start Time <input required type="time" value={timetableDraft.startTime} onChange={event => setTimetableDraft(previous => ({ ...previous,startTime:event.target.value }))} /></label>
              <label>End Time <input required type="time" value={timetableDraft.endTime} onChange={event => setTimetableDraft(previous => ({ ...previous,endTime:event.target.value }))} /></label>
              <label>Faculty <input required list="la-timetable-faculty-options" value={timetableDraft.faculty} onChange={event => setTimetableDraft(previous => ({ ...previous,faculty:event.target.value }))} placeholder="Enter faculty name" /><datalist id="la-timetable-faculty-options">{facultyOptions.map(value => <option key={value} value={value} />)}</datalist></label>
              <label>Laboratory <select aria-label="Laboratory" required disabled={loading || Boolean(loadError) || !formLaboratories.length} value={timetableDraft.classroomId} onChange={event => { const lab=formLaboratories.find(item => String(item.id)===event.target.value); setTimetableDraft(previous => ({ ...previous,classroomId:event.target.value,roomNumber:lab?.room || '' })) }}><option value="">{loading ? 'Loading laboratories...' : loadError ? 'Laboratories could not be loaded' : formLaboratories.length ? 'Select laboratory' : 'No laboratories available'}</option>{formLaboratories.map(lab => <option key={lab.id} value={lab.id}>{lab.name}{lab.room ? ` · ${lab.room}` : ''}{String(lab.id).startsWith('demo-lab-') ? ' · Demo' : ''}</option>)}</select>{demoMode && <small className="la-timetable-demo-label">Demo laboratory options · not institutional records</small>}{loadError && <span className="la-timetable-error" role="alert">Unable to load laboratories: {loadError}</span>}</label>
              <label>Room Number <input value={timetableDraft.roomNumber} onChange={event => setTimetableDraft(previous => ({ ...previous,roomNumber:event.target.value }))} /></label>
              <label>Student Count <input type="number" min="1" step="1" value={timetableDraft.students} onChange={event => setTimetableDraft(previous => ({ ...previous,students:event.target.value }))} /></label>
              <label>Session Type <select value={timetableDraft.sessionType} onChange={event => setTimetableDraft(previous => ({ ...previous,sessionType:event.target.value }))}><option>Practical</option><option>Lab Session</option></select></label>
              <label>Status <select value={timetableDraft.status} onChange={event => setTimetableDraft(previous => ({ ...previous,status:event.target.value }))}><option>Scheduled</option><option>Completed</option><option>Cancelled</option></select></label>
              <label className="la-timetable-form-wide">Remarks <textarea rows="3" value={timetableDraft.remarks} onChange={event => setTimetableDraft(previous => ({ ...previous,remarks:event.target.value }))} /></label>
            </div>
            <p className="la-timetable-api-note">Sessions created here are stored locally in this browser. They are not saved to the college server.</p>
            {timetableFormError && <p className="la-timetable-error" role="alert">{timetableFormError}</p>}
            <div className="la-form-actions"><button type="button" className="la-button la-button-secondary" onClick={() => setTimetableFormOpen(false)}>Cancel</button><button type="submit" className="la-button" disabled={controlsDisabled}>Save Session</button></div>
          </form>
        </section>
      </div>}
      {screen === 'equipment-inventory' && <Records title={title} rows={displayRows(workspace.equipment)}
        columns={[[ 'Asset ID', 'assetCode' ], [ 'Equipment', 'name' ], [ 'Brand / model', row => [row.brand, row.model].filter(Boolean).join(' ') || '—' ],
          [ 'Serial no.', 'serial' ], [ 'Qty', 'quantity' ], [ 'Laboratory', 'location' ], [ 'Condition', row => <Status value={row.condition} /> ], [ 'Availability', row => <Status value={row.availability} /> ], ['Purchase Date', row => displayDate(row.purchaseDate)], ['Description', 'description']]}
        empty={query || status ? 'No equipment records match your search or status filter.' : <div className="la-equipment-empty"><strong>No equipment has been added yet.</strong><span>Start building your laboratory inventory by adding your first equipment record.</span><button className="la-button" type="button" disabled={controlsDisabled || !workspace.laboratories.length} onClick={() => { setEquipmentErrors({}); setEquipmentDraft({ ...emptyEquipment, classroomId: String(workspace.laboratories[0]?.id || '') }) }}><FiPlus /> Add Equipment</button></div>}
        action={row => <><button type="button" className="la-text-button" disabled={controlsDisabled} onClick={() => { setEquipmentErrors({}); setEquipmentDraft({ ...emptyEquipment, ...row, classroomId: String(workspace.laboratories.find(lab => lab.name === row.location)?.id || ''), quantity: String(row.quantity || 1), purchaseDate: row.purchaseDate?.slice(0, 10) || '', description: row.description || '' }) }}>Edit</button><button type="button" className="la-text-button" disabled={controlsDisabled} onClick={() => setIssue({ ...initialIssue, equipmentId: String(row.id) })}>Report damage</button><button type="button" className="la-text-button la-danger-button" disabled={controlsDisabled} onClick={() => { if (window.confirm(`Delete ${row.name} (${row.assetCode})?`)) runAction(() => labAssistantApi.deleteEquipment(row.id), 'Equipment deleted.') }}>Delete</button></>} />}
      {screen === 'maintenance-requests' && <Records title="Maintenance history" rows={displayRows(workspace.maintenance)} empty="No maintenance requests have been submitted yet."
        columns={[[ 'Request', 'id' ], [ 'Equipment', 'item' ], [ 'Laboratory', 'lab' ], [ 'Priority', row => <Status value={row.priority} /> ], [ 'Reported', row => displayDate(row.reported) ],
          [ 'Technician', 'technician' ], [ 'Status', statusCell ], [ 'Issue', 'description' ], [ 'Resolution', 'resolution' ]]}
        action={row => row.hasImage && <button type="button" className="la-text-button" disabled={busy} onClick={() => download('maintenance', row.id)}>Download photo</button>} />}
      {screen === 'stock-management' && <>
        <Records title={title} rows={displayRows(workspace.stock)}
          columns={[[ 'Consumable', 'item' ], [ 'Laboratory', row => roomName(row.classroomId) ], [ 'Category', 'category' ], [ 'Available', 'available' ], [ 'Used', 'used' ], [ 'Minimum', 'minimum' ], [ 'Stock status', statusCell ]]}
          action={row => <button type="button" className="la-text-button" disabled={controlsDisabled || row.available < 1} onClick={() => runAction(() => labAssistantApi.stockUsage(row.id), `Recorded one unit of ${row.item} used.`)}>Record use</button>} />
        <Records title="Stock request history" rows={workspace.stockRequests}
          columns={[[ 'Request ID', 'id' ], [ 'Item', 'item' ], [ 'Quantity', 'quantity' ], [ 'Reason', 'reason' ], [ 'Requested', row => displayDate(row.requested) ], [ 'Status', statusCell ]]} />
      </>}

      {screen === 'practical-support' && <section className="la-practical-list">
        {workspace.timetable.length ? workspace.timetable.map(session => {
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
        <form className="la-card la-records" onSubmit={submitInspection}>
          <header className="la-records-header"><div><h2>Laboratory safety checklist</h2><p>{displayDate(today)} · Inspector: {employee?.name || 'Signed-in staff member'}</p></div>
            <label className="la-filter">Laboratory <select required value={inspectionLab} onChange={event => { setInspectionLab(event.target.value); setInspectionDraft({}) }}>
              <option value="">Select laboratory</option>{workspace.laboratories.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select></label>
            <label className="la-filter">Inspection <select value={inspectionPeriod} onChange={event => setInspectionPeriod(event.target.value)}><option>Daily</option><option>Monthly</option></select></label>
            <button className="la-button" disabled={controlsDisabled || !checklist.length}>Submit inspection</button>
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
        <Records title="Inspection history" rows={recentInspections}
          columns={[[ 'Inspection', 'id' ], [ 'Laboratory', row => roomName(row.classroomId) ], [ 'Date', row => displayDate(row.date) ], [ 'Type', 'period' ], [ 'Status', statusCell ], [ 'Items', 'items' ]]}
          action={row => <><button type="button" className="la-text-button" disabled={busy} onClick={() => runAction(() => labAssistantApi.inspectionDetails(row.id), '', setInspectionDetails)}>View results</button>
            {row.hasEvidence && <button type="button" className="la-text-button" disabled={busy} onClick={() => download('safety/inspections', row.id)}>Download evidence</button>}</>} />
      </>}

      {selectedLab && <dialog className="la-dialog" open><header><h2>{selectedLab.name}</h2><button className="la-icon-button" type="button" onClick={() => setSelectedLab(null)} aria-label="Close lab details">×</button></header>
        <dl><dt>Room</dt><dd>{selectedLab.room}</dd><dt>Block</dt><dd>{selectedLab.block || '—'}</dd><dt>Floor</dt><dd>{selectedLab.floor || '—'}</dd><dt>Capacity</dt><dd>{selectedLab.capacity ?? '—'}</dd><dt>Availability</dt><dd><Status value={selectedLab.availability} /></dd></dl>
      </dialog>}
      {selectedSession && <dialog className="la-dialog" open aria-labelledby="la-session-details-title"><header><div><h2 id="la-session-details-title">{selectedSession.subject}</h2><p>{selectedSession.day} · {displayDate(selectedSession.date)}</p></div><button className="la-icon-button" type="button" onClick={() => setSelectedSession(null)} aria-label="Close timetable session details">×</button></header>
        <dl><dt>Session time</dt><dd>{selectedSession.time || `${String(selectedSession.startTime || '').slice(0, 5)} - ${String(selectedSession.endTime || '').slice(0, 5)}`}</dd><dt>Subject code</dt><dd>{selectedSession.subjectCode || '—'}</dd><dt>Batch</dt><dd>{selectedSession.batch}</dd><dt>Faculty</dt><dd>{selectedSession.faculty}</dd><dt>Laboratory</dt><dd>{selectedSession.lab || roomName(selectedSession.classroomId)}</dd><dt>Room number</dt><dd>{selectedSession.roomNumber || rooms.get(String(selectedSession.classroomId))?.room || '—'}</dd><dt>Students</dt><dd>{selectedSession.students ?? '—'}</dd><dt>Session type</dt><dd>{selectedSession.sessionType || '—'}</dd><dt>Status</dt><dd><Status value={selectedSession.status} /></dd><dt>Remarks</dt><dd>{selectedSession.remarks || '—'}</dd><dt>Source</dt><dd>{selectedSession.origin === 'local' ? 'Local to this browser' : 'Server timetable'}</dd></dl>
      </dialog>}
      {inspectionDetails && <dialog className="la-dialog" open><header><h2>Inspection {inspectionDetails.id}</h2><button className="la-icon-button" type="button" onClick={() => setInspectionDetails(null)} aria-label="Close inspection results">×</button></header>
        <dl>{inspectionDetails.results.map(result => <div key={result.itemId}><dt>{workspace.safety.find(item => item.id === result.itemId)?.item || `Item ${result.itemId}`}</dt><dd><Status value={result.status} /> {result.note}</dd></div>)}</dl>
      </dialog>}
    </>}
  </div>
}
