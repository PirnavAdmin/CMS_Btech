import {
  API_BASE_URL,
  apiAssetUrl,
  authenticatedRequest,
  facultyApi,
  facultyAttendanceApi,
  facultyDocumentApi,
  facultyLeaveApi,
  facultyPayrollApi,
  facultyProfileApi,
  profileApi,
} from '../../api/apiEndpoints.js'
import { getAuthStorage, getUserCollegeId, rememberUserDesignation } from '../../auth/auth.js'
import { attendanceStatusLabel, localAttendanceDate, normalizeAttendanceRow } from '../../utils/facultyAttendance.js'
import { calculateDuration, formatTime12, pad } from '../portals/facultySelfAttendanceCalculations.js'
import { isCheckInDateAllowed } from './staffAttendanceUtils.js'
import { normalizeDocumentCategory } from './staffDocumentsStore.js'

export const STAFF_SYNC_EVENT = 'cms-staff-portal-sync'
const STAFF_OPS_PREFIX = 'cms-staff-ops-v2'
const WEEKLY_OFF_DAYS = new Set([0, 6])

const safeStorage = () => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export const todayIso = (date = new Date()) => localAttendanceDate(date)

export const monthKeyOf = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}`

export const monthLabelOf = (monthKey) => {
  const [y, m] = String(monthKey || monthKeyOf()).split('-').map(Number)
  if (!y || !m) return String(monthKey || '')
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

export const shiftMonthKey = (monthKey, delta) => {
  const [y, m] = String(monthKey || monthKeyOf()).split('-').map(Number)
  const next = new Date(y || new Date().getFullYear(), (m || 1) - 1 + delta, 1)
  return monthKeyOf(next)
}

export const addDaysIso = (iso, days) => {
  const [y, m, d] = String(iso || todayIso()).split('-').map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1)
  dt.setDate(dt.getDate() + days)
  return todayIso(dt)
}

export const mondayOfIso = (iso) => {
  const [y, m, d] = String(iso || todayIso()).split('-').map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1)
  const offset = (dt.getDay() + 6) % 7
  return addDaysIso(todayIso(dt), -offset)
}

export const calculateInclusiveDays = (fromIso, toIso) => {
  if (!fromIso || !toIso || toIso < fromIso) return 0
  const start = new Date(`${fromIso}T12:00:00`)
  const end = new Date(`${toIso}T12:00:00`)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0
  return Math.floor((end.getTime() - start.getTime()) / 86400000) + 1
}

export const formatElapsedDuration = (checkInStr, now = new Date()) => {
  if (!checkInStr) return ''
  const nowStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`
  const result = calculateDuration(checkInStr, nowStr)
  if (!result) return ''
  const secs = pad(now.getSeconds())
  return `${result.hours}h ${pad(result.minutes)}m ${secs}s`
}

export const shiftWindowForDesignation = (designation = '', department = '') => {
  const text = `${designation} ${department}`.toLowerCase()
  if (/night|security|warden/.test(text)) {
    return { name: 'Rotational / Campus Shift', window: '08:00 AM – 04:00 PM', start: '08:00', end: '16:00' }
  }
  if (/librar/.test(text)) {
    return { name: 'Library Operations Shift', window: '08:30 AM – 05:00 PM', start: '08:30', end: '17:00' }
  }
  if (/lab|technician|chemistry|physics|workshop/.test(text)) {
    return { name: 'Morning Lab Shift', window: '08:30 AM – 04:30 PM', start: '08:30', end: '16:30' }
  }
  return { name: 'General Institutional Shift', window: '09:00 AM – 05:00 PM', start: '09:00', end: '17:00' }
}

const isPositiveId = value => /^\d+$/.test(String(value ?? '').trim()) && Number(value) > 0
const sameId = (a, b) => String(a ?? '').trim() !== '' && String(a ?? '').trim() === String(b ?? '').trim()

const extractRows = payload => {
  const data = payload?.data ?? payload
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.rows)) return data.rows
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.records)) return data.records
  if (Array.isArray(data?.data)) return data.data
  return []
}

const formatIsoDateTime = (value) => {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return String(value).slice(0, 10)
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function buildMonthlyAttendanceView(monthKey, rawRecords = [], leaveRequests = [], now = new Date()) {
  const [year, month] = String(monthKey || monthKeyOf(now)).split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const today = todayIso(now)

  const normalizedByDate = new Map()
  for (const row of rawRecords) {
    const normalized = normalizeAttendanceRow(row)
    if (normalized?.date) normalizedByDate.set(normalized.date, normalized)
  }

  const leaveByDate = new Map()
  for (const req of leaveRequests) {
    const status = String(req.status || '').trim()
    if (!['Approved', 'Pending'].includes(status)) continue
    const from = String(req.from || req.fromDate || '').slice(0, 10)
    const to = String(req.to || req.toDate || '').slice(0, 10)
    if (!from || !to) continue
    for (let cursor = from; cursor <= to && cursor <= `${monthKey}-${pad(daysInMonth)}`; cursor = addDaysIso(cursor, 1)) {
      if (cursor.startsWith(monthKey) && status === 'Approved') {
        leaveByDate.set(cursor, req)
      }
    }
  }

  const counts = {
    present: 0,
    late: 0,
    halfDay: 0,
    absent: 0,
    leave: 0,
    lop: 0,
    holiday: 0,
    weeklyOff: 0,
    notMarked: 0,
  }

  const records = []
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
    const iso = `${monthKey}-${pad(dayNum)}`
    const dt = new Date(year, month - 1, dayNum)
    const weekdayName = dt.toLocaleDateString('en-GB', { weekday: 'long' })
    const isWeekend = WEEKLY_OFF_DAYS.has(dt.getDay())
    const apiRecord = normalizedByDate.get(iso)
    const approvedLeave = leaveByDate.get(iso)

    let status = 'Not Marked'
    let checkIn = '—'
    let checkOut = '—'
    let hours = '—'
    let remarks = ''

    if (apiRecord) {
      status = attendanceStatusLabel(apiRecord.status || 'Present')
      checkIn = apiRecord.checkIn ? formatTime12(apiRecord.checkIn) : '—'
      checkOut = apiRecord.checkOut ? formatTime12(apiRecord.checkOut) : '—'
      if (apiRecord.checkIn && apiRecord.checkOut) {
        const dur = calculateDuration(apiRecord.checkIn, apiRecord.checkOut)
        hours = dur ? dur.formatted : '—'
      } else if (apiRecord.checkIn && iso === today) {
        hours = 'In shift'
      }
      remarks = apiRecord.remarks && apiRecord.remarks !== '-' ? apiRecord.remarks : 'Biometric / portal attendance recorded'
    } else if (approvedLeave) {
      status = 'On Leave'
      remarks = `${approvedLeave.leaveTypeName || approvedLeave.type || 'Leave'} · Approved`
    } else if (isWeekend) {
      status = 'Weekly off'
      remarks = `${weekdayName} Institutional Off`
    } else if (iso < today) {
      status = 'Not Marked'
      remarks = 'No attendance punch recorded'
    } else {
      status = iso === today ? 'Not Marked' : 'Scheduled'
      remarks = iso === today ? 'Awaiting check-in' : 'Upcoming working day'
    }

    const low = status.toLowerCase()
    if (low === 'present') counts.present += 1
    else if (low === 'late') counts.late += 1
    else if (low === 'half day') counts.halfDay += 1
    else if (low === 'absent') counts.absent += 1
    else if (low === 'on leave' || low === 'leave') counts.leave += 1
    else if (low === 'loss of pay' || low === 'lop') counts.lop += 1
    else if (low === 'holiday') counts.holiday += 1
    else if (low === 'weekly off') counts.weeklyOff += 1
    else if (low === 'not marked' && iso <= today) counts.notMarked += 1

    records.push({
      date: iso,
      day: weekdayName,
      dayNum,
      checkIn,
      checkOut,
      rawCheckIn: apiRecord?.checkIn || '',
      rawCheckOut: apiRecord?.checkOut || '',
      hours,
      status: status === 'On Leave' ? 'Leave' : status,
      remarks,
      attendanceId: apiRecord?.attendanceId || null,
    })
  }

  const attended = counts.present + counts.late + counts.halfDay * 0.5
  const workingTotal = counts.present + counts.late + counts.halfDay + counts.absent + counts.leave + counts.lop
  const percentage = workingTotal > 0 ? `${((attended / workingTotal) * 100).toFixed(1)}%` : '0.0%'
  const subtext = `${counts.present} Present · ${counts.late} Late · ${counts.absent} Absent · ${counts.leave} Leave`

  return {
    monthKey,
    monthLabel: monthLabelOf(monthKey),
    year,
    monthIndex: month - 1,
    totalDays: daysInMonth,
    firstDayOfWeek,
    counts,
    percentage,
    subtext,
    workingTotal,
    attended,
    records,
  }
}

export function buildDefaultDutyTemplates(department = 'Operations', designation = 'Staff') {
  const dept = department || 'Department Operations'
  const isLab = /lab|chem|phys|workshop|tech/i.test(`${designation} ${dept}`)
  if (isLab) {
    return {
      1: [
        { title: `${dept} setup & safety inspection`, start: '08:30', end: '10:30', location: `${dept} Bay 1`, tag: 'Lab Prep' },
        { title: 'Practical session technical support', start: '10:45', end: '13:00', location: `${dept} Main Lab`, tag: 'Practical Support' },
        { title: 'Equipment & consumables inventory check', start: '14:00', end: '16:15', location: `${dept} Store`, tag: 'Inventory' },
      ],
      2: [
        { title: 'Instrument calibration & morning readiness', start: '08:30', end: '10:30', location: `${dept} Main Lab`, tag: 'Calibration' },
        { title: 'Batch practical assistance', start: '10:45', end: '13:00', location: `${dept} Bay 2`, tag: 'Practical Support' },
        { title: 'Glassware & apparatus maintenance log', start: '14:00', end: '16:15', location: `${dept} Prep Room`, tag: 'Maintenance' },
      ],
      3: [
        { title: 'Reagent & workstation preparation', start: '08:30', end: '10:30', location: `${dept} Prep Room`, tag: 'Lab Prep' },
        { title: 'Practical session support', start: '10:45', end: '13:00', location: `${dept} Main Lab`, tag: 'Practical Support' },
        { title: 'Department safety & first-aid audit', start: '14:00', end: '16:00', location: `${dept} Wing`, tag: 'Safety' },
      ],
      4: [
        { title: 'Morning apparatus & power check', start: '08:30', end: '10:30', location: `${dept} Main Lab`, tag: 'Lab Prep' },
        { title: 'Student batch practical support', start: '10:45', end: '13:00', location: `${dept} Bay 1`, tag: 'Practical Support' },
        { title: 'Disposal & stock register update', start: '14:00', end: '16:00', location: `${dept} Store`, tag: 'Inventory' },
      ],
      5: [
        { title: 'Reagent & workbench readiness', start: '08:30', end: '10:30', location: `${dept} Prep Room`, tag: 'Lab Prep' },
        { title: 'Afternoon practical assistance', start: '10:45', end: '13:00', location: `${dept} Main Lab`, tag: 'Practical Support' },
        { title: 'Weekly lock-up & compliance register', start: '14:00', end: '16:30', location: `${dept} Main Lab`, tag: 'Compliance' },
      ],
    }
  }
  return {
    1: [
      { title: `${dept} morning desk & operations handover`, start: '09:00', end: '10:30', location: `${dept} Office`, tag: 'Operations' },
      { title: 'Department records & dispatch coordination', start: '11:00', end: '13:15', location: 'Admin Block', tag: 'Administration' },
      { title: 'Asset & facility inspection log', start: '14:15', end: '16:45', location: `${dept} Wing`, tag: 'Facility' },
    ],
    2: [
      { title: 'Daily register & requisition verification', start: '09:00', end: '11:00', location: `${dept} Office`, tag: 'Records' },
      { title: 'Inter-department support desk', start: '11:15', end: '13:15', location: 'Central Office', tag: 'Support' },
      { title: 'Vendor & maintenance ticket follow-up', start: '14:15', end: '16:45', location: `${dept} Office`, tag: 'Maintenance' },
    ],
    3: [
      { title: 'Weekly inventory & stock reconciliation', start: '09:00', end: '11:00', location: 'Central Store', tag: 'Inventory' },
      { title: 'Student & faculty service counter', start: '11:15', end: '13:15', location: `${dept} Counter`, tag: 'Support' },
      { title: 'Safety & compliance checklist review', start: '14:15', end: '16:30', location: `${dept} Wing`, tag: 'Safety' },
    ],
    4: [
      { title: 'Morning correspondence & circular filing', start: '09:00', end: '11:00', location: `${dept} Office`, tag: 'Administration' },
      { title: 'Room & resource readiness check', start: '11:15', end: '13:15', location: 'Academic Block', tag: 'Facility' },
      { title: 'Archive & digital register synchronization', start: '14:15', end: '16:45', location: `${dept} Office`, tag: 'Records' },
    ],
    5: [
      { title: 'Pending requisitions & dispatch closure', start: '09:00', end: '11:00', location: `${dept} Office`, tag: 'Operations' },
      { title: 'Weekly committee & briefing preparation', start: '11:15', end: '13:15', location: 'Conference Wing', tag: 'Briefing' },
      { title: 'Weekly closing register & lock-up', start: '14:15', end: '17:00', location: `${dept} Office`, tag: 'Compliance' },
    ],
  }
}

const opsStorageKey = (collegeId, userId) => `${STAFF_OPS_PREFIX}:${collegeId || '0'}:${userId || 'anon'}`

export function readStaffOpsState(collegeId, userId, department = '', designation = '') {
  const today = todayIso()
  const key = opsStorageKey(collegeId, userId)
  const store = safeStorage()
  try {
    const raw = store?.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        return {
          dutiesByDate: parsed.dutiesByDate || {},
          customDuties: Array.isArray(parsed.customDuties) ? parsed.customDuties : [],
          swapRequests: Array.isArray(parsed.swapRequests) ? parsed.swapRequests : [],
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          notices: Array.isArray(parsed.notices) ? parsed.notices : [],
          readNoticeIds: Array.isArray(parsed.readNoticeIds) ? parsed.readNoticeIds : [],
          acknowledgedNoticeIds: Array.isArray(parsed.acknowledgedNoticeIds) ? parsed.acknowledgedNoticeIds : [],
          pinnedNoticeIds: Array.isArray(parsed.pinnedNoticeIds) ? parsed.pinnedNoticeIds : [],
        }
      }
    }
  } catch { /* fallback to seeded operational state */ }

  const deptLabel = department || 'Campus Operations'
  const seed = {
    dutiesByDate: {},
    customDuties: [],
    swapRequests: [],
    tasks: [
      {
        id: 'task-1',
        title: `Verify daily readiness checklist for ${deptLabel}`,
        desc: 'Complete morning safety, equipment power, and workstation readiness verification before batch arrival.',
        by: 'Department In-Charge',
        assigned: addDaysIso(today, -1),
        due: today,
        priority: 'High',
        status: 'In Progress',
      },
      {
        id: 'task-2',
        title: 'Update consumables & stock movement register',
        desc: 'Reconcile issued stock against store ledger and flag low-threshold items for procurement.',
        by: 'Store Superintendent',
        assigned: addDaysIso(today, -2),
        due: addDaysIso(today, 1),
        priority: 'High',
        status: 'Pending',
      },
      {
        id: 'task-3',
        title: 'Inspect emergency safety & first-aid kit seals',
        desc: 'Confirm inspection tags and log updated expiry dates in the safety register.',
        by: 'Campus Safety Cell',
        assigned: addDaysIso(today, -1),
        due: addDaysIso(today, 3),
        priority: 'Normal',
        status: 'Pending',
      },
    ],
    notices: [
      {
        id: 'notice-welcome',
        title: `${deptLabel} Daily Shift & Safety Protocol`,
        dept: deptLabel,
        date: today,
        category: 'Safety',
        priority: 'High',
        pinned: true,
        summary: 'Ensure biometric or portal check-in at shift start and sign off the daily equipment safety register before check-out.',
        body: `All non-teaching personnel in ${deptLabel} are requested to complete daily check-in at shift start, verify safety readiness logs, and record check-out upon shift completion.`,
        file: '',
        source: 'circular',
      },
      {
        id: 'notice-attendance-policy',
        title: 'Real-Time Attendance & Leave Synchronization Active',
        dept: 'HR & Administration',
        date: addDaysIso(today, -1),
        category: 'Administrative',
        priority: 'Normal',
        pinned: false,
        summary: 'Your check-in/check-out punches and leave requests sync directly with institutional attendance & payroll records.',
        body: 'Non-teaching staff attendance punches and approved leave applications are reflected live across your portal dashboard, monthly register, and payroll computation.',
        file: '',
        source: 'circular',
      },
    ],
    readNoticeIds: ['notice-attendance-policy'],
    acknowledgedNoticeIds: [],
    pinnedNoticeIds: ['notice-welcome'],
  }

  try {
    store?.setItem(key, JSON.stringify(seed))
  } catch { /* ignore storage quota errors */ }
  return seed
}

export function writeStaffOpsState(collegeId, userId, nextState) {
  const key = opsStorageKey(collegeId, userId)
  try {
    safeStorage()?.setItem(key, JSON.stringify(nextState))
  } catch { /* ignore */ }
  broadcastStaffSync({ type: 'ops-updated', collegeId, userId })
}

let syncChannel = null
function getSyncChannel() {
  if (syncChannel || typeof BroadcastChannel === 'undefined') return syncChannel
  try {
    syncChannel = new BroadcastChannel(STAFF_SYNC_EVENT)
  } catch {
    syncChannel = null
  }
  return syncChannel
}

export function broadcastStaffSync(detail = {}) {
  try {
    getSyncChannel()?.postMessage({ ...detail, ts: Date.now() })
  } catch { /* ignore */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STAFF_SYNC_EVENT, { detail: { ...detail, ts: Date.now() } }))
  }
}

export function subscribeStaffSync(listener) {
  const channel = getSyncChannel()
  const onMessage = event => listener(event?.data || {})
  const onWindowEvent = event => listener(event?.detail || {})
  const onStorage = event => {
    if (event?.key && event.key.startsWith(STAFF_OPS_PREFIX)) listener({ type: 'storage', key: event.key })
  }
  channel?.addEventListener('message', onMessage)
  if (typeof window !== 'undefined') {
    window.addEventListener(STAFF_SYNC_EVENT, onWindowEvent)
    window.addEventListener('storage', onStorage)
  }
  return () => {
    channel?.removeEventListener('message', onMessage)
    if (typeof window !== 'undefined') {
      window.removeEventListener(STAFF_SYNC_EVENT, onWindowEvent)
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function buildDutiesForDate(iso, opsState, profile = {}, leaveRequests = []) {
  const today = todayIso()
  const dt = new Date(`${iso}T12:00:00`)
  const weekday = dt.getDay()
  const approvedLeave = leaveRequests.find(req => {
    const s = String(req.status || '')
    const from = String(req.from || req.fromDate || '').slice(0, 10)
    const to = String(req.to || req.toDate || '').slice(0, 10)
    return ['Approved', 'Pending'].includes(s) && from && to && iso >= from && iso <= to
  })

  if (approvedLeave) {
    return {
      dayKind: 'leave',
      dayLabel: approvedLeave.status === 'Approved' ? `On Leave (${approvedLeave.leaveTypeName || 'Approved'})` : 'Leave Requested (Pending)',
      duties: [],
    }
  }

  if (WEEKLY_OFF_DAYS.has(weekday)) {
    return { dayKind: 'off', dayLabel: 'Weekly off', duties: [] }
  }

  const templates = buildDefaultDutyTemplates(profile.department, profile.designation)
  const baseRows = (templates[weekday] || []).map((row, idx) => ({
    ...row,
    id: `${iso}-tpl-${idx}`,
    date: iso,
    inCharge: profile.reportingOfficer || `${profile.department || 'Department'} In-Charge`,
    source: 'template',
  }))

  const customRows = (opsState.customDuties || [])
    .filter(d => d.date === iso)
    .map(d => ({ ...d, source: 'custom' }))

  const overrides = opsState.dutiesByDate?.[iso] || {}
  const swapMap = new Map((opsState.swapRequests || []).map(s => [s.dutyId, s]))

  const duties = [...baseRows, ...customRows]
    .sort((a, b) => String(a.start).localeCompare(String(b.start)))
    .map((duty) => {
      const override = overrides[duty.id]
      const defaultStatus = iso < today ? 'Completed' : iso > today ? 'Upcoming' : 'Upcoming'
      const status = override?.status || defaultStatus
      const swap = swapMap.get(duty.id) || null
      return {
        ...duty,
        status,
        swapRequest: swap,
      }
    })

  return { dayKind: 'work', dayLabel: '', duties }
}

export function synthesizeLiveNotices(opsState, snapshot) {
  const readSet = new Set(opsState.readNoticeIds || [])
  const ackSet = new Set(opsState.acknowledgedNoticeIds || [])
  const pinSet = new Set(opsState.pinnedNoticeIds || [])
  const today = todayIso()

  const dynamicAlerts = []

  // Surface live pending/decided leave updates
  for (const req of (snapshot.leaveRequests || []).slice(0, 4)) {
    if (!req?.id) continue
    const status = String(req.status || '')
    if (['Approved', 'Rejected'].includes(status)) {
      dynamicAlerts.push({
        id: `sys-leave-${req.id}-${status}`,
        title: `Leave ${status}: ${req.leaveTypeName || 'Leave Request'}`,
        dept: 'HR & Leave Desk',
        date: String(req.decisionDate || req.applied || today).slice(0, 10),
        category: 'Administrative',
        priority: status === 'Rejected' ? 'High' : 'Info',
        pinned: false,
        summary: `${formatIsoDateTime(req.from)} to ${formatIsoDateTime(req.to)} (${req.days} day${Number(req.days) === 1 ? '' : 's'}) · ${req.rejectionReason || req.remarks || status}`,
        body: `Your ${req.leaveTypeName || 'leave'} application (${req.requestId || req.id}) from ${formatIsoDateTime(req.from)} to ${formatIsoDateTime(req.to)} was marked ${status}.${req.rejectionReason ? ` Reason: ${req.rejectionReason}` : ''}`,
        file: '',
        source: 'system',
      })
    }
  }

  // Surface upcoming meetings/events in next 7 days
  const nextWeek = addDaysIso(today, 7)
  for (const evt of (snapshot.meetingsAndEvents || [])) {
    if (evt.date >= today && evt.date <= nextWeek && evt.status !== 'Cancelled') {
      dynamicAlerts.push({
        id: `sys-event-${evt.kind}-${evt.apiId}`,
        title: `${evt.type}: ${evt.title}`,
        dept: evt.organizer || 'Campus Calendar',
        date: evt.date,
        category: 'Event',
        priority: evt.mandatory ? 'High' : 'Normal',
        pinned: false,
        summary: `${formatIsoDateTime(evt.date)} · ${evt.timeLabel} at ${evt.venue}`,
        body: `${evt.title} scheduled on ${formatIsoDateTime(evt.date)} (${evt.timeLabel}) at ${evt.venue}. Organizer: ${evt.organizer || 'Administration'}.`,
        file: '',
        source: 'system',
      })
    }
  }

  // Surface latest released payslip notification
  const latestPayslip = (snapshot.payslips || [])[0]
  if (latestPayslip) {
    dynamicAlerts.push({
      id: `sys-payroll-${latestPayslip.payrollId || latestPayslip.payrollMonth}`,
      title: `Payslip Available for ${latestPayslip.payrollMonth || monthKeyOf()}`,
      dept: 'Payroll & Accounts',
      date: String(latestPayslip.payDate || latestPayslip.paidAt || today).slice(0, 10),
      category: 'Administrative',
      priority: 'Info',
      pinned: false,
      summary: `Status: ${latestPayslip.status || 'Paid'} · Net salary ready in Payroll & Payslips.`,
      body: `Your salary record for ${latestPayslip.payrollMonth || monthKeyOf()} has status "${latestPayslip.status || 'Paid'}". View full earnings and deductions in Payroll & Payslips.`,
      file: '',
      source: 'system',
    })
  }

  const all = [...(opsState.notices || []), ...dynamicAlerts]
  const deduped = [...new Map(all.map(item => [item.id, item])).values()]
  return deduped
    .map(n => ({
      ...n,
      read: readSet.has(n.id),
      acknowledged: ackSet.has(n.id),
      pinned: Boolean(n.pinned || pinSet.has(n.id)),
    }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || String(b.date).localeCompare(String(a.date)))
}

async function resolveStaffIdentity() {
  const profile = await profileApi.getProfile()
  if (profile.designation) rememberUserDesignation(profile.designation)

  const collegeId = profile.collegeId || getUserCollegeId() || ''
  let facultyId = isPositiveId(profile.facultyId) ? String(profile.facultyId) : ''
  let facultyRecord = null

  // 1. Try faculty/search when user has directory view access
  if (!facultyId && isPositiveId(profile.id)) {
    const terms = [...new Set([profile.identifier, profile.email, profile.mobile, profile.fullName].filter(Boolean))]
    for (const search of terms) {
      try {
        const rows = await facultyApi.search({ search, pageNumber: 1, pageSize: 50, ...(collegeId ? { collegeId } : {}) }, { suppressApiFailureNotice: true, silentStatuses: [403, 404] })
        const match = rows.find(r => sameId(r.userId, profile.id) && (!collegeId || sameId(r.collegeId, collegeId)))
        if (match && isPositiveId(match.facultyId ?? match.id)) {
          facultyId = String(match.facultyId ?? match.id)
          facultyRecord = match
          break
        }
      } catch {
        // Directory endpoint may be restricted for non-teaching roles; fall back below.
        break
      }
    }
  }

  // 2. Fallback: own-user-scoped attendance/daily or leave/balances endpoints expose facultyId
  if (!facultyId) {
    const probes = await Promise.allSettled([
      facultyAttendanceApi.getDaily({ date: todayIso() }, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
      facultyLeaveApi.getBalances({}, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
      facultyPayrollApi.getPayslips({ month: monthKeyOf() }, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    ])
    for (const res of probes) {
      if (res.status !== 'fulfilled') continue
      const row = Array.isArray(res.value) ? res.value[0] : null
      const candidate = row?.facultyId ?? row?.FacultyId
      if (isPositiveId(candidate)) {
        facultyId = String(candidate)
        facultyRecord = row
        break
      }
    }
  }

  let extendedProfile = null
  if (facultyId) {
    const [detailRes, extRes] = await Promise.allSettled([
      facultyRecord?.facultyCode ? Promise.resolve(facultyRecord) : facultyApi.getById(facultyId).catch(() => null),
      facultyProfileApi.get(facultyId, { suppressApiFailureNotice: true, silentStatuses: [403, 404, 409] }),
    ])
    if (detailRes.status === 'fulfilled' && detailRes.value) facultyRecord = { ...facultyRecord, ...detailRes.value }
    if (extRes.status === 'fulfilled' && extRes.value) extendedProfile = extRes.value
  }

  const designation = profile.designation || facultyRecord?.designation || extendedProfile?.designation || 'Non-Teaching Staff'
  const department = profile.department || facultyRecord?.department || facultyRecord?.departmentName || extendedProfile?.departmentName || 'Campus Operations'
  const shift = shiftWindowForDesignation(designation, department)

  return {
    userId: String(profile.id || ''),
    facultyId,
    collegeId: String(collegeId || ''),
    collegeName: profile.collegeName || 'Digital Campus',
    employeeId: facultyRecord?.facultyCode || facultyRecord?.employeeId || profile.identifier || (facultyId ? `NTS-${facultyId}` : 'Not linked'),
    name: profile.fullName || getAuthStorage()?.getItem('btech-user-name') || 'Staff Member',
    role: 'Non-Teaching Staff',
    designation,
    department,
    departmentId: profile.departmentId || facultyRecord?.departmentId || '',
    employmentType: facultyRecord?.employmentType || 'Full Time · Non-Teaching',
    joiningDate: facultyRecord?.dateOfJoining || facultyRecord?.joiningDate ? formatIsoDateTime(facultyRecord.dateOfJoining || facultyRecord.joiningDate) : '—',
    qualification: facultyRecord?.qualification || extendedProfile?.qualification || '—',
    reportingOfficer: extendedProfile?.reportingOfficer || `${department} In-Charge`,
    shift: `${shift.name} (${shift.window})`,
    shiftWindow: shift,
    status: profile.status || 'Active',
    email: profile.email || facultyRecord?.officialEmail || '',
    mobile: profile.mobile || facultyRecord?.mobile || '',
    address: profile.address || '',
    houseNumber: profile.houseNumber || '',
    city: profile.city || '',
    district: profile.district || '',
    state: profile.state || '',
    pincode: profile.pincode || '',
    permanentAddress: profile.permanentAddress || '',
    permanentHouseNumber: profile.permanentHouseNumber || '',
    permanentCity: profile.permanentCity || '',
    permanentDistrict: profile.permanentDistrict || '',
    permanentState: profile.permanentState || '',
    permanentPincode: profile.permanentPincode || '',
    emergencyContactName: extendedProfile?.emergencyContactName || '',
    emergencyContactRelationship: extendedProfile?.emergencyContactRelationship || '',
    emergencyContactNumber: extendedProfile?.emergencyContactNumber || '',
    aboutMe: profile.bio || '',
    photoUrl: profile.profileImagePath ? apiAssetUrl(profile.profileImagePath) : '',
    lastLoginAt: profile.lastLoginAt || '',
    rawProfile: profile,
    rawFaculty: facultyRecord,
    rawExtendedProfile: extendedProfile,
  }
}

function normalizeLeaveRequestRow(row) {
  const from = String(row.from ?? row.fromDate ?? row.from_date ?? '').slice(0, 10)
  const to = String(row.to ?? row.toDate ?? row.to_date ?? '').slice(0, 10)
  const applied = String(row.applied ?? row.appliedOn ?? row.applied_on ?? row.createdAt ?? '').slice(0, 10) || from
  return {
    id: row.id ?? row.leaveRequestId ?? row.leave_request_id,
    requestId: row.requestId ?? row.requestCode ?? row.request_code ?? '',
    facultyId: row.facultyId ?? row.faculty_id,
    policyId: row.policyId ?? row.policy_id ?? '',
    typeId: row.typeId ?? row.leaveTypeId ?? row.leave_type_id ?? '',
    type: row.leaveTypeName || row.leaveTypeCode || row.type || 'Leave',
    leaveTypeName: row.leaveTypeName || row.type || 'Leave',
    leaveTypeCode: row.leaveTypeCode || '',
    policyName: row.policyName || '',
    from,
    to,
    days: Number(row.days ?? calculateInclusiveDays(from, to) ?? 0),
    applied,
    decisionDate: row.decisionDate ? String(row.decisionDate).slice(0, 10) : '',
    reason: row.reason || '',
    remarks: row.rejectionReason || row.remarks || '',
    rejectionReason: row.rejectionReason || '',
    status: row.status || 'Pending',
  }
}

function normalizeMeetingOrEvent(row, kind) {
  const startRaw = row.startDateTime ?? row.start ?? row.startDate ?? row.meetingDate ?? row.eventDate ?? ''
  const endRaw = row.endDateTime ?? row.end ?? row.endDate ?? startRaw
  const date = String(startRaw || '').slice(0, 10)
  const parseTime = (val, fallback) => {
    if (!val) return fallback
    const dt = new Date(val)
    if (Number.isFinite(dt.getTime())) return `${pad(dt.getHours())}:${pad(dt.getMinutes())}`
    const m = String(val).match(/(\d{2}:\d{2})/)
    return m ? m[1] : fallback
  }
  const start = parseTime(startRaw, '10:00')
  const end = parseTime(endRaw, '11:00')
  const statusRaw = String(row.status || (kind === 'meeting' ? 'Scheduled' : 'Published'))
  const status = statusRaw.charAt(0).toUpperCase() + statusRaw.slice(1).toLowerCase()
  return {
    id: `${kind}-${row.meetingId ?? row.eventId ?? row.id}`,
    apiId: row.meetingId ?? row.eventId ?? row.id,
    kind,
    title: row.title || row.meetingTitle || row.eventName || 'Campus Activity',
    type: kind === 'meeting' ? (row.meetingType || 'Meeting') : (row.eventType || row.category || 'Event'),
    date,
    start,
    end,
    timeLabel: `${formatTime12(start)} – ${formatTime12(end)}`,
    venue: row.venue || row.location || row.roomName || 'Campus Venue',
    organizer: row.organizer || row.organizerName || row.departmentName || 'Administration',
    mandatory: Boolean(row.isMandatory ?? row.mandatory),
    status,
    registered: Boolean(row.isRegistered ?? row.registered),
    registrationId: row.registrationId || null,
    agenda: Array.isArray(row.agenda)
      ? row.agenda
      : typeof row.description === 'string' && row.description.trim()
        ? row.description.split(/\r?\n/).filter(Boolean)
        : row.agendaText
          ? [row.agendaText]
          : [],
  }
}

export async function fetchStaffPortalSnapshot({ monthKey = monthKeyOf() } = {}) {
  const identity = await resolveStaffIdentity()
  const today = todayIso()
  const [yr, mo] = monthKey.split('-').map(Number)
  const monthStart = `${monthKey}-01`
  const monthEnd = `${monthKey}-${pad(new Date(yr, mo, 0).getDate())}`
  const collegeQuery = identity.collegeId ? `?collegeId=${encodeURIComponent(identity.collegeId)}` : ''

  const apiHealth = {
    attendance: 'ok',
    leave: 'ok',
    payroll: 'ok',
    documents: 'ok',
    meetings: 'ok',
  }

  const [
    attendanceRes,
    leaveReqRes,
    leaveHistRes,
    leaveBalRes,
    leaveTypesRes,
    leavePoliciesRes,
    payslipsRes,
    salaryRes,
    docsRes,
    meetingsRes,
    eventsRes,
  ] = await Promise.allSettled([
    identity.facultyId
      ? facultyAttendanceApi.getAll({ facultyId: identity.facultyId, fromDate: monthStart, toDate: monthEnd })
      : Promise.resolve([]),
    facultyLeaveApi.getRequests({}, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    facultyLeaveApi.getHistory({}, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    facultyLeaveApi.getBalances(identity.facultyId ? { facultyId: identity.facultyId } : {}, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    facultyLeaveApi.getTypes({ status: 'Active' }, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    facultyLeaveApi.getPolicies({ status: 'Active' }, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    facultyPayrollApi.getPayslips({ month: monthKey }),
    facultyPayrollApi.getSalaryRecords({ month: monthKey }),
    identity.facultyId
      ? facultyDocumentApi.getAll(identity.facultyId)
      : Promise.resolve([]),
    authenticatedRequest(`${API_BASE_URL}/api/v1/meetings${collegeQuery}`, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
    authenticatedRequest(`${API_BASE_URL}/api/v1/events${collegeQuery}`, { suppressApiFailureNotice: true, silentStatuses: [403, 404] }),
  ])

  if (attendanceRes.status === 'rejected') {
    apiHealth.attendance = attendanceRes.reason?.status === 403
      ? 'restricted'
      : attendanceRes.reason?.message || 'Unavailable'
  }
  const rawAttendance = attendanceRes.status === 'fulfilled' ? extractRows(attendanceRes.value) : []

  if (leaveReqRes.status === 'rejected' && leaveBalRes.status === 'rejected') {
    apiHealth.leave = leaveReqRes.reason?.message || 'Unavailable'
  }
  const reqRows = leaveReqRes.status === 'fulfilled' ? extractRows(leaveReqRes.value) : []
  const histRows = leaveHistRes.status === 'fulfilled' ? extractRows(leaveHistRes.value) : []
  const leaveMap = new Map()
  for (const row of [...histRows, ...reqRows]) {
    const normalized = normalizeLeaveRequestRow(row)
    if (normalized.id != null) leaveMap.set(String(normalized.id), normalized)
  }
  const leaveRequests = [...leaveMap.values()].sort((a, b) => String(b.applied).localeCompare(String(a.applied)))

  const leaveBalancesRaw = leaveBalRes.status === 'fulfilled' ? extractRows(leaveBalRes.value) : []
  const leaveTypes = leaveTypesRes.status === 'fulfilled' ? extractRows(leaveTypesRes.value) : []
  const leavePolicies = leavePoliciesRes.status === 'fulfilled' ? extractRows(leavePoliciesRes.value) : []

  const leaveBalances = leaveBalancesRaw
    .filter(b => !identity.facultyId || sameId(b.facultyId, identity.facultyId))
    .filter(b => b.leaveTypeId || b.typeId || b.leaveTypeName)
    .map(b => {
      const entitled = Number(b.entitlement ?? 0)
      const used = Number(b.used ?? 0)
      const pending = Number(b.pending ?? 0)
      return {
        leaveTypeId: String(b.leaveTypeId ?? b.typeId ?? ''),
        policyId: String(b.policyId ?? ''),
        policyName: b.policyName || '',
        name: b.leaveTypeName || 'Leave',
        code: b.leaveTypeCode || '',
        payCategory: b.payCategory || 'Paid Leave',
        entitled,
        used,
        pending,
        left: Math.max(0, entitled - used - pending),
      }
    })

  if (payslipsRes.status === 'rejected' && salaryRes.status === 'rejected') {
    apiHealth.payroll = payslipsRes.reason?.message || 'Unavailable'
  }
  const payslips = payslipsRes.status === 'fulfilled' ? extractRows(payslipsRes.value) : []
  const salaryRecords = salaryRes.status === 'fulfilled' ? extractRows(salaryRes.value) : []

  if (docsRes.status === 'rejected') {
    apiHealth.documents = docsRes.reason?.status === 403 ? 'restricted' : (docsRes.reason?.message || 'Unavailable')
  }
  const documents = docsRes.status === 'fulfilled'
    ? extractRows(docsRes.value).map(doc => ({
        id: String(doc.facultyDocumentId ?? doc.id),
        name: doc.documentName || doc.originalFileName || doc.fileName || 'Document',
        type: normalizeDocumentCategory(doc.documentType),
        fileName: doc.originalFileName || doc.fileName || '',
        fileUrl: doc.fileUrl ? apiAssetUrl(doc.fileUrl) : doc.filePath ? apiAssetUrl(doc.filePath) : '',
        fileSize: doc.fileSize ? `${(Number(doc.fileSize) / (1024 * 1024)).toFixed(2)} MB` : '—',
        uploadDate: formatIsoDateTime(doc.createdAt || doc.uploadDate || doc.uploadedAt),
        expiryDate: doc.expiryDate ? formatIsoDateTime(doc.expiryDate) : '—',
        documentNumber: doc.documentNumber || '',
        remarks: doc.remarks || '',
        status: doc.isVerified === true || ['verified', 'approved'].includes(String(doc.verificationStatus || doc.status || '').toLowerCase())
          ? 'Verified'
          : ['rejected', 'declined'].includes(String(doc.verificationStatus || doc.status || '').toLowerCase())
            ? 'Rejected'
            : 'Pending',
      }))
    : []

  if (meetingsRes.status === 'rejected' && eventsRes.status === 'rejected') {
    apiHealth.meetings = meetingsRes.reason?.status === 403 ? 'restricted' : (meetingsRes.reason?.message || 'Unavailable')
  }
  const meetingsList = meetingsRes.status === 'fulfilled' ? extractRows(meetingsRes.value).map(r => normalizeMeetingOrEvent(r, 'meeting')) : []
  const eventsList = eventsRes.status === 'fulfilled' ? extractRows(eventsRes.value).map(r => normalizeMeetingOrEvent(r, 'event')) : []
  const meetingsAndEvents = [...meetingsList, ...eventsList].sort((a, b) => String(a.date).localeCompare(String(b.date)))

  const attendanceMonth = buildMonthlyAttendanceView(monthKey, rawAttendance, leaveRequests)
  let todayAttendanceRow = attendanceMonth.records.find(r => r.date === today) || null
  let todayAttendanceLoaded = monthKey.startsWith(today.slice(0, 7)) && attendanceRes.status === 'fulfilled'
  if (!monthKey.startsWith(today.slice(0, 7)) && identity.facultyId) {
    try {
      const todayRows = await facultyAttendanceApi.getAll({
        facultyId: Number(identity.facultyId),
        fromDate: today,
        toDate: today,
      })
      todayAttendanceRow = extractRows(todayRows)
        .map(normalizeAttendanceRow)
        .find(row => row.date === today && (!row.facultyId || sameId(row.facultyId, identity.facultyId))) || null
      todayAttendanceLoaded = true
    } catch {
      // Historical month views should not prevent check-in state from being shown.
      todayAttendanceRow = null
      todayAttendanceLoaded = false
    }
  }

  const opsState = readStaffOpsState(identity.collegeId, identity.userId, identity.department, identity.designation)
  const todayDutyState = buildDutiesForDate(today, opsState, identity, leaveRequests)

  const partialSnapshot = {
    identity,
    monthKey,
    attendanceMonth,
    rawAttendance,
    todayAttendance: {
      date: today,
      available: todayAttendanceLoaded,
      attendanceId: todayAttendanceRow?.attendanceId || null,
      checkedIn: Boolean(todayAttendanceRow?.rawCheckIn),
      checkInTime: todayAttendanceRow?.rawCheckIn ? formatTime12(todayAttendanceRow.rawCheckIn) : '',
      rawCheckIn: todayAttendanceRow?.rawCheckIn || '',
      checkedOut: Boolean(todayAttendanceRow?.rawCheckOut),
      checkOutTime: todayAttendanceRow?.rawCheckOut ? formatTime12(todayAttendanceRow.rawCheckOut) : '',
      rawCheckOut: todayAttendanceRow?.rawCheckOut || '',
      workedHours: todayAttendanceRow?.hours && !['—', 'In shift'].includes(todayAttendanceRow.hours) ? todayAttendanceRow.hours : '',
      status: todayAttendanceRow?.status || 'Not Marked',
    },
    leaveBalances,
    leaveRequests,
    leaveTypes,
    leavePolicies,
    payslips,
    salaryRecords,
    documents,
    meetingsAndEvents,
    opsState,
    todayDuties: todayDutyState.duties,
    todayDutyDay: todayDutyState,
    tasks: opsState.tasks || [],
    apiHealth,
  }

  const notices = synthesizeLiveNotices(opsState, partialSnapshot)
  const unreadNoticeCount = notices.filter(n => !n.read).length
  const totalLeaveLeft = leaveBalances.reduce((sum, b) => sum + Number(b.left || 0), 0)

  return {
    ...partialSnapshot,
    notices,
    unreadNoticeCount,
    totalLeaveLeft,
    syncedAt: new Date().toISOString(),
  }
}

export async function performStaffCheckIn(snapshot, requestedDate = todayIso()) {
  const today = todayIso()
  if (!isCheckInDateAllowed(requestedDate, today)) {
    throw new Error('Check-in is available for today only. Select today and try again.')
  }
  const facultyId = snapshot?.identity?.facultyId
  if (!isPositiveId(facultyId)) {
    throw new Error('Your account is not linked to a faculty employee record yet. Contact your administrator to enable attendance punch-in.')
  }
  let attendanceId = snapshot?.todayAttendance?.attendanceId
  if (!attendanceId) {
    try {
      const created = await facultyAttendanceApi.create({
        facultyId: Number(facultyId),
        attendanceDate: today,
        status: 'PRESENT',
      })
      attendanceId = created?.attendanceId ?? created?.attendance_id ?? created?.id
    } catch (err) {
      if (err?.status === 409) {
        const rows = await facultyAttendanceApi.getAll({ facultyId: Number(facultyId), fromDate: today, toDate: today })
        const existing = extractRows(rows).map(normalizeAttendanceRow).find(r => r.date === today)
        attendanceId = existing?.attendanceId
      } else {
        throw err
      }
    }
  }
  if (!attendanceId) throw new Error('Unable to locate or create today’s attendance record.')
  await facultyAttendanceApi.checkIn(attendanceId, { checkIn: new Date().toISOString() })
  broadcastStaffSync({ type: 'attendance-updated' })
  return attendanceId
}

export async function performStaffCheckOut(snapshot) {
  const attendanceId = snapshot?.todayAttendance?.attendanceId
  if (!attendanceId) throw new Error('Complete check-in before checking out.')
  await facultyAttendanceApi.checkOut(attendanceId, { checkOut: new Date().toISOString() })
  broadcastStaffSync({ type: 'attendance-updated' })
  return attendanceId
}

export async function submitStaffLeaveRequest(snapshot, { leaveTypeId, policyId, fromDate, toDate, reason }) {
  const facultyId = snapshot?.identity?.facultyId
  if (!isPositiveId(facultyId)) {
    throw new Error('Your account is not linked to a faculty employee record yet. Contact HR to link your employee profile before applying for leave.')
  }
  if (!fromDate || !toDate || toDate < fromDate) {
    throw new Error('Select a valid From Date and To Date (To Date must be on or after From Date).')
  }
  const days = calculateInclusiveDays(fromDate, toDate)
  if (days <= 0) throw new Error('Leave duration must be at least 1 day.')
  if (!String(reason || '').trim()) throw new Error('Enter a reason for your leave request.')

  // Resolve matching active policy if not explicitly supplied
  let resolvedPolicyId = policyId
  if (!resolvedPolicyId) {
    const policies = snapshot?.leavePolicies || []
    const matching = policies.find(p => {
      const pFrom = String(p.from || p.fromDate || '').slice(0, 10)
      const pTo = String(p.to || p.toDate || '').slice(0, 10)
      const applicable = String(p.applicableTo || '').toLowerCase()
      const typeOk = !applicable || applicable === 'both' || applicable.includes('non')
      const rangeOk = (!pFrom || fromDate >= pFrom) && (!pTo || toDate <= pTo)
      const hasType = !Array.isArray(p.entitlements) || p.entitlements.some(e => sameId(e.typeId ?? e.leaveTypeId, leaveTypeId))
      return typeOk && rangeOk && hasType
    }) || policies.find(p => {
      const applicable = String(p.applicableTo || '').toLowerCase()
      return !applicable || applicable === 'both' || applicable.includes('non')
    }) || policies[0]
    resolvedPolicyId = matching?.id ?? matching?.policyId ?? ''
  }

  if (!resolvedPolicyId || !leaveTypeId) {
    throw new Error('No active non-teaching leave policy covers the selected leave type and date range.')
  }

  const created = await facultyLeaveApi.createRequest({
    facultyId: Number(facultyId),
    policyId: String(resolvedPolicyId),
    leaveTypeId: String(leaveTypeId),
    fromDate,
    toDate,
    days,
    reason: String(reason).trim(),
  })
  broadcastStaffSync({ type: 'leave-updated' })
  return created
}

export async function updateStaffContactProfile(identity, draft) {
  const payload = {
    fullName: draft.fullName ?? identity.name,
    email: draft.email,
    mobile: draft.mobile,
    houseNumber: draft.houseNumber ?? identity.houseNumber ?? '',
    address: draft.currentAddress,
    city: draft.city ?? identity.city ?? '',
    district: draft.district ?? identity.district ?? '',
    state: draft.state ?? identity.state ?? '',
    pincode: draft.pincode ?? identity.pincode ?? '',
    permanentHouseNumber: draft.sameAsCurrent ? (draft.houseNumber ?? identity.houseNumber ?? '') : (draft.permanentHouseNumber ?? identity.permanentHouseNumber ?? ''),
    permanentAddress: draft.sameAsCurrent ? draft.currentAddress : draft.permanentAddress,
    permanentCity: draft.sameAsCurrent ? (draft.city ?? identity.city ?? '') : (draft.permanentCity ?? identity.permanentCity ?? ''),
    permanentDistrict: draft.sameAsCurrent ? (draft.district ?? identity.district ?? '') : (draft.permanentDistrict ?? identity.permanentDistrict ?? ''),
    permanentState: draft.sameAsCurrent ? (draft.state ?? identity.state ?? '') : (draft.permanentState ?? identity.permanentState ?? ''),
    permanentPincode: draft.sameAsCurrent ? (draft.pincode ?? identity.pincode ?? '') : (draft.permanentPincode ?? identity.permanentPincode ?? ''),
    bio: draft.aboutMe ?? identity.aboutMe ?? '',
  }
  const updated = await profileApi.updateProfile(payload)

  // Also sync extended faculty profile emergency contacts when linked
  if (isPositiveId(identity.facultyId) && (draft.emergencyContactName || draft.emergencyContactNumber)) {
    try {
      await facultyProfileApi.update(identity.facultyId, {
        address: draft.currentAddress,
        emergencyContactName: draft.emergencyContactName,
        emergencyContactRelation: draft.emergencyContactRelationship,
        emergencyContactNumber: draft.emergencyContactNumber,
      })
    } catch { /* Non-fatal if extended faculty profile isn't initialized yet */ }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('btech-profile-updated', { detail: updated }))
  }
  broadcastStaffSync({ type: 'profile-updated' })
  return updated
}

export async function registerStaffForEvent(eventId, identity) {
  const collegeQuery = identity?.collegeId ? `?collegeId=${encodeURIComponent(identity.collegeId)}` : ''
  const result = await authenticatedRequest(`${API_BASE_URL}/api/v1/events/${encodeURIComponent(eventId)}/registrations${collegeQuery}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      participantType: 'FACULTY',
      userId: Number(identity.userId),
      facultyId: isPositiveId(identity.facultyId) ? Number(identity.facultyId) : undefined,
      participantName: identity.name,
    }),
  })
  broadcastStaffSync({ type: 'meetings-updated' })
  return result
}
