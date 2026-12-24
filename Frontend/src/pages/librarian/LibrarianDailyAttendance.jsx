import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiBriefcase, FiCalendar, FiCheckCircle, FiCreditCard, FiDownload, FiLogIn, FiLogOut, FiPlus } from 'react-icons/fi'
import { useAcademic } from '../../context/AcademicContext'
import { call } from '../../services/scopedModulesService'
import PageHeader from '../../components/PageHeader'
import ViewDialog from '../../components/ViewDialog'
import { useLibrarianRefreshRegistration } from './LibrarianRefreshContext.jsx'
import LibrarianPayslips from './LibrarianPayslips.jsx'
import './LibrarianDailyAttendance.css'

const dateKey = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(value)
const shiftDateKey = (isoDate, deltaDays) => {
  const dt = new Date(`${isoDate}T12:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + deltaDays)
  return dt.toISOString().slice(0, 10)
}
const parseDateTime = value => {
  if (!value) return null
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? null : dt
}
const formatTime = value => {
  const dt = parseDateTime(value)
  return dt ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(dt) : '—'
}
const formatDate = value => {
  if (!value) return '—'
  const dt = new Date(`${String(value).slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(dt.getTime()) ? String(value) : new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(dt)
}
const workedDuration = (start, end, workedMinutes = null) => {
  if (typeof workedMinutes === 'number' && Number.isFinite(workedMinutes) && workedMinutes >= 0) {
    return `${Math.floor(workedMinutes / 60)}h ${String(workedMinutes % 60).padStart(2, '0')}m`
  }
  const startDt = parseDateTime(start)
  const endDt = parseDateTime(end)
  if (!startDt || !endDt) return '—'
  const minutes = Math.max(0, Math.floor((endDt - startDt) / 60000))
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}
const normalizeApprovedLeave = leave => {
  if (!leave) return null
  const from = String(leave.fromDate ?? leave.from ?? '').slice(0, 10)
  const to = String(leave.toDate ?? leave.to ?? '').slice(0, 10)
  const status = String(leave.status ?? 'Approved').trim()
  const isFullDay = typeof leave.isFullDay === 'boolean'
    ? leave.isFullDay
    : Boolean(from && to && (from !== to || Number(leave.days ?? 1) >= 1))
  return {
    ...leave,
    from,
    to,
    status,
    isFullDay,
    leaveLabel: leave.leaveTypeName || leave.leaveTypeCode || 'Approved Leave',
  }
}
const findApprovedFullDayLeaveForDate = (approvedLeaves, targetDate) => (
  approvedLeaves.find(leave => (
    leave
    && String(leave.status || 'Approved').toLowerCase() === 'approved'
    && leave.isFullDay
    && leave.from
    && leave.to
    && leave.from <= targetDate
    && leave.to >= targetDate
  )) || null
)
const attendanceStatus = (row, currentDate = '') => {
  if (row?.isOnLeave || row?.approvedLeave) {
    if (row?.checkOutAt && !row?.isOnLeave) return 'Completed'
    return 'On Leave'
  }
  if (row?.checkOutAt) return 'Completed'
  if (row?.checkInAt) return !row?.date || !currentDate || String(row.date).slice(0, 10) === currentDate ? 'On duty' : 'Incomplete'
  if (row?.status && String(row.status).toUpperCase() !== 'PRESENT') {
    if (String(row.status).toUpperCase() === 'ON_LEAVE' || String(row.status).toUpperCase() === 'ON LEAVE') return 'On Leave'
    return row.status
  }
  return 'Not checked in'
}
const escapeCsv = value => `"${String(value ?? '').replaceAll('"', '""')}"`
const isAbortError = error => error?.name === 'AbortError'

export default function LibrarianDailyAttendance({ defaultTab = 'attendance' }) {
  const { selectedCollegeId, selectedCollege } = useAcademic()
  const [activeTab, setActiveTab] = useState(defaultTab)
  const payslipsRefreshRef = useRef(null)
  const registerPayslipsRefresh = useCallback(fn => {
    payslipsRefreshRef.current = fn
    return () => { if (payslipsRefreshRef.current === fn) payslipsRefreshRef.current = null }
  }, [])
  useEffect(() => { setActiveTab(defaultTab) }, [defaultTab])
  const [now, setNow] = useState(() => new Date())
  const today = dateKey(now)
  const [records, setRecords] = useState([])
  const [serverApprovedLeaves, setServerApprovedLeaves] = useState(null)
  const [serverConflicts, setServerConflicts] = useState(null)
  const [profile, setProfile] = useState(null)
  const [leaves, setLeaves] = useState([])
  const [leaveOptions, setLeaveOptions] = useState([])
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [cancellingId, setCancellingId] = useState(null)
  const [feedback, setFeedback] = useState({ error: '', notice: '' })
  const [leaveLoadError, setLeaveLoadError] = useState('')
  const [modalError, setModalError] = useState('')
  const [confirmAction, setConfirmAction] = useState('')
  const [showLeaveForm, setShowLeaveForm] = useState(false)
  const [leaveDraft, setLeaveDraft] = useState({ optionKey: '', from: '', to: '', reason: '' })
  const [historyRange, setHistoryRange] = useState('30')
  const lock = useRef(false)
  const loadRequestRef = useRef(0)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const loadWorkday = useCallback(async (signal) => {
    const requestId = ++loadRequestRef.current
    if (!selectedCollegeId) {
      setRecords([])
      setServerApprovedLeaves(null)
      setServerConflicts(null)
      setLeaves([])
      setLeaveOptions([])
      setNotifications([])
      setProfile(null)
      setLeaveLoadError('')
      setLoading(false)
      return
    }
    setLoading(true)
    const rangeDays = Math.max(14, Number(historyRange) || 30)
    const monthStart = `${today.slice(0, 7)}-01`
    const rangeStart = shiftDateKey(today, -(rangeDays - 1))
    const fromDate = rangeStart < monthStart ? rangeStart : monthStart

    const [attRes, leavesRes, optionsRes, notifRes] = await Promise.allSettled([
      call('library/me/attendance', { query: { collegeId: selectedCollegeId, fromDate, toDate: today }, signal }),
      call('library/me/leaves', { query: { collegeId: selectedCollegeId }, signal, suppressApiFailureNotice: true }),
      call('library/me/leave-options', { query: { collegeId: selectedCollegeId }, signal, suppressApiFailureNotice: true }),
      call('library/me/notifications', { query: { collegeId: selectedCollegeId }, signal, suppressApiFailureNotice: true }),
    ])

    if (signal?.aborted || requestId !== loadRequestRef.current) return

    if (attRes.status === 'fulfilled') {
      const data = attRes.value?.data || {}
      setRecords(Array.isArray(data.records) ? data.records : [])
      setServerApprovedLeaves(Array.isArray(data.approvedLeaves) ? data.approvedLeaves.map(normalizeApprovedLeave).filter(Boolean) : null)
      setServerConflicts(Array.isArray(data.conflicts) ? data.conflicts : null)
      setProfile(data.profile || null)
      setFeedback(prev => (prev.error ? { ...prev, error: '' } : prev))
    } else if (!isAbortError(attRes.reason)) {
      setRecords([])
      setServerApprovedLeaves(null)
      setServerConflicts(null)
      setProfile(null)
      const attMsg = attRes.reason?.status === 404
        ? 'Librarian attendance endpoint was not found (404). Make sure the running API service is updated.'
        : (attRes.reason?.message || 'Unable to load attendance records.')
      setFeedback({ error: attMsg, notice: '' })
    }

    const leavesFailed = leavesRes.status === 'rejected' && !isAbortError(leavesRes.reason)
    const optionsFailed = optionsRes.status === 'rejected' && !isAbortError(optionsRes.reason)

    if (leavesRes.status === 'fulfilled') {
      setLeaves(Array.isArray(leavesRes.value?.data) ? leavesRes.value.data : [])
    } else if (!isAbortError(leavesRes.reason)) {
      setLeaves([])
    }

    if (optionsRes.status === 'fulfilled') {
      const opts = Array.isArray(optionsRes.value?.data) ? optionsRes.value.data : []
      setLeaveOptions(opts)
      setLeaveDraft(prev => {
        if (prev.optionKey && opts.some(opt => `${opt.policyId}::${opt.leaveTypeId}` === prev.optionKey)) return prev
        const first = opts[0]
        return { ...prev, optionKey: first ? `${first.policyId}::${first.leaveTypeId}` : '' }
      })
    } else if (!isAbortError(optionsRes.reason)) {
      setLeaveOptions([])
    }

    if (leavesFailed) {
      setLeaveLoadError(
        leavesRes.reason?.status === 404
          ? 'Librarian leave endpoint was not found (404). Make sure the running API service is updated.'
          : 'Unable to load leave requests right now.',
      )
    } else if (optionsFailed) {
      setLeaveLoadError(
        optionsRes.reason?.status === 404
          ? 'Librarian leave options endpoint was not found (404). Make sure the running API service is updated.'
          : 'Unable to load leave options right now.',
      )
    } else if (leavesRes.status === 'fulfilled' || optionsRes.status === 'fulfilled') {
      setLeaveLoadError('')
    }

    if (notifRes.status === 'fulfilled') {
      const items = Array.isArray(notifRes.value?.data) ? notifRes.value.data : []
      setNotifications(items.filter(n => n.notificationType === 'LEAVE_APPROVED' || n.notificationType === 'LEAVE_REJECTED').slice(0, 3))
    } else if (!isAbortError(notifRes.reason)) {
      setNotifications([])
    }

    setLoading(false)
  }, [selectedCollegeId, historyRange, today])

  const refreshWorkday = useCallback(
    () => activeTab === 'payslips' ? payslipsRefreshRef.current?.() : loadWorkday(),
    [activeTab, loadWorkday],
  )
  useLibrarianRefreshRegistration(refreshWorkday)

  useEffect(() => {
    const controller = new AbortController()
    loadWorkday(controller.signal)
    return () => controller.abort()
  }, [loadWorkday])

  const approvedLeaves = useMemo(() => {
    if (Array.isArray(serverApprovedLeaves)) return serverApprovedLeaves.filter(leave => leave.isFullDay)
    return leaves
      .map(normalizeApprovedLeave)
      .filter(leave => leave && String(leave.status).toLowerCase() === 'approved' && leave.isFullDay)
  }, [serverApprovedLeaves, leaves])

  const todayApprovedLeave = useMemo(
    () => findApprovedFullDayLeaveForDate(approvedLeaves, today),
    [approvedLeaves, today],
  )

  const attendanceConflicts = useMemo(() => {
    if (Array.isArray(serverConflicts)) return serverConflicts
    return records
      .filter(row => row?.checkInAt)
      .map(row => {
        const rowDate = String(row.date || '').slice(0, 10)
        const leave = findApprovedFullDayLeaveForDate(approvedLeaves, rowDate)
        return leave ? {
          date: rowDate,
          attendanceId: row.id,
          checkInAt: row.checkInAt,
          checkOutAt: row.checkOutAt,
          leaveRequestId: leave.id,
          requestId: leave.requestId,
          leaveTypeName: leave.leaveLabel,
          fromDate: leave.from,
          toDate: leave.to,
        } : null
      })
      .filter(Boolean)
  }, [serverConflicts, records, approvedLeaves])

  const todayRecord = useMemo(() => {
    const base = records.find(row => String(row?.date || '').slice(0, 10) === today) || {}
    return todayApprovedLeave ? { ...base, date: base.date || today, approvedLeave: todayApprovedLeave } : base
  }, [records, today, todayApprovedLeave])

  const rangeStart = shiftDateKey(today, -(Math.max(1, Number(historyRange) || 30) - 1))
  const history = useMemo(() => {
    const byDate = new Map()
    for (const row of records) {
      const d = String(row?.date || '').slice(0, 10)
      if (!d || d < rangeStart || d > today) continue
      const leave = findApprovedFullDayLeaveForDate(approvedLeaves, d)
      byDate.set(d, leave ? { ...row, date: d, approvedLeave: leave } : { ...row, date: d })
    }
    for (const leave of approvedLeaves) {
      if (!leave.from || !leave.to) continue
      let cursor = leave.from < rangeStart ? rangeStart : leave.from
      const end = leave.to > today ? today : leave.to
      while (cursor && cursor <= end) {
        if (!byDate.has(cursor)) {
          byDate.set(cursor, {
            id: `leave-${leave.id || leave.requestId || cursor}-${cursor}`,
            date: cursor,
            status: 'ON_LEAVE',
            isOnLeave: true,
            approvedLeave: leave,
            checkInAt: null,
            checkOutAt: null,
            workedMinutes: null,
          })
        }
        cursor = shiftDateKey(cursor, 1)
      }
    }
    return [...byDate.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)))
  }, [records, approvedLeaves, rangeStart, today])

  const monthPrefix = today.slice(0, 7)
  const monthRecords = useMemo(
    () => records.filter(row => String(row?.date || '').startsWith(monthPrefix)),
    [records, monthPrefix],
  )
  const presentDays = monthRecords.filter(row => row.checkInAt).length
  const completedDays = monthRecords.filter(row => row.checkInAt && row.checkOutAt).length
  const totalMinutes = monthRecords.reduce((sum, row) => {
    if (typeof row.workedMinutes === 'number' && Number.isFinite(row.workedMinutes) && row.workedMinutes >= 0) {
      return sum + row.workedMinutes
    }
    const startDt = parseDateTime(row.checkInAt)
    const endDt = parseDateTime(row.checkOutAt)
    return startDt && endDt ? sum + Math.max(0, Math.floor((endDt - startDt) / 60000)) : sum
  }, 0)

  const exportHistory = () => {
    const rows = [
      ['Date', 'Status', 'Check-in', 'Check-out', 'Hours'],
      ...history.map(row => [row.date, attendanceStatus(row, today), formatTime(row.checkInAt), formatTime(row.checkOutAt), workedDuration(row.checkInAt, row.checkOutAt, row.workedMinutes)]),
    ]
    const blob = new Blob([`\uFEFF${rows.map(row => row.map(escapeCsv).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `attendance-${today}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const applyLeave = async event => {
    event.preventDefault()
    if (!selectedCollegeId || submitting) return
    setModalError('')
    const [policyId, leaveTypeId] = String(leaveDraft.optionKey || '').split('::')
    if (!policyId || !leaveTypeId) {
      setModalError('No active leave policy is available for your account.')
      return
    }
    if (!leaveDraft.from || !leaveDraft.to || leaveDraft.to < leaveDraft.from || !leaveDraft.reason.trim()) {
      setModalError('Please select valid dates and enter a reason.')
      return
    }
    setSubmitting(true)
    try {
      const response = await call('library/me/leaves', {
        method: 'POST',
        query: { collegeId: selectedCollegeId },
        body: {
          policyId,
          leaveTypeId,
          fromDate: leaveDraft.from,
          toDate: leaveDraft.to,
          reason: leaveDraft.reason.trim(),
        },
      })
      setFeedback({ error: '', notice: response?.message || 'Leave request submitted successfully.' })
      setLeaveDraft(prev => ({ ...prev, from: '', to: '', reason: '' }))
      setShowLeaveForm(false)
      await loadWorkday()
    } catch (error) {
      setModalError(error?.message || 'Unable to submit leave request.')
    } finally {
      setSubmitting(false)
    }
  }

  const cancelLeave = async id => {
    if (!selectedCollegeId || cancellingId) return
    setCancellingId(id)
    setFeedback({ error: '', notice: '' })
    try {
      const response = await call(`library/me/leaves/${id}/cancel`, {
        method: 'PATCH',
        query: { collegeId: selectedCollegeId },
      })
      setFeedback({ error: '', notice: response?.message || 'Leave request cancelled.' })
      await loadWorkday()
    } catch (error) {
      setFeedback({ error: error?.message || 'Unable to cancel leave request.', notice: '' })
    } finally {
      setCancellingId(null)
    }
  }

  const punch = async action => {
    if (lock.current || !selectedCollegeId) return
    if (action === 'in' && todayApprovedLeave) {
      setFeedback({
        error: `Check-in is disabled on approved full-day leave (${todayApprovedLeave.leaveLabel}, ${formatDate(todayApprovedLeave.from)} – ${formatDate(todayApprovedLeave.to)}).`,
        notice: '',
      })
      setConfirmAction('')
      return
    }
    lock.current = true
    setSubmitting(true)
    setFeedback({ error: '', notice: '' })
    try {
      const endpoint = action === 'in' ? 'library/me/attendance/check-in' : 'library/me/attendance/check-out'
      const response = await call(endpoint, { method: 'POST', query: { collegeId: selectedCollegeId } })
      const row = response?.data
      const ts = action === 'in' ? row?.checkInAt : row?.checkOutAt
      setFeedback({
        error: '',
        notice: action === 'in'
          ? `Check-in recorded at ${formatTime(ts || new Date().toISOString())}.`
          : `Check-out recorded at ${formatTime(ts || new Date().toISOString())}.`,
      })
      setConfirmAction('')
      await loadWorkday()
    } catch (error) {
      setFeedback({ error: error?.message || 'Unable to record attendance right now.', notice: '' })
      setConfirmAction('')
    } finally {
      lock.current = false
      setSubmitting(false)
    }
  }

  const complete = Boolean(todayRecord.checkInAt && todayRecord.checkOutAt)
  const onApprovedLeaveToday = Boolean(todayApprovedLeave)
  const status = attendanceStatus(todayRecord, today)
  const liveWorked = todayRecord.checkInAt
    ? workedDuration(todayRecord.checkInAt, todayRecord.checkOutAt || now.toISOString(), todayRecord.checkOutAt ? todayRecord.workedMinutes : null)
    : '—'
  const checkInBlockedByLeave = onApprovedLeaveToday && !todayRecord.checkInAt

  return <main className="librarian-attendance">
    <div className={`librarian-attendance__intro${activeTab === 'payslips' ? ' is-single' : ''}`}>
      <PageHeader title={activeTab === 'payslips' ? 'My Payslips' : 'Attendance & Leave'} subtitle={activeTab === 'payslips' ? 'Review your monthly salary statements and download released PDF payslips.' : 'Track your workday, review attendance history, and manage leave requests.'} />
      {activeTab === 'attendance' && <section className="librarian-attendance__summary" aria-label="This month's attendance summary">
        <article><span>Days present</span><strong>{presentDays}</strong><small>This month</small></article>
        <article><span>Completed days</span><strong>{completedDays}</strong><small>Check-in and check-out recorded</small></article>
        <article><span>Hours recorded</span><strong>{Math.floor(totalMinutes / 60)}h {String(totalMinutes % 60).padStart(2, '0')}m</strong><small>Completed workdays</small></article>
        <article><span>Leave requests</span><strong>{leaves.length}</strong><small>Submitted to college</small></article>
      </section>}
    </div>
    <div className="librarian-attendance__tabs" role="tablist" aria-label="Attendance and payroll sections">
      <button type="button" role="tab" aria-selected={activeTab === 'attendance'} className={activeTab === 'attendance' ? 'is-active' : ''} onClick={() => setActiveTab('attendance')}>
        <FiCalendar aria-hidden="true" /> Attendance &amp; Leave
      </button>
      <button type="button" role="tab" aria-selected={activeTab === 'payslips'} className={activeTab === 'payslips' ? 'is-active' : ''} onClick={() => setActiveTab('payslips')}>
        <FiCreditCard aria-hidden="true" /> My Payslips
      </button>
    </div>
    {activeTab === 'payslips' ? <LibrarianPayslips onRegisterRefresh={registerPayslipsRefresh} showRefreshButton={false} /> : <>
    <div className="librarian-attendance__notice" role="note"><FiAlertCircle aria-hidden="true" /><span><strong>College attendance &amp; leave sync</strong><small>{profile?.employeeId ? `${profile.fullName || 'Staff'} (${profile.employeeId}) · ` : ''}Synced with {selectedCollege?.name || selectedCollege?.collegeName || 'the selected college'} for administration review.</small></span></div>
    {attendanceConflicts.length > 0 && <div className="librarian-attendance__notice" role="alert"><FiAlertCircle aria-hidden="true" /><span><strong>Attendance and approved leave conflict</strong><small>{attendanceConflicts.map(item => `${formatDate(item.date)}: recorded check-in (${formatTime(item.checkInAt)}) overlaps approved ${item.leaveTypeName} (${formatDate(item.fromDate)} – ${formatDate(item.toDate)})`).join(' · ')}. Existing records were preserved without modification.</small></span></div>}
    {feedback.notice && <p className="librarian-attendance__feedback is-success" role="status"><FiCheckCircle aria-hidden="true" />{feedback.notice}</p>}
    {feedback.error && <p className="librarian-attendance__feedback is-error" role="alert">{feedback.error}</p>}
    <section className="librarian-attendance__today" aria-labelledby="librarian-attendance-today">
      <div className="librarian-attendance__today-heading"><div><p className="librarian-attendance__eyebrow"><FiCalendar aria-hidden="true" /> TODAY'S ATTENDANCE</p><h2 id="librarian-attendance-today">{new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)}</h2></div><div className="librarian-attendance__live-clock"><span>Current time</span><strong>{formatTime(now.toISOString())}</strong></div></div>
      <div className="librarian-attendance__status-line"><span className={`librarian-attendance__status${onApprovedLeaveToday && !complete ? ' is-leave' : complete ? ' is-complete' : todayRecord.checkInAt ? ' is-active' : ''}`}><i />{status}</span><span className="librarian-attendance__status-caption">{loading ? 'Loading attendance status…' : checkInBlockedByLeave ? `On approved full-day leave (${todayApprovedLeave.leaveLabel}, ${formatDate(todayApprovedLeave.from)} – ${formatDate(todayApprovedLeave.to)}). Check-in is disabled.` : onApprovedLeaveToday ? `Approved full-day leave (${todayApprovedLeave.leaveLabel}, ${formatDate(todayApprovedLeave.from)} – ${formatDate(todayApprovedLeave.to)}) covers today alongside an earlier check-in.` : complete ? 'Your workday is recorded for today.' : todayRecord.checkInAt ? 'Your workday is in progress.' : 'Your attendance has not been recorded today.'}</span></div>
      <div className="librarian-attendance__metrics">
        <article><span>Check-in</span><strong>{formatTime(todayRecord.checkInAt)}</strong></article>
        <article><span>Check-out</span><strong>{formatTime(todayRecord.checkOutAt)}</strong></article>
        <article><span>{complete ? 'Hours worked' : todayRecord.checkInAt ? 'Time on duty' : 'Hours worked'}</span><strong>{liveWorked}</strong></article>
      </div>
      <div className="librarian-attendance__actions">
        <button type="button" className="is-primary" disabled={loading || submitting || !profile || Boolean(todayRecord.checkInAt) || onApprovedLeaveToday} onClick={() => setConfirmAction('in')}><FiLogIn aria-hidden="true" />{todayRecord.checkInAt ? 'Checked in' : 'Record check-in'}</button>
        <button type="button" disabled={loading || submitting || !profile || !todayRecord.checkInAt || Boolean(todayRecord.checkOutAt)} onClick={() => setConfirmAction('out')}><FiLogOut aria-hidden="true" />{todayRecord.checkOutAt ? 'Checked out' : 'Record check-out'}</button>
      </div>
      <ol className="librarian-attendance__timeline" aria-label="Today's punch progress">
        <li className={todayRecord.checkInAt ? 'is-done' : onApprovedLeaveToday ? '' : 'is-current'}><span className="librarian-attendance__timeline-mark">{todayRecord.checkInAt ? <FiCheckCircle aria-hidden="true" /> : '1'}</span><div><strong>Check-in</strong><small>{todayRecord.checkInAt ? formatTime(todayRecord.checkInAt) : onApprovedLeaveToday ? 'Disabled on approved leave' : 'Start your workday'}</small></div></li>
        <li className="librarian-attendance__timeline-connector" aria-hidden="true" />
        <li className={todayRecord.checkOutAt ? 'is-done' : todayRecord.checkInAt ? 'is-current' : ''}><span className="librarian-attendance__timeline-mark">{todayRecord.checkOutAt ? <FiCheckCircle aria-hidden="true" /> : '2'}</span><div><strong>Check-out</strong><small>{todayRecord.checkOutAt ? formatTime(todayRecord.checkOutAt) : todayRecord.checkInAt ? 'Finish your workday' : 'Available after check-in'}</small></div></li>
      </ol>
    </section>
    <section className="librarian-attendance__history" aria-labelledby="librarian-attendance-history">
      <header><div><h2 id="librarian-attendance-history">Attendance history</h2><p>Your latest recorded workdays</p></div><div className="librarian-attendance__history-tools"><label htmlFor="librarian-history-range">Show <select id="librarian-history-range" name="historyRange" value={historyRange} onChange={event => setHistoryRange(event.target.value)} aria-label="Attendance history range"><option value="14">14 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label><button type="button" onClick={exportHistory} disabled={!history.length}><FiDownload /> Export CSV</button></div></header>
      {history.length ? <div className="librarian-attendance__table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col">Hours</th></tr></thead><tbody>{history.map(row => { const rowStatus = attendanceStatus(row, today); return <tr key={row.id || row.date}><td>{formatDate(row.date)}</td><td><span className={`librarian-attendance__history-status ${rowStatus.toLowerCase().replaceAll(' ', '-')}`}>{rowStatus}</span></td><td>{formatTime(row.checkInAt)}</td><td>{formatTime(row.checkOutAt)}</td><td>{workedDuration(row.checkInAt, row.checkOutAt, row.workedMinutes)}</td></tr> })}</tbody></table></div> : <p className="librarian-attendance__empty">{loading ? 'Loading attendance history…' : 'No check-in records yet. Your first check-in will appear here.'}</p>}
    </section>
    <section className="librarian-attendance__leave" aria-labelledby="librarian-leave-title">
      <header><div><h2 id="librarian-leave-title">Leave requests</h2><p>Submit leave applications to your college and track approval status.</p></div><button type="button" className="is-primary" disabled={loading || !profile} onClick={() => { setModalError(''); setShowLeaveForm(true) }}><FiPlus /> Apply for leave</button></header>
      {leaveLoadError && <p className="librarian-attendance__feedback is-error" role="alert">{leaveLoadError}</p>}
      {!loading && profile && !leaveLoadError && leaveOptions.length === 0 && <div className="librarian-attendance__leave-notice"><FiAlertCircle /><span><strong>No active leave policy configured</strong><small>Contact your college administrator to assign an active Non-Teaching leave policy before applying for leave.</small></span></div>}
      {notifications.length > 0 && <div className="librarian-attendance__leave-notice"><FiCheckCircle /><span><strong>{notifications[0].title}</strong><small>{notifications[0].detail}</small></span></div>}
      {leaves.length ? <div className="librarian-attendance__table-wrap"><table><thead><tr><th>Leave type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead><tbody>{leaves.map(item => <tr key={item.id}><td>{item.leaveTypeName || item.leaveTypeCode || 'Leave'}</td><td>{formatDate(item.from)} – {formatDate(item.to)}</td><td>{item.days}</td><td>{item.reason}{item.rejectionReason ? <div style={{ fontSize: '0.8rem', color: '#b91c1c', marginTop: 2 }}>Rejection: {item.rejectionReason}</div> : null}</td><td><span className="librarian-attendance__history-status">{item.status}</span></td><td>{item.status === 'Pending' ? <button type="button" disabled={cancellingId === item.id} onClick={() => cancelLeave(item.id)}>{cancellingId === item.id ? 'Cancelling…' : 'Cancel'}</button> : '—'}</td></tr>)}</tbody></table></div> : <p className="librarian-attendance__empty">{loading ? 'Loading leave requests…' : 'No leave requests yet. Apply for leave to submit a request to your college.'}</p>}
    </section>
    {showLeaveForm && <ViewDialog title="Apply for leave" subtitle="Enter the dates and reason for your request." icon={FiBriefcase} onClose={() => setShowLeaveForm(false)} showExport={false} hideFooter>
      <form className="librarian-attendance__leave-form" onSubmit={applyLeave}>
        {modalError && <p className="librarian-attendance__feedback is-error" role="alert">{modalError}</p>}
        <label>Leave type
          <select required value={leaveDraft.optionKey} onChange={event => setLeaveDraft({ ...leaveDraft, optionKey: event.target.value })}>
            {leaveOptions.length === 0 && <option value="">No active leave types available</option>}
            {leaveOptions.map(opt => {
              const key = `${opt.policyId}::${opt.leaveTypeId}`
              const balanceText = opt.payCategory === 'Unpaid Leave' || opt.entitlement == null
                ? opt.payCategory
                : `${Math.max(0, Number(opt.entitlement) - Number(opt.used || 0) - Number(opt.pending || 0))} day(s) available`
              return <option key={key} value={key}>{opt.leaveTypeName} ({opt.policyName}) — {balanceText}</option>
            })}
          </select>
        </label>
        <div className="librarian-attendance__leave-dates"><label>From<input type="date" required min={today} value={leaveDraft.from} onChange={event => setLeaveDraft({ ...leaveDraft, from: event.target.value, to: leaveDraft.to && leaveDraft.to < event.target.value ? event.target.value : leaveDraft.to })} /></label><label>To<input type="date" required min={leaveDraft.from || today} value={leaveDraft.to} onChange={event => setLeaveDraft({ ...leaveDraft, to: event.target.value })} /></label></div>
        <label>Reason<textarea required rows="4" maxLength="500" value={leaveDraft.reason} onChange={event => setLeaveDraft({ ...leaveDraft, reason: event.target.value })} placeholder="Briefly describe the reason for your leave" /></label>
        <p className="librarian-attendance__form-note">Your request will be submitted to your college administration with Pending status for approval.</p>
        <div className="librarian-attendance__form-actions"><button type="button" onClick={() => setShowLeaveForm(false)} disabled={submitting}>Cancel</button><button type="submit" className="is-primary" disabled={submitting || leaveOptions.length === 0}>{submitting ? 'Submitting…' : 'Submit leave request'}</button></div>
      </form>
    </ViewDialog>}
    {confirmAction && <ViewDialog title={confirmAction === 'in' ? 'Confirm check-in' : 'Confirm check-out'} onClose={() => !submitting && setConfirmAction('')} showExport={false} hideFooter>
      <div className="librarian-attendance__confirm"><span className="librarian-attendance__confirm-icon">{confirmAction === 'in' ? <FiLogIn aria-hidden="true" /> : <FiLogOut aria-hidden="true" />}</span><p>{confirmAction === 'in' ? 'Record your start time for today?' : 'Record your end time and complete today’s attendance?'}</p><small>The timestamp will be recorded in your college attendance register.</small><div><button type="button" onClick={() => setConfirmAction('')} disabled={submitting}>Cancel</button><button type="button" className="is-primary" onClick={() => punch(confirmAction)} disabled={submitting}>{submitting ? 'Saving…' : confirmAction === 'in' ? 'Confirm check-in' : 'Confirm check-out'}</button></div></div>
    </ViewDialog>}
    </>}
  </main>
}
