  import { useEffect, useMemo, useRef, useState } from 'react'
  import { FiAlertCircle, FiCalendar, FiCheckCircle, FiDownload, FiLogIn, FiLogOut, FiPlus, FiBriefcase } from 'react-icons/fi'
  import { useAcademic } from '../../context/AcademicContext'
  import { getAuthStorage } from '../../auth/auth.js'
  import PageHeader from '../../components/PageHeader'
  import ViewDialog from '../../components/ViewDialog'
  import './LibrarianDailyAttendance.css'

  const dateKey = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(value)
  const storageKey = (collegeId, userId) => `cms-librarian-attendance:${collegeId || 'unselected'}:${userId || 'librarian'}`
  const leaveStorageKey = (collegeId, userId) => `cms-librarian-leave:${collegeId || 'unselected'}:${userId || 'librarian'}`
  const readRecords = key => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '{}')
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    } catch { return {} }
  }
  const formatTime = value => value ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '—'
  const formatDate = value => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00Z`))
  const workedDuration = (start, end) => {
    if (!start || !end) return '—'
    const minutes = Math.max(0, Math.floor((new Date(end) - new Date(start)) / 60000))
    return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
  }
  const attendanceStatus = row => row?.checkOutAt ? 'Completed' : row?.checkInAt ? 'On duty' : 'Not checked in'
  const readLeaves = key => { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : [] } catch { return [] } }
  const escapeCsv = value => `"${String(value ?? '').replaceAll('"', '""')}"`

  export default function LibrarianDailyAttendance() {
    const { selectedCollegeId, selectedCollege } = useAcademic()
    const userId = getAuthStorage()?.getItem('btech-user-id') || 'librarian'
    const key = storageKey(selectedCollegeId, userId)
    const leaveKey = leaveStorageKey(selectedCollegeId, userId)
    const [now, setNow] = useState(() => new Date())
    const today = dateKey(now)
    const [attendanceState, setAttendanceState] = useState(() => ({ key, records: readRecords(key) }))
    const [feedback, setFeedback] = useState({ key, error: '', notice: '' })
    const [confirmAction, setConfirmAction] = useState('')
    const [showLeaveForm, setShowLeaveForm] = useState(false)
    const [leaveDraft, setLeaveDraft] = useState({ type: 'Casual leave', from: '', to: '', reason: '' })
    const [leaveState, setLeaveState] = useState(() => ({ key: leaveKey, items: readLeaves(leaveKey) }))
    const [historyRange, setHistoryRange] = useState('30')
    const lock = useRef(false)
    const records = attendanceState.key === key ? attendanceState.records : readRecords(key)
    const activeFeedback = feedback.key === key ? feedback : { error: '', notice: '' }
    const todayRecord = records[today] || {}
    const leaves = leaveState.key === leaveKey ? leaveState.items : readLeaves(leaveKey)

    useEffect(() => {
      const timer = window.setInterval(() => setNow(new Date()), 30_000)
      return () => window.clearInterval(timer)
    }, [])

    const history = useMemo(() => Object.values(records).filter(row => row?.date && row.date <= today)
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, Number(historyRange)), [records, today, historyRange])
    const monthPrefix = today.slice(0, 7)
    const monthRecords = Object.values(records).filter(row => row?.date?.startsWith(monthPrefix))
    const presentDays = monthRecords.filter(row => row.checkInAt).length
    const completedDays = monthRecords.filter(row => row.checkInAt && row.checkOutAt).length
    const totalMinutes = monthRecords.reduce((sum, row) => row.checkInAt && row.checkOutAt ? sum + Math.max(0, Math.floor((new Date(row.checkOutAt) - new Date(row.checkInAt)) / 60000)) : sum, 0)

    const exportHistory = () => {
      const rows = [['Date', 'Status', 'Check-in', 'Check-out', 'Hours'], ...history.map(row => [row.date, attendanceStatus(row), formatTime(row.checkInAt), formatTime(row.checkOutAt), workedDuration(row.checkInAt, row.checkOutAt)])]
      const blob = new Blob([`\uFEFF${rows.map(row => row.map(escapeCsv).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a'); link.href = url; link.download = `attendance-${today}.csv`; link.click(); URL.revokeObjectURL(url)
    }

    const applyLeave = event => {
      event.preventDefault()
      if (!leaveDraft.from || !leaveDraft.to || leaveDraft.to < leaveDraft.from || !leaveDraft.reason.trim()) return
      const updated = [{ id: `${Date.now()}`, ...leaveDraft, reason: leaveDraft.reason.trim(), submittedAt: new Date().toISOString(), status: 'Draft' }, ...leaves]
      try {
        localStorage.setItem(leaveKey, JSON.stringify(updated)); setLeaveState({ key: leaveKey, items: updated })
        setFeedback({ key, error: '', notice: 'Leave request saved on this device as a draft.' })
        setLeaveDraft({ type: 'Casual leave', from: '', to: '', reason: '' }); setShowLeaveForm(false)
      } catch { setFeedback({ key, error: 'Leave request could not be saved in this browser.', notice: '' }) }
    }

    const punch = action => {
      if (lock.current) return
      lock.current = true
      setFeedback({ key, error: '', notice: '' })
      const timestamp = new Date().toISOString()
      try {
        const latestRecords = readRecords(key)
        const latestToday = latestRecords[today] || {}
        if (action === 'in' && latestToday.checkInAt || action === 'out' && (!latestToday.checkInAt || latestToday.checkOutAt)) return
        const updated = { ...latestRecords, [today]: { ...latestToday, date: today, [action === 'in' ? 'checkInAt' : 'checkOutAt']: timestamp } }
        localStorage.setItem(key, JSON.stringify(updated))
        setAttendanceState({ key, records: updated })
        setFeedback({ key, error: '', notice: action === 'in' ? `Check-in recorded at ${formatTime(timestamp)}.` : `Check-out recorded at ${formatTime(timestamp)}.` })
        setConfirmAction('')
      } catch {
        setFeedback({ key, error: 'Attendance could not be saved in this browser. Check available storage and try again.', notice: '' })
        setConfirmAction('')
      } finally {
        lock.current = false
      }
    }

    const complete = Boolean(todayRecord.checkInAt && todayRecord.checkOutAt)
    const status = attendanceStatus(todayRecord)
    const liveWorked = todayRecord.checkInAt ? workedDuration(todayRecord.checkInAt, todayRecord.checkOutAt || now.toISOString()) : '—'

    return <main className="librarian-attendance">
      <PageHeader title="Attendance & Leave" subtitle="Track your workday, review attendance history, and manage leave requests." />
      <div className="librarian-attendance__notice" role="note"><FiAlertCircle aria-hidden="true" /><span><strong>Local attendance record</strong><small>Saved in this browser for {selectedCollege?.name || selectedCollege?.collegeName || 'the selected college'}. It is not synced to a central attendance service.</small></span></div>
      {activeFeedback.notice && <p className="librarian-attendance__feedback is-success" role="status"><FiCheckCircle aria-hidden="true" />{activeFeedback.notice}</p>}
      {activeFeedback.error && <p className="librarian-attendance__feedback is-error" role="alert">{activeFeedback.error}</p>}
      <section className="librarian-attendance__summary" aria-label="This month's attendance summary">
        <article><span>Days present</span><strong>{presentDays}</strong><small>This month</small></article>
        <article><span>Completed days</span><strong>{completedDays}</strong><small>Check-in and check-out recorded</small></article>
        <article><span>Hours recorded</span><strong>{Math.floor(totalMinutes / 60)}h {String(totalMinutes % 60).padStart(2, '0')}m</strong><small>Completed workdays</small></article>
        <article><span>Leave requests</span><strong>{leaves.length}</strong><small>Saved on this device</small></article>
      </section>
      <section className="librarian-attendance__today" aria-labelledby="librarian-attendance-today">
        <div className="librarian-attendance__today-heading"><div><p className="librarian-attendance__eyebrow"><FiCalendar aria-hidden="true" /> TODAY'S ATTENDANCE</p><h2 id="librarian-attendance-today">{new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)}</h2></div><div className="librarian-attendance__live-clock"><span>Current time</span><strong>{formatTime(now.toISOString())}</strong></div></div>
        <div className="librarian-attendance__status-line"><span className={`librarian-attendance__status${complete ? ' is-complete' : todayRecord.checkInAt ? ' is-active' : ''}`}><i />{status}</span><span className="librarian-attendance__status-caption">{complete ? 'Your workday is recorded for today.' : todayRecord.checkInAt ? 'Your workday is in progress.' : 'Your attendance has not been recorded today.'}</span></div>
        <div className="librarian-attendance__metrics">
          <article><span>Check-in</span><strong>{formatTime(todayRecord.checkInAt)}</strong></article>
          <article><span>Check-out</span><strong>{formatTime(todayRecord.checkOutAt)}</strong></article>
          <article><span>{complete ? 'Hours worked' : todayRecord.checkInAt ? 'Time on duty' : 'Hours worked'}</span><strong>{liveWorked}</strong></article>
        </div>
        <div className="librarian-attendance__actions">
          <button type="button" className="is-primary" disabled={Boolean(todayRecord.checkInAt)} onClick={() => setConfirmAction('in')}><FiLogIn aria-hidden="true" />{todayRecord.checkInAt ? 'Checked in' : 'Record check-in'}</button>
          <button type="button" disabled={!todayRecord.checkInAt || Boolean(todayRecord.checkOutAt)} onClick={() => setConfirmAction('out')}><FiLogOut aria-hidden="true" />{todayRecord.checkOutAt ? 'Checked out' : 'Record check-out'}</button>
        </div>
        <ol className="librarian-attendance__timeline" aria-label="Today's punch progress">
          <li className={todayRecord.checkInAt ? 'is-done' : 'is-current'}><span className="librarian-attendance__timeline-mark">{todayRecord.checkInAt ? <FiCheckCircle aria-hidden="true" /> : '1'}</span><div><strong>Check-in</strong><small>{todayRecord.checkInAt ? formatTime(todayRecord.checkInAt) : 'Start your workday'}</small></div></li>
          <li className="librarian-attendance__timeline-connector" aria-hidden="true" />
          <li className={todayRecord.checkOutAt ? 'is-done' : todayRecord.checkInAt ? 'is-current' : ''}><span className="librarian-attendance__timeline-mark">{todayRecord.checkOutAt ? <FiCheckCircle aria-hidden="true" /> : '2'}</span><div><strong>Check-out</strong><small>{todayRecord.checkOutAt ? formatTime(todayRecord.checkOutAt) : todayRecord.checkInAt ? 'Finish your workday' : 'Available after check-in'}</small></div></li>
        </ol>
      </section>
      <section className="librarian-attendance__history" aria-labelledby="librarian-attendance-history">
        <header><div><h2 id="librarian-attendance-history">Attendance history</h2><p>Your latest recorded workdays</p></div><div className="librarian-attendance__history-tools"><label>Show <select value={historyRange} onChange={event => setHistoryRange(event.target.value)} aria-label="Attendance history range"><option value="14">14 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label><button type="button" onClick={exportHistory} disabled={!history.length}><FiDownload /> Export CSV</button></div></header>
        {history.length ? <div className="librarian-attendance__table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col">Hours</th></tr></thead><tbody>{history.map(row => <tr key={row.date}><td>{formatDate(row.date)}</td><td><span className={`librarian-attendance__history-status ${attendanceStatus(row).toLowerCase().replaceAll(' ', '-')}`}>{attendanceStatus(row)}</span></td><td>{formatTime(row.checkInAt)}</td><td>{formatTime(row.checkOutAt)}</td><td>{workedDuration(row.checkInAt, row.checkOutAt)}</td></tr>)}</tbody></table></div> : <p className="librarian-attendance__empty">No check-in records yet. Your first check-in will appear here.</p>}
      </section>
      <section className="librarian-attendance__leave" aria-labelledby="librarian-leave-title">
        <header><div><h2 id="librarian-leave-title">Leave requests</h2><p>Prepare a leave request and review drafts saved on this device.</p></div><button type="button" className="is-primary" onClick={() => setShowLeaveForm(true)}><FiPlus /> Apply for leave</button></header>
        <div className="librarian-attendance__leave-notice"><FiAlertCircle /><span><strong>Draft requests stay on this device</strong><small>They are not submitted to your college or reviewed by a manager.</small></span></div>
        {leaves.length ? <div className="librarian-attendance__table-wrap"><table><thead><tr><th>Leave type</th><th>Dates</th><th>Reason</th><th>Status</th></tr></thead><tbody>{leaves.map(item => <tr key={item.id}><td>{item.type}</td><td>{formatDate(item.from)} – {formatDate(item.to)}</td><td>{item.reason}</td><td><span className="librarian-attendance__history-status">{item.status}</span></td></tr>)}</tbody></table></div> : <p className="librarian-attendance__empty">No leave requests yet. Apply for leave to save a draft here.</p>}
      </section>
      {showLeaveForm && <ViewDialog title="Apply for leave" subtitle="Enter the dates and reason for your request." icon={FiBriefcase} onClose={() => setShowLeaveForm(false)} showExport={false} hideFooter>
        <form className="librarian-attendance__leave-form" onSubmit={applyLeave}>
          <label>Leave type<select required value={leaveDraft.type} onChange={event => setLeaveDraft({ ...leaveDraft, type: event.target.value })}><option>Casual leave</option><option>Medical leave</option><option>Earned leave</option><option>Other</option></select></label>
          <div className="librarian-attendance__leave-dates"><label>From<input type="date" required min={today} value={leaveDraft.from} onChange={event => setLeaveDraft({ ...leaveDraft, from: event.target.value, to: leaveDraft.to && leaveDraft.to < event.target.value ? event.target.value : leaveDraft.to })} /></label><label>To<input type="date" required min={leaveDraft.from || today} value={leaveDraft.to} onChange={event => setLeaveDraft({ ...leaveDraft, to: event.target.value })} /></label></div>
          <label>Reason<textarea required rows="4" maxLength="500" value={leaveDraft.reason} onChange={event => setLeaveDraft({ ...leaveDraft, reason: event.target.value })} placeholder="Briefly describe the reason for your leave" /></label>
          <p className="librarian-attendance__form-note">Saving creates a local draft. It does not submit an official leave application.</p>
          <div className="librarian-attendance__form-actions"><button type="button" onClick={() => setShowLeaveForm(false)}>Cancel</button><button type="submit" className="is-primary">Save leave draft</button></div>
        </form>
      </ViewDialog>}
      {confirmAction && <ViewDialog title={confirmAction === 'in' ? 'Confirm check-in' : 'Confirm check-out'} onClose={() => setConfirmAction('')} showExport={false} hideFooter>
        <div className="librarian-attendance__confirm"><span className="librarian-attendance__confirm-icon">{confirmAction === 'in' ? <FiLogIn aria-hidden="true" /> : <FiLogOut aria-hidden="true" />}</span><p>{confirmAction === 'in' ? 'Record your start time for today?' : 'Record your end time and complete today’s attendance?'}</p><small>The time will be taken from this device’s clock and saved in this browser.</small><div><button type="button" onClick={() => setConfirmAction('')}>Cancel</button><button type="button" className="is-primary" onClick={() => punch(confirmAction)}>{confirmAction === 'in' ? 'Confirm check-in' : 'Confirm check-out'}</button></div></div>
      </ViewDialog>}
    </main>
  }
