import { useMemo, useState } from 'react'
import { CalendarCheck2, CalendarDays, CheckCircle2, CircleHelp, ClipboardList, Plus, X } from 'lucide-react'
import './accountant-attendance-hub.css'

const KEY = 'pirnav_accountant_workspace_demo_v1'
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const todayKey = () => dateKey(new Date())
const dayOffset = amount => { const date = new Date(); date.setDate(date.getDate() - amount); return dateKey(date) }
const base = {
  attendanceRecords: [
    { id: 'DEMO-ATT-01', date: dayOffset(1), checkIn: '08:57', checkOut: '16:42', status: 'Present', source: 'Sample' },
    { id: 'DEMO-ATT-02', date: dayOffset(2), checkIn: '09:11', checkOut: '16:38', status: 'Late', source: 'Sample' },
    { id: 'DEMO-ATT-03', date: dayOffset(3), checkIn: '08:52', checkOut: '16:47', status: 'Present', source: 'Sample' },
    { id: 'DEMO-ATT-04', date: dayOffset(4), checkIn: '08:59', checkOut: '16:31', status: 'Present', source: 'Sample' },
  ],
  leaveBalances: [{ type: 'Casual leave', total: 12, used: 3 }, { type: 'Sick leave', total: 10, used: 1 }, { type: 'Earned leave', total: 15, used: 4 }],
  leaveRequests: [],
}
const read = () => { try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...base, attendanceRecords: Array.isArray(saved?.attendanceRecords) ? saved.attendanceRecords : base.attendanceRecords, leaveBalances: Array.isArray(saved?.leaveBalances) ? saved.leaveBalances : base.leaveBalances, leaveRequests: Array.isArray(saved?.leaveRequests) ? saved.leaveRequests : [] } } catch { return base } }
const write = next => { try { const previous = JSON.parse(localStorage.getItem(KEY) || '{}'); localStorage.setItem(KEY, JSON.stringify({ ...(previous && typeof previous === 'object' ? previous : {}), ...next })) } catch {} }
const prettyDate = iso => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00`))
const prettyTime = time => time ? new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(`2020-01-01T${time}:00`)) : '—'
const getWorkingDays = (from, to) => { let count = 0; for (const date = new Date(`${from}T12:00:00`); date <= new Date(`${to}T12:00:00`); date.setDate(date.getDate() + 1)) if (date.getDay() !== 0 && date.getDay() !== 6) count += 1; return count }

export default function AccountantAttendanceHub({ employee }) {
  const [data, setData] = useState(read)
  const [view, setView] = useState('attendance')
  const [month, setMonth] = useState(todayKey().slice(0, 7))
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ type: 'Casual leave', from: '', to: '', reason: '' })
  const [message, setMessage] = useState('')
  const todayRecord = data.attendanceRecords.find(row => row.date === todayKey())
  const monthRows = useMemo(() => data.attendanceRecords.filter(row => row.date.startsWith(month)).slice().sort((a, b) => b.date.localeCompare(a.date)), [data.attendanceRecords, month])
  const present = monthRows.filter(row => ['Present', 'Late'].includes(row.status)).length
  const update = next => { setData(next); write(next) }
  const punch = kind => {
    const now = new Date()
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const existing = data.attendanceRecords.find(row => row.date === todayKey())
    const record = existing ? { ...existing, [kind]: time } : { id: `DEMO-ATT-${Date.now()}`, date: todayKey(), [kind]: time, status: 'Present', source: 'Local demo' }
    const next = { ...data, attendanceRecords: existing ? data.attendanceRecords.map(row => row.id === existing.id ? record : row) : [record, ...data.attendanceRecords] }
    update(next); setMessage(kind === 'checkIn' ? 'Demo check-in saved in this browser.' : 'Demo check-out saved in this browser.')
  }
  const submitLeave = event => {
    event.preventDefault()
    if (!form.from || !form.to || form.to < form.from || !form.reason.trim()) return
    const days = getWorkingDays(form.from, form.to)
    if (!days) { setMessage('Choose at least one weekday for the sample request.'); return }
    const request = { id: `DEMO-LV-${Date.now().toString().slice(-6)}`, ...form, days, status: 'Pending' }
    update({ ...data, leaveRequests: [request, ...data.leaveRequests] })
    setShowForm(false); setForm({ type: 'Casual leave', from: '', to: '', reason: '' }); setMessage('Sample leave request saved locally; it has not been sent for approval.')
  }
  const cancelRequest = id => { update({ ...data, leaveRequests: data.leaveRequests.map(row => row.id === id ? { ...row, status: 'Cancelled' } : row) }); setMessage('Sample request cancelled locally.') }

  return <main className="acct-attendance-hub">
    <header className="acct-attendance-heading"><div><p>STAFF ACCOUNTANT · STAFF WORKSPACE</p><h1>Attendance & Leave</h1><span>Attendance records and leave requests in one place.</span></div><span className="acct-attendance-demo">DEMO DATA</span></header>
    <div className="acct-attendance-banner"><CircleHelp size={15} /> Sample attendance, balances and requests are stored in this browser only. No real punch, leave application or approval is submitted.</div>
    {message && <div className="acct-attendance-message" role="status"><CheckCircle2 size={15} />{message}<button type="button" onClick={() => setMessage('')} aria-label="Dismiss"><X size={15} /></button></div>}
    <div className="acct-attendance-switch" role="tablist" aria-label="Attendance and leave workspace">
      <button type="button" role="tab" aria-selected={view === 'attendance'} className={view === 'attendance' ? 'is-active' : ''} onClick={() => setView('attendance')}><CalendarCheck2 size={16} /> Attendance</button>
      <button type="button" role="tab" aria-selected={view === 'leave'} className={view === 'leave' ? 'is-active' : ''} onClick={() => setView('leave')}><ClipboardList size={16} /> Leave & balances</button>
    </div>
    {view === 'attendance' ? <>
      <section className="acct-attendance-punch"><div><small>Today's attendance · {prettyDate(todayKey())}</small><h2>{employee?.name || 'Staff member'}</h2><span>{todayRecord?.checkIn ? `Checked in at ${prettyTime(todayRecord.checkIn)}` : 'No demo check-in recorded today'}{todayRecord?.checkOut ? ` · Checked out at ${prettyTime(todayRecord.checkOut)}` : ''}</span></div><div className="acct-attendance-buttons"><button type="button" disabled={Boolean(todayRecord?.checkIn)} onClick={() => punch('checkIn')}>Check in</button><button type="button" disabled={!todayRecord?.checkIn || Boolean(todayRecord?.checkOut)} onClick={() => punch('checkOut')}>Check out</button></div></section>
      <section className="acct-attendance-stats"><article><span>Days recorded this month</span><strong>{monthRows.length}</strong></article><article><span>Present / late</span><strong>{present}</strong></article><article><span>Leave requests this month</span><strong>{data.leaveRequests.filter(row => row.from.startsWith(month) && row.status !== 'Cancelled').length}</strong></article><article><span>Shift hours</span><strong>As assigned</strong></article></section>
      <section className="acct-attendance-card"><header><div><h2><CalendarDays size={17} /> Attendance register</h2><p>Daily staff attendance · India local time</p></div><label>Month<input type="month" value={month} max={todayKey().slice(0, 7)} onChange={event => setMonth(event.target.value)} /></label></header><div className="acct-attendance-table-wrap"><table><thead><tr><th>Date</th><th>First in</th><th>Last out</th><th>Day status</th><th>Record type</th></tr></thead><tbody>{monthRows.map(row => <tr key={row.id}><td>{prettyDate(row.date)}</td><td>{prettyTime(row.checkIn)}</td><td>{prettyTime(row.checkOut)}</td><td><span className={`acct-attendance-status status-${row.status.toLowerCase()}`}>{row.status}</span></td><td>{row.source === 'Sample' ? 'Sample record' : 'Local demo'}</td></tr>)}</tbody></table>{!monthRows.length && <p className="acct-attendance-empty">No demo attendance records for this month.</p>}</div></section>
    </> : <>
      <div className="acct-leave-heading"><div><h2>Leave balances</h2><p>Sample balances only; your institution's approved leave policy takes precedence.</p></div><button type="button" onClick={() => setShowForm(value => !value)}><Plus size={16} /> Apply for leave</button></div>
      <section className="acct-leave-balances">{data.leaveBalances.map(row => <article key={row.type}><span>{row.type}</span><strong>{Math.max(0, row.total - row.used)} <small>days available</small></strong><div><span>{row.used} used</span><span>{row.total} sample entitlement</span></div><i><b style={{ width: `${Math.min(100, row.used / row.total * 100)}%` }} /></i></article>)}</section>
      {showForm && <form className="acct-leave-form" onSubmit={submitLeave}><header><h3>New leave request</h3><button type="button" aria-label="Close form" onClick={() => setShowForm(false)}><X size={16} /></button></header><div className="acct-leave-form-grid"><label>Leave type<select value={form.type} onChange={event => setForm({ ...form, type: event.target.value })}>{data.leaveBalances.map(row => <option key={row.type}>{row.type}</option>)}</select></label><label>From<input type="date" min={todayKey()} required value={form.from} onChange={event => setForm({ ...form, from: event.target.value })} /></label><label>To<input type="date" min={form.from || todayKey()} required value={form.to} onChange={event => setForm({ ...form, to: event.target.value })} /></label></div><label>Reason<textarea required rows="3" value={form.reason} onChange={event => setForm({ ...form, reason: event.target.value })} placeholder="Add a brief reason" /></label><p>Weekday estimate only. Holidays and leave-day rules vary by institutional policy.</p><button type="submit">Save sample request</button></form>}
      <section className="acct-attendance-card"><header><div><h2><ClipboardList size={17} /> Leave requests</h2><p>Request status and date range</p></div></header><div className="acct-attendance-table-wrap"><table><thead><tr><th>Request</th><th>Leave type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status / action</th></tr></thead><tbody>{data.leaveRequests.map(row => <tr key={row.id}><td>{row.id}</td><td>{row.type}</td><td>{prettyDate(row.from)} – {prettyDate(row.to)}</td><td>{row.days}</td><td>{row.reason}</td><td><span className={`acct-attendance-status status-${row.status.toLowerCase()}`}>{row.status}</span>{row.status === 'Pending' && <button className="acct-leave-cancel" onClick={() => cancelRequest(row.id)}>Cancel</button>}</td></tr>)}</tbody></table>{!data.leaveRequests.length && <p className="acct-attendance-empty">No sample leave requests yet. Use “Apply for leave” to create one.</p>}</div></section>
    </>}
  </main>
}
