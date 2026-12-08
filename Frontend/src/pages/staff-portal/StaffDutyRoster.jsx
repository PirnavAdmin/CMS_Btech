import { useEffect, useState } from 'react'
import { FiCalendar, FiChevronLeft, FiChevronRight, FiMapPin, FiRefreshCw, FiX } from 'react-icons/fi'
import { isLabStaff } from './staffPortalConfig.js'
import { labAssistantApi } from './labAssistantApi.js'
import './staff-duty-roster.css'

const dateLabel = value => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
}).format(new Date(`${value}T00:00:00Z`))
const collegeDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const addDays = (value, days) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const mondayOf = value => addDays(value, -(new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7)
const sessionKey = row => `${row.date}-${row.id}`
const minutes = time => {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

export default function StaffDutyRoster({ employee }) {
  const labStaff = isLabStaff(employee || {})
  const [date, setDate] = useState(collegeDate)
  const [view, setView] = useState('day')
  const [layout, setLayout] = useState('grid')
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(labStaff)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [detail, setDetail] = useState(null)
  const week = mondayOf(date)
  const requestDate = view === 'week' ? week : date
  const requestDays = view === 'week' ? 7 : 1
  useEffect(() => {
    if (!labStaff) return undefined
    const controller = new AbortController()
    setLoading(true)
    setError('')
    labAssistantApi.workspace(requestDate, requestDays, controller.signal)
      .then(data => { if (!controller.signal.aborted) setSnapshot({ week, rows: data.timetable }) })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load assigned laboratory sessions.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [labStaff, requestDate, requestDays, week, revision])

  const rows = snapshot?.week === week ? snapshot.rows : []
  const daily = rows.filter(row => row.date === date)
  const scheduledHours = daily.reduce((sum, row) => sum + Math.max(0, minutes(row.endTime) - minutes(row.startTime)), 0) / 60
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))

  const renderTable = sessions => <div className="dr-table-wrap"><table className="dr-table">
    <thead><tr><th>Time</th><th>Session</th><th>Laboratory</th><th>Faculty</th><th>Status</th><th>Details</th></tr></thead>
    <tbody>{sessions.map(row => <tr key={sessionKey(row)}>
      <td className="dr-time-cell">{row.time}</td><td><strong>{row.subject}</strong><small>{row.batch}</small></td>
      <td>{row.lab}</td><td>{row.faculty}</td><td>{row.status}</td>
      <td><button type="button" onClick={() => setDetail(row)}>View</button></td>
    </tr>)}</tbody>
  </table></div>

  return <main className="dr-root">
    <header className="dr-page-heading"><div><p className="dr-eyebrow">NON-TEACHING STAFF / MY WORKSPACE</p>
      <h1>Duty Roster</h1><p className="dr-sub">Review published sessions in your assigned laboratories.</p></div></header>
    {!labStaff ? <p role="status">A live roster is currently available for laboratory staff.</p> : <>
      <section className="dr-filter-bar" aria-label="Roster filters">
        <label className="dr-filter-field"><span>Select date</span><span className="dr-date-control"><FiCalendar /><input type="date" value={date} onChange={event => { if (event.target.value) setDate(event.target.value) }} /></span></label>
        <label className="dr-filter-field">View <select value={view} onChange={event => setView(event.target.value)}><option value="day">Daily schedule</option><option value="week">Week overview</option></select></label>
        {view === 'week' && <label className="dr-filter-field">Layout <select value={layout} onChange={event => setLayout(event.target.value)}><option value="grid">Grid</option><option value="list">List</option></select></label>}
        <button type="button" className="dr-today-button" onClick={() => { setDate(collegeDate()); setRevision(value => value + 1) }}><FiRefreshCw /> Today</button>
      </section>
      {view === 'week' && <div className="dr-week-controls">
        <button type="button" aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}><FiChevronLeft /></button>
        <strong>{dateLabel(week)} – {dateLabel(addDays(week, 6))}</strong>
        <button type="button" aria-label="Next week" onClick={() => setDate(addDays(date, 7))}><FiChevronRight /></button>
      </div>}
      {loading && <p role="status">Loading assigned laboratory sessions…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
      {!loading && !error && (view === 'day' ? <section className="dr-panel">
        <header className="dr-panel-heading"><div><h2>{dateLabel(date)}</h2><p>{daily.length} sessions · {scheduledHours.toFixed(1)} scheduled hours</p></div></header>
        {daily.length ? renderTable(daily) : <p className="dr-empty-schedule">No laboratory sessions are scheduled for this date.</p>}
      </section> : <section className={`dr-week-overview ${layout}`} aria-label="Weekly duty roster">{days.map(day => {
        const sessions = rows.filter(row => row.date === day)
        return <article className="dr-week-day" key={day}><header className="dr-week-day-heading"><strong>{dateLabel(day)}</strong></header>
          <div className="dr-week-day-duties">{sessions.length ? sessions.map(row => <button className="dr-week-duty" type="button" key={sessionKey(row)} onClick={() => setDetail(row)}>
            <span>{row.time}</span><strong>{row.subject}</strong><span>{row.lab} · {row.faculty}</span>
          </button>) : <p>No scheduled sessions</p>}</div></article>
      })}</section>)}
    </>}
    {detail && <div className="dr-overlay" onClick={() => setDetail(null)}>
      <div className="dr-dialog" role="dialog" aria-modal="true" aria-label="Duty details" onClick={event => event.stopPropagation()}>
        <div className="dr-dlg-head"><h2>{detail.subject}</h2><button type="button" aria-label="Close" onClick={() => setDetail(null)}><FiX /></button></div>
        <p>{dateLabel(detail.date)} · {detail.time}</p>
        <p className="dr-muted"><FiMapPin /> {detail.lab}</p>
        <p className="dr-muted">Faculty: {detail.faculty}</p><p>Batch: {detail.batch}</p>
      </div>
    </div>}
  </main>
}
