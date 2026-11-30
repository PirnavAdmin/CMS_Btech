import { useMemo, useState } from 'react'
import { FiAlertCircle, FiCalendar, FiCheckCircle, FiChevronLeft, FiChevronRight, FiClock, FiEye, FiFileText, FiLogIn, FiLogOut, FiMapPin, FiRefreshCw, FiX } from 'react-icons/fi'
import TablePagination, { PAGE_SIZE } from '../../components/TablePagination.jsx'
import { monthKeyOf, monthLabelOf, shiftMonthKey, todayIso } from './staffRealtimeService.js'
import { isCheckInDateAllowed, paginateAttendanceRecords, summarizeAttendance } from './staffAttendanceUtils.js'
import useStaffPortal from './useStaffPortal.js'
import './staff-attendance.css'

const formatDate = (iso, options = { day: '2-digit', month: 'short', year: 'numeric' }) => {
  if (!iso) return '—'
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-GB', options)
}

const statusKey = status => String(status || 'not-marked').toLowerCase().replace(/[\s_]+/g, '-')
const EMPTY_RECORDS = []

export default function StaffAttendance() {
  const [selectedMonthKey, setSelectedMonthKey] = useState(monthKeyOf)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const [selectedDayRecord, setSelectedDayRecord] = useState(null)
  const [actionError, setActionError] = useState('')
  const [actionBusy, setActionBusy] = useState('')
  const [toast, setToast] = useState('')
  const { snapshot, loading, syncing, error, now, refresh, actions } = useStaffPortal({ monthKey: selectedMonthKey })
  const identity = snapshot?.identity
  const hasMonthSnapshot = snapshot?.monthKey === selectedMonthKey
  const apiError = hasMonthSnapshot ? snapshot?.apiHealth?.attendance : null
  const attendanceRestricted = apiError === 'restricted'
  const attendanceUnavailable = Boolean(hasMonthSnapshot && (!identity?.facultyId || (apiError && apiError !== 'ok')))
  const attendanceMonth = hasMonthSnapshot && !attendanceUnavailable ? snapshot?.attendanceMonth : null
  const monthLoading = loading || (Boolean(snapshot) && snapshot.monthKey !== selectedMonthKey)
  const counts = attendanceMonth?.counts || {}
  const summary = summarizeAttendance(counts)
  const monthRecords = attendanceMonth?.records || EMPTY_RECORDS
  const currentMonthKey = monthKeyOf(now)
  const selectedMonthLabel = attendanceMonth?.monthLabel || monthLabelOf(selectedMonthKey)
  const isCurrentMonth = selectedMonthKey === currentMonthKey
  const today = todayIso(now)
  const todayAttendance = snapshot?.todayAttendance

  const filteredRecords = useMemo(() => monthRecords
    .filter(record => statusFilter === 'ALL' || statusKey(record.status) === statusKey(statusFilter))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date)), [monthRecords, statusFilter])
  const pagination = paginateAttendanceRecords(filteredRecords, page, PAGE_SIZE)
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
        return { key: date, date, dayNum, record: recordsByDate.get(date) }
      }),
    ]
  }, [attendanceMonth, monthRecords])

  const showToast = message => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3000)
  }

  const changeMonth = delta => {
    setPage(1)
    setSelectedMonthKey(value => shiftMonthKey(value, delta))
  }

  const runPunchAction = async (kind) => {
    setActionError('')
    if (kind === 'check-in' && !isCheckInDateAllowed(today, todayIso())) {
      setActionError('Check-in is available for today only. Refresh the page and try again.')
      return
    }
    setActionBusy(kind)
    try {
      if (kind === 'check-in') await actions.checkIn(today)
      else await actions.checkOut()
      showToast(kind === 'check-in' ? 'Check-in recorded successfully.' : 'Check-out recorded successfully.')
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'The attendance action could not be completed.')
    } finally {
      setActionBusy('')
    }
  }

  const punchEnabled = Boolean(identity?.facultyId && todayAttendance?.available) && !monthLoading && !actionBusy
  const checkInComplete = Boolean(todayAttendance?.checkedIn)
  const checkOutComplete = Boolean(todayAttendance?.checkedOut)
  const recordCount = filteredRecords.length

  return (
    <main className="sa-page">
      <header className="sa-heading">
        <div>
          <p className="sa-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>My Attendance</h1>
          <p>Review your recorded workdays, shifts, and attendance status.</p>
        </div>
        <button type="button" className="sa-refresh" onClick={() => refresh()} disabled={loading || syncing}>
          <FiRefreshCw className={syncing ? 'sa-spin' : ''} aria-hidden="true" /> {syncing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      {(error || (apiError && apiError !== 'ok')) && (
        <div className={`sa-alert ${attendanceRestricted ? 'is-restricted' : ''}`} role="alert">
          <FiAlertCircle aria-hidden="true" />
          <span>{attendanceRestricted ? 'Attendance records are restricted for this account. Contact your administrator to request access.' : 'Attendance records could not be fully loaded. Refresh to try again.'}</span>
        </div>
      )}
      {!identity?.facultyId && snapshot && <div className="sa-alert" role="status"><FiAlertCircle aria-hidden="true" /><span>Your login is not linked to an employee attendance record yet. Attendance punches are unavailable until your administrator links the account.</span></div>}
      {actionError && <div className="sa-alert" role="alert"><FiAlertCircle aria-hidden="true" /><span>{actionError}</span></div>}

      <section className="sa-today" aria-labelledby="sa-today-title">
        <div className="sa-today-copy">
          <span className="sa-today-label"><FiClock aria-hidden="true" /> Today's shift</span>
          <h2 id="sa-today-title">{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          <p><FiMapPin aria-hidden="true" /> {identity?.shift || 'Assigned shift'}{identity?.department ? ` · ${identity.department}` : ''}</p>
        </div>
        <div className="sa-punch-status">
          <span>Attendance status</span>
          <strong>{loading && !snapshot ? 'Loading…' : !todayAttendance?.available && identity?.facultyId ? 'Status unavailable' : checkOutComplete ? `Checked out · ${todayAttendance?.checkOutTime}` : checkInComplete ? `Checked in · ${todayAttendance?.checkInTime}` : 'Not checked in'}</strong>
          {todayAttendance?.workedHours && <small>Worked {todayAttendance.workedHours}</small>}
        </div>
        <div className="sa-punch-actions">
          <button type="button" className="sa-check-in" onClick={() => runPunchAction('check-in')} disabled={!punchEnabled || checkInComplete} title={today !== todayIso() ? 'Check-in is limited to today' : undefined}>
            <FiLogIn aria-hidden="true" /> {actionBusy === 'check-in' ? 'Checking in…' : checkInComplete ? 'Checked in' : 'Check in'}
          </button>
          <button type="button" className="sa-check-out" onClick={() => runPunchAction('check-out')} disabled={!punchEnabled || !checkInComplete || checkOutComplete}>
            <FiLogOut aria-hidden="true" /> {actionBusy === 'check-out' ? 'Checking out…' : checkOutComplete ? 'Checked out' : 'Check out'}
          </button>
        </div>
      </section>

      <section className="sa-summary" aria-label={`${selectedMonthLabel} attendance summary`}>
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
      </section>

      <section className="sa-calendar-card" aria-labelledby="sa-calendar-title">
        <div className="sa-calendar-header">
          <div>
            <h2 id="sa-calendar-title"><FiCalendar aria-hidden="true" /> Monthly attendance</h2>
            <p>{selectedMonthLabel} · Choose a recorded date to view its details.</p>
          </div>
          <div className="sa-month-controls">
            <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)} disabled={monthLoading || syncing}><FiChevronLeft /></button>
            <span>{selectedMonthLabel}</span>
            <button type="button" aria-label="Next month" onClick={() => changeMonth(1)} disabled={isCurrentMonth || monthLoading || syncing}><FiChevronRight /></button>
          </div>
        </div>

        <div className="sa-calendar-grid" role="grid" aria-label={`${selectedMonthLabel} attendance calendar`}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span className="sa-weekday" role="columnheader" key={day}>{day}</span>)}
          {monthLoading && !attendanceMonth ? <div className="sa-calendar-loading" role="status">Loading attendance…</div> : attendanceUnavailable ? <div className="sa-calendar-loading" role="status">{attendanceRestricted ? 'Calendar unavailable for this account.' : 'Link your staff account to load attendance.'}</div> : monthCells.map(cell => {
            if (cell.empty) return <span className="sa-calendar-blank" role="gridcell" key={cell.key} />
            const record = cell.record
            const isFuture = cell.date > today
            return (
              <button type="button" role="gridcell" className={`sa-calendar-day is-${statusKey(record?.status || 'not-marked')} ${cell.date === today ? 'is-today' : ''} ${isFuture ? 'is-future' : ''}`} key={cell.key} onClick={() => record && setSelectedDayRecord(record)} disabled={!record || isFuture} aria-label={`${formatDate(cell.date)}, ${record?.status || 'No record'}${isFuture ? ', future date' : ''}`}>
                <strong>{cell.dayNum}</strong><span>{record?.status || 'No record'}</span>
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
                : attendanceUnavailable ? <tr><td colSpan="7" className="sa-table-message">{attendanceRestricted ? 'You do not have permission to view attendance records.' : 'Link your staff account to load attendance records.'}</td></tr>
                  : pageRecords.length ? pageRecords.map(record => <tr key={record.date}>
                    <td><strong>{formatDate(record.date)}</strong></td><td>{record.day}</td><td>{record.checkIn}</td><td>{record.checkOut}</td><td>{record.hours}</td>
                    <td><span className={`sa-status sa-status--${statusKey(record.status)}`}>{record.status}</span></td>
                    <td><button type="button" className="sa-view-record" onClick={() => setSelectedDayRecord(record)} aria-label={`View attendance for ${formatDate(record.date)}`}><FiEye aria-hidden="true" /> View</button></td>
                  </tr>)
                    : <tr><td colSpan="7" className="sa-table-message">No attendance records match this status for {selectedMonthLabel}.</td></tr>}
            </tbody>
          </table>
        </div>
        <TablePagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
      </section>

      {selectedDayRecord && <div className="sa-overlay" onClick={() => setSelectedDayRecord(null)}>
        <section className="sa-dialog" role="dialog" aria-modal="true" aria-labelledby="sa-detail-title" onClick={event => event.stopPropagation()}>
          <header><div><span className={`sa-status sa-status--${statusKey(selectedDayRecord.status)}`}>{selectedDayRecord.status}</span><h2 id="sa-detail-title">{selectedDayRecord.day}, {formatDate(selectedDayRecord.date)}</h2></div><button type="button" onClick={() => setSelectedDayRecord(null)} aria-label="Close attendance details"><FiX /></button></header>
          <dl><div><dt>Check-in</dt><dd>{selectedDayRecord.checkIn}</dd></div><div><dt>Check-out</dt><dd>{selectedDayRecord.checkOut}</dd></div><div><dt>Worked hours</dt><dd>{selectedDayRecord.hours}</dd></div><div><dt>Shift</dt><dd>{identity?.shift || 'Assigned shift'}</dd></div><div className="sa-remarks"><dt>Remarks</dt><dd>{selectedDayRecord.remarks || 'No remarks recorded.'}</dd></div></dl>
          <button type="button" className="sa-dialog-close" onClick={() => setSelectedDayRecord(null)}>Close</button>
        </section>
      </div>}

      {toast && <div className="sa-toast" role="status"><FiCheckCircle aria-hidden="true" />{toast}</div>}
    </main>
  )
}
