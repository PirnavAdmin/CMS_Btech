import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiCalendar, FiCheckCircle, FiChevronLeft, FiChevronRight, FiClock, FiEye, FiFileText, FiLogIn, FiLogOut, FiMapPin, FiRefreshCw, FiX } from 'react-icons/fi'
import Pagination, { DEFAULT_PAGE_SIZE as PAGE_SIZE } from '../../components/common/Pagination.jsx'
import { API_BASE_URL, authenticatedRequest } from '../../api/apiEndpoints.js'
import { normalizeAttendanceRow } from '../../utils/facultyAttendance.js'
import { formatTime12, calculateDuration } from '../portals/facultySelfAttendanceCalculations.js'
import { buildMonthlyAttendanceView, monthKeyOf, monthLabelOf, shiftMonthKey } from './staffRealtimeService.js'
import { paginateAttendanceRecords, summarizeAttendance } from './staffAttendanceUtils.js'
import './staff-attendance.css'

const formatDate = (iso, options = { day: '2-digit', month: 'short', year: 'numeric' }) => {
  if (!iso) return '—'
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-GB', options)
}

const statusKey = status => String(status || 'not-marked').toLowerCase().replace(/[\s_]+/g, '-')
const EMPTY_RECORDS = []
const attendanceUrl = `${API_BASE_URL}/api/v1/faculty-attendance/self`

const durationMinutes = value => {
  const match = String(value || '').match(/(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?/i)
  return match && (match[1] || match[2]) ? Number(match[1] || 0) * 60 + Number(match[2] || 0) : 0
}
const durationLabel = value => `${Math.floor(value / 60)}h ${String(value % 60).padStart(2, '0')}m`

export default function StaffAttendance({ embedded = false, onSummary }) {
  const [selectedMonthKey, setSelectedMonthKey] = useState(() => monthKeyOf())
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [revision, setRevision] = useState(0)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const pageSize = PAGE_SIZE
  const [selectedDayRecord, setSelectedDayRecord] = useState(null)
  const [actionBusy, setActionBusy] = useState('')
  const [notification, setNotification] = useState(null)
  const [now, setNow] = useState(() => new Date())
  const punchLock = useRef(false)
  const mounted = useRef(false)
  const notificationTimer = useRef(null)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  const dismissNotification = useCallback(() => {
    if (notificationTimer.current !== null) window.clearTimeout(notificationTimer.current)
    notificationTimer.current = null
    setNotification(null)
  }, [])
  const showNotification = useCallback((type, message) => {
    if (!mounted.current) return
    if (notificationTimer.current !== null) window.clearTimeout(notificationTimer.current)
    setNotification({ type, message })
    notificationTimer.current = window.setTimeout(() => {
      notificationTimer.current = null
      setNotification(null)
    }, 4000)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    authenticatedRequest(`${attendanceUrl}?month=${selectedMonthKey}-01`, { signal: controller.signal, suppressApiFailureNotice: true })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        const today = data.today.slice(0, 10)
        const employee = { ...data.employee, joiningDate: data.employee.joiningDate?.slice(0, 10) }
        const records = data.records.filter(row => !employee.joiningDate || row.attendanceDate.slice(0, 10) >= employee.joiningDate)
        const current = records.map(row => normalizeAttendanceRow(row)).find(row => row.date === today)
        const duration = current?.checkIn && current?.checkOut ? calculateDuration(current.checkIn, current.checkOut) : null
        setSnapshot({
          identity: employee, today, canPunchToday: data.canPunchToday, monthKey: selectedMonthKey,
          attendanceMonth: buildMonthlyAttendanceView(selectedMonthKey, records, [], new Date(`${today}T12:00:00`)),
          todayAttendance: {
            available: true, checkedIn: Boolean(current?.checkIn), checkedOut: Boolean(current?.checkOut),
            checkInTime: current?.checkIn ? formatTime12(current.checkIn) : '',
            checkOutTime: current?.checkOut ? formatTime12(current.checkOut) : '',
            workedHours: duration?.formatted,
          },
        })
      })
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(error.status === 403
          ? 'Your role needs My Attendance view permission.'
          : error.message || 'Unable to load attendance records.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [selectedMonthKey, revision])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (notificationTimer.current !== null) window.clearTimeout(notificationTimer.current)
    }
  }, [])
  const syncing = loading && Boolean(snapshot)
  const identity = snapshot?.identity
  const shiftDisplay = 'College local time'
  const hasMonthSnapshot = snapshot?.monthKey === selectedMonthKey
  const attendanceUnavailable = Boolean(loadError || (hasMonthSnapshot && !identity?.facultyId))
  const attendanceMonth = hasMonthSnapshot && !attendanceUnavailable ? snapshot?.attendanceMonth : null
  const monthLoading = loading
  const counts = attendanceMonth?.counts || {}
  const summary = summarizeAttendance(counts)
  const monthRecords = attendanceMonth?.records || EMPTY_RECORDS
  const today = snapshot?.today || `${monthKeyOf()}-${String(new Date().getDate()).padStart(2, '0')}`
  const currentMonthKey = today.slice(0, 7)
  const joiningMonthKey = identity?.joiningDate?.slice(0, 7) || ''
  const selectedMonthLabel = attendanceMonth?.monthLabel || monthLabelOf(selectedMonthKey)
  const isCurrentMonth = selectedMonthKey === currentMonthKey
  const todayAttendance = snapshot?.todayAttendance
  useEffect(() => {
    if (!onSummary) return
    if (!attendanceMonth || attendanceUnavailable) { onSummary(null); return }
    const completedRecords = attendanceMonth.records.filter(record => record.checkIn !== '—' && record.checkOut !== '—')
    const workedMinutes = completedRecords.reduce((total, record) => total + durationMinutes(record.hours), 0)
    onSummary({
      presentDays: summary.presentDays,
      completedDays: completedRecords.length,
      hoursRecorded: durationLabel(workedMinutes),
    })
  }, [attendanceMonth, attendanceUnavailable, onSummary, summary.presentDays])

  const filteredRecords = useMemo(() => monthRecords
    .filter(record => statusFilter === 'ALL' || statusKey(record.status) === statusKey(statusFilter))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date)), [monthRecords, statusFilter])
  const pagination = paginateAttendanceRecords(filteredRecords, page, pageSize)
  const { page: currentPage, totalPages, rows: pageRecords, firstRecord, lastRecord } = pagination

  const monthCells = useMemo(() => {
    if (!attendanceMonth) return []
    const recordsByDate = new Map(monthRecords.map(record => [record.date, record]))
    const offset = (attendanceMonth.firstDayOfWeek + 6) % 7
    return [
      ...Array.from({ length: offset }, (_, index) => ({ key: `blank-${index}`, empty: true })),
      ...Array.from({ length: attendanceMonth.totalDays }, (_, index) => {
        const dayNum = index + 1
        const date = `${attendanceMonth.monthKey}-${String(dayNum).padStart(2, '0')}`
        return { key: date, date, dayNum, record: recordsByDate.get(date), beforeJoining: Boolean(identity?.joiningDate && date < identity.joiningDate) }
      }),
    ]
  }, [attendanceMonth, monthRecords, identity])

  const changeMonth = delta => {
    setPage(1)
    const candidate = shiftMonthKey(selectedMonthKey, delta)
    const bounded = joiningMonthKey && candidate < joiningMonthKey ? joiningMonthKey : candidate > currentMonthKey ? currentMonthKey : candidate
    setSelectedMonthKey(bounded)
  }

  const runPunchAction = async (kind) => {
    if (punchLock.current) return
    punchLock.current = true
    setActionBusy(kind)
    try {
      await authenticatedRequest(`${attendanceUrl}/${kind}`, {
        method: kind === 'check-in' ? 'POST' : 'PUT', suppressApiFailureNotice: true,
      })
      if (!mounted.current) return
      showNotification(
        'success',
        kind === 'check-in'
          ? '✓ Checked in successfully! Your attendance has been recorded.'
          : '✓ Checked out successfully! Your attendance has been recorded.',
      )
      const currentMonth = (snapshot?.today || monthKeyOf()).slice(0, 7)
      setPage(1)
      setSelectedMonthKey(currentMonth)
      setLoading(true)
      refresh()
    } catch (reason) {
      const fallback = kind === 'check-in'
        ? 'Check-in failed. Please try again.'
        : 'Check-out failed. Please try again.'
      showNotification('error', reason?.backendMessage || reason?.message || fallback)
    } finally {
      punchLock.current = false
      if (mounted.current) setActionBusy('')
    }
  }

  const punchEnabled = Boolean(snapshot?.canPunchToday && todayAttendance?.available) && !monthLoading && !actionBusy && !loadError
  const checkInComplete = Boolean(todayAttendance?.checkedIn)
  const checkOutComplete = Boolean(todayAttendance?.checkedOut)
  const recordCount = filteredRecords.length
  const PageWrapper = embedded ? 'div' : 'main'
  const summaryCards = <section className="sa-summary" aria-label={`${selectedMonthLabel} attendance summary`}>
    {[
      ['Present days', summary.presentDays, 'Includes late and half-day credit', 'present'],
      ['Absent days', summary.absentDays, 'Absent and loss-of-pay', 'absent'],
      ['Leave days', summary.leaveDays, 'Approved leave', 'leave'],
      ['Total working days', summary.totalWorkingDays, 'Elapsed scheduled workdays', 'working'],
      ['Attendance rate', attendanceMonth?.workingTotal ? attendanceMonth.percentage : 'â€”', 'For recorded workdays', 'rate'],
    ].map(([label, value, note, tone]) => <article className={`sa-stat sa-stat--${tone}`} key={label}>
      <span>{label}</span><strong>{monthLoading || attendanceUnavailable ? 'â€”' : value}</strong><small>{note}</small>
    </article>)}
  </section>

  return (
    <PageWrapper className="sa-page">
      {embedded && summaryCards}
      <header className={`sa-heading${embedded ? ' sa-heading--embedded' : ''}`}>
        <div>
          <p className="sa-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>My Attendance</h1>
          <p>Review your recorded workdays, shifts, and attendance status.</p>
        </div>
        <button type="button" className="sa-refresh" onClick={() => refresh()} disabled={loading || syncing}>
          <FiRefreshCw className={syncing ? 'sa-spin' : ''} aria-hidden="true" /> {syncing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      {notification && (
        <div
          className={`sa-notification sa-notification--${notification.type}`}
          role={notification.type === 'error' ? 'alert' : 'status'}
          aria-live={notification.type === 'error' ? 'assertive' : 'polite'}
        >
          {notification.type === 'error'
            ? <FiAlertCircle aria-hidden="true" />
            : <FiCheckCircle aria-hidden="true" />}
          <span>{notification.message}</span>
          <button type="button" onClick={dismissNotification} aria-label="Dismiss notification">
            <FiX aria-hidden="true" />
          </button>
        </div>
      )}

      {identity?.facultyId && !identity?.joiningDate && snapshot && <div className="sa-alert" role="status"><FiAlertCircle aria-hidden="true" /><span>Ask HR to add your Date of Joining to enable check-in and check-out.</span></div>}
      {loadError && <div className="sa-alert" role="alert"><FiAlertCircle aria-hidden="true" /><span>{loadError}</span></div>}

      <section className="sa-today" aria-labelledby="sa-today-title">
        <div className="sa-today-copy">
          <span className="sa-today-label"><FiClock aria-hidden="true" /> Today's shift</span>
          <h2 id="sa-today-title">{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          <p><FiMapPin aria-hidden="true" /> {shiftDisplay}{identity?.department ? ` · ${identity.department}` : ''}</p>
        </div>
        <div className="sa-punch-status">
          <span>Attendance status</span>
          <strong>{loading && !snapshot ? 'Loading…' : !todayAttendance?.available && identity?.facultyId ? 'Status unavailable' : checkOutComplete ? `Checked out · ${todayAttendance?.checkOutTime}` : checkInComplete ? `Checked in · ${todayAttendance?.checkInTime}` : 'Not checked in'}</strong>
          <small>Current time · {new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(now)}</small>
          {todayAttendance?.workedHours && <small>Worked {todayAttendance.workedHours}</small>}
        </div>
        <div className="sa-punch-actions">
          <button type="button" className="sa-check-in" onClick={() => runPunchAction('check-in')} disabled={!punchEnabled || checkInComplete} aria-busy={actionBusy === 'check-in'}>
            {actionBusy === 'check-in' ? <FiRefreshCw className="sa-action-spin" aria-hidden="true" /> : <FiLogIn aria-hidden="true" />}
            {actionBusy === 'check-in' ? 'Checking in…' : checkInComplete ? 'Checked in' : 'Check in'}
          </button>
          <button type="button" className="sa-check-out" onClick={() => runPunchAction('check-out')} disabled={!punchEnabled || !checkInComplete || checkOutComplete} aria-busy={actionBusy === 'check-out'}>
            {actionBusy === 'check-out' ? <FiRefreshCw className="sa-action-spin" aria-hidden="true" /> : <FiLogOut aria-hidden="true" />}
            {actionBusy === 'check-out' ? 'Checking out…' : checkOutComplete ? 'Checked out' : 'Check out'}
          </button>
        </div>
      </section>

      {!embedded && <section className="sa-summary" aria-label={`${selectedMonthLabel} attendance summary`}>
        {[
          ['Present days', summary.presentDays, 'Includes late and half-day credit', 'present'],
          ['Absent days', summary.absentDays, 'Absent and loss-of-pay', 'absent'],
          ['Leave days', summary.leaveDays, 'Approved leave', 'leave'],
          ['Total working days', summary.totalWorkingDays, 'Elapsed scheduled workdays', 'working'],
          ['Attendance rate', attendanceMonth?.workingTotal ? attendanceMonth.percentage : '—', 'For recorded workdays', 'rate'],
        ].map(([label, value, note, tone]) => (
          <article className={`sa-stat sa-stat--${tone}`} key={label}>
            <span>{label}</span><strong>{monthLoading || attendanceUnavailable ? '—' : value}</strong><small>{note}</small>
          </article>
        ))}
      </section>}

      <section className="sa-calendar-card" aria-labelledby="sa-calendar-title">
        <div className="sa-calendar-header">
          <div>
            <h2 id="sa-calendar-title"><FiCalendar aria-hidden="true" /> Monthly attendance</h2>
            <p>{selectedMonthLabel} · Choose a recorded date to view its details.</p>
          </div>
          <div className="sa-month-controls">
            <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)} disabled={monthLoading || syncing || Boolean(joiningMonthKey && selectedMonthKey <= joiningMonthKey)}><FiChevronLeft /></button>
            <span>{selectedMonthLabel}</span>
            <button type="button" aria-label="Next month" onClick={() => changeMonth(1)} disabled={isCurrentMonth || monthLoading || syncing}><FiChevronRight /></button>
          </div>
        </div>

        <div className="sa-calendar-grid" role="grid" aria-label={`${selectedMonthLabel} attendance calendar`}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span className="sa-weekday" role="columnheader" key={day}>{day}</span>)}
          {monthLoading && !attendanceMonth ? <div className="sa-calendar-loading" role="status">Loading attendance…</div> : attendanceUnavailable ? <div className="sa-calendar-loading" role="status">Employee attendance profile is unavailable.</div> : monthCells.map(cell => {
            if (cell.empty) return <span className="sa-calendar-blank" role="gridcell" key={cell.key} />
            const record = cell.record
            const isFuture = cell.date > today
            return (
              <button type="button" role="gridcell" className={`sa-calendar-day is-${statusKey(record?.status || 'not-marked')} ${cell.date === today ? 'is-today' : ''} ${isFuture ? 'is-future' : ''}`} key={cell.key} onClick={() => record && setSelectedDayRecord(record)} disabled={!record || isFuture || cell.beforeJoining} aria-label={`${formatDate(cell.date)}, ${cell.beforeJoining ? 'before date of joining' : record?.status || 'No record'}${isFuture ? ', future date' : ''}`}>
                <strong>{cell.dayNum}</strong><span>{cell.beforeJoining ? 'Before joining' : record?.status || 'No record'}</span>
              </button>
            )
          })}
        </div>
        <div className="sa-legend" aria-label="Attendance status legend">
          {['Present', 'Late', 'Absent', 'Leave', 'Holiday', 'Weekly off', 'Not Marked'].map(item => <span key={item}><i className={`is-${statusKey(item)}`} />{item}</span>)}
        </div>
      </section>

      <section className="sa-records-card" aria-labelledby="sa-records-title">
        <div className="sa-records-header">
          <div><h2 id="sa-records-title"><FiFileText aria-hidden="true" /> Daily attendance records</h2><p>{selectedMonthLabel} · {recordCount ? `Showing ${firstRecord}–${lastRecord} of ${recordCount}` : 'No matching records'}</p></div>
          <label className="sa-status-filter"><span>Status</span><select value={statusFilter} onChange={event => { setPage(1); setStatusFilter(event.target.value) }} aria-label="Filter attendance records by status">
            {['ALL', 'Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Loss of Pay', 'Holiday', 'Weekly off', 'Not Marked', 'Scheduled'].map(value => <option key={value} value={value}>{value === 'ALL' ? 'All statuses' : value}</option>)}
          </select></label>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead><tr><th scope="col">Date</th><th scope="col">Day</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col">Hours</th><th scope="col">Status</th><th scope="col">Details</th></tr></thead>
            <tbody>
              {monthLoading && !attendanceMonth ? <tr><td colSpan="7" className="sa-table-message">Loading attendance records…</td></tr>
                : attendanceUnavailable ? <tr><td colSpan="7" className="sa-table-message">Employee attendance profile is unavailable.</td></tr>
                  : pageRecords.length ? pageRecords.map(record => <tr key={record.date}>
                    <td><strong>{formatDate(record.date)}</strong></td><td>{record.day}</td><td>{record.checkIn}</td><td>{record.checkOut}</td><td>{record.hours}</td>
                    <td><span className={`sa-status sa-status--${statusKey(record.status)}`}>{record.status}</span></td>
                    <td><button type="button" className="sa-view-record" onClick={() => setSelectedDayRecord(record)} aria-label={`View attendance for ${formatDate(record.date)}`}><FiEye aria-hidden="true" /> View</button></td>
                  </tr>)
                    : <tr><td colSpan="7" className="sa-table-message">No attendance records match this status for {selectedMonthLabel}.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={currentPage} totalPages={totalPages} pageSize={pageSize} onPageChange={setPage} recordCount={recordCount} firstRecord={firstRecord} lastRecord={lastRecord} recordLabel="records" />
      </section>

      {selectedDayRecord && <div className="sa-overlay" onClick={() => setSelectedDayRecord(null)}>
        <section className="sa-dialog" role="dialog" aria-modal="true" aria-labelledby="sa-detail-title" onClick={event => event.stopPropagation()}>
          <header><div><span className={`sa-status sa-status--${statusKey(selectedDayRecord.status)}`}>{selectedDayRecord.status}</span><h2 id="sa-detail-title">{selectedDayRecord.day}, {formatDate(selectedDayRecord.date)}</h2></div><button type="button" className="sa-dialog-close" onClick={() => setSelectedDayRecord(null)} aria-label="Close attendance details">Close</button></header>
          <dl><div><dt>Check-in</dt><dd>{selectedDayRecord.checkIn}</dd></div><div><dt>Check-out</dt><dd>{selectedDayRecord.checkOut}</dd></div><div><dt>Worked hours</dt><dd>{selectedDayRecord.hours}</dd></div><div><dt>Shift</dt><dd>{shiftDisplay}</dd></div><div className="sa-remarks"><dt>Remarks</dt><dd>{selectedDayRecord.remarks || 'No remarks recorded.'}</dd></div></dl>
        </section>
      </div>}

    </PageWrapper>
  )
}
