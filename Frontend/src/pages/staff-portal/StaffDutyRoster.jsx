import { useEffect, useState } from 'react'
import {
  FiCalendar, FiCheckCircle, FiChevronLeft, FiChevronRight, FiClock, FiGrid,
  FiMapPin, FiRefreshCw, FiSearch, FiUsers, FiX,
} from 'react-icons/fi'
import { isLabStaff } from './staffPortalConfig.js'
import { labAssistantApi } from './labAssistantApi.js'
import PaginatedTable from '../../components/PaginatedTable.jsx'
import './staff-duty-roster.css'

const dateLabel = value => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${value}T00:00:00Z`))
const minScheduleDate = '2000-01-03'
const maxScheduleDate = '9998-12-31'
const isValidScheduleDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < minScheduleDate || value > maxScheduleDate) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}
const collegeDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const collegeTime = () => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date())
const addDays = (value, days) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const mondayOf = value => addDays(value, -((new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7))
const sessionKey = row => `${row.date}-${row.id}`
const timeValue = (row, key, index) => {
  const value = String(row[key] || '').slice(0, 5)
  if (value) return value
  const times = String(row.time || '').match(/\b\d{1,2}:\d{2}/g) || []
  return times[index]?.padStart(5, '0') || '—'
}
const timeRange = row => `${timeValue(row, 'startTime', 0)} – ${timeValue(row, 'endTime', 1)}`
const statusKey = row => String(row.status || '').trim().toLowerCase()
const effectiveStatus = (row, date = collegeDate(), time = collegeTime()) => {
  const key = statusKey(row)
  if (['completed', 'complete', 'done', 'cancelled', 'canceled'].includes(key)) return row.status
  if ((key.includes('schedul') || key === 'upcoming') && row.date) {
    if (row.date < date) return 'Completed'
    if (row.date === date) {
      const endMatches = [...String(row.endTime || row.time || '').matchAll(/\b\d{1,2}:\d{2}/g)]
      const end = endMatches.length ? endMatches[endMatches.length - 1][0].padStart(5, '0') : ''
      if (end && end <= time) return 'Completed'
    }
  }
  return row.status || ''
}
const isCompleted = row => ['completed', 'complete', 'done'].includes(String(effectiveStatus(row)).trim().toLowerCase())
const isCancelled = row => ['cancelled', 'canceled'].includes(statusKey(row))
const startsAtOrAfter = (row, date, time) => {
  if (!row.date) return false
  if (row.date !== date) return row.date > date
  const start = String(row.startTime || row.time || '').match(/\b\d{1,2}:\d{2}/)?.[0]
  return Boolean(start && start.padStart(5, '0') >= time)
}
const displayStatus = (row, date = collegeDate(), time = collegeTime()) => {
  const currentStatus = effectiveStatus(row, date, time)
  const key = String(currentStatus).trim().toLowerCase()
  if (['completed', 'complete', 'done'].includes(key)) return { label: currentStatus, tone: 'completed' }
  if (isCancelled(row)) return { label: row.status, tone: 'cancelled' }
  if (key.includes('progress') || key === 'ongoing') return { label: row.status, tone: 'active' }
  if (key.includes('schedul') || key === 'upcoming') {
    if (row.date > date) return { label: 'Upcoming', tone: 'upcoming' }
    if (row.date === date) {
      const start = String(row.startTime || row.time || '').match(/\b\d{1,2}:\d{2}/)?.[0]?.padStart(5, '0')
      const endMatches = [...String(row.endTime || row.time || '').matchAll(/\b\d{1,2}:\d{2}/g)]
      const end = endMatches.length ? endMatches[endMatches.length - 1][0].padStart(5, '0') : ''
      if (start && end && start <= time && end > time) return { label: 'In progress', tone: 'active' }
      if (start && start > time) return { label: 'Upcoming', tone: 'upcoming' }
    }
    return { label: currentStatus || row.status, tone: 'neutral' }
  }
  return { label: row.status || '—', tone: 'neutral' }
}

function StatusBadge({ row }) {
  const status = displayStatus(row)
  return <span className={`dr-status dr-status--${status.tone}`}>{status.label}</span>
}

function LoadingSchedule() {
  return <section className="dr-panel dr-schedule-panel" aria-label="Loading duty schedule">
    <div className="dr-panel-heading"><div><h2>Loading schedule</h2><p>Fetching published laboratory sessions…</p></div></div>
    <div className="dr-skeleton-table" role="status" aria-label="Loading assigned laboratory sessions">
      {Array.from({ length: 5 }, (_, index) => <div className="dr-skeleton-row" key={index}>
        <i /><i /><i /><i />
      </div>)}
    </div>
  </section>
}

function EmptySchedule({ filtered, onClear, title, description }) {
  return <div className="dr-empty-schedule">
    <span className="dr-empty-icon"><FiCalendar aria-hidden="true" /></span>
    <strong>{title || (filtered ? 'No matching sessions' : 'No duties assigned')}</strong>
    <span>{description || (filtered
      ? 'Try adjusting your search or filters to see more of the schedule.'
      : 'There are no published laboratory sessions for this schedule period.')}</span>
    {filtered && <button type="button" className="dr-text-button" onClick={onClear}>Clear filters</button>}
  </div>
}

export default function StaffDutyRoster({ employee }) {
  const labStaff = isLabStaff(employee || {})
  const today = collegeDate()
  const [date, setDate] = useState(today)
  const [view, setView] = useState('day')
  const [layout, setLayout] = useState('grid')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [labFilter, setLabFilter] = useState('')
  const [page, setPage] = useState(1)
  const [snapshot, setSnapshot] = useState(null)
  const [settledRequest, setSettledRequest] = useState('')
  const [requestError, setRequestError] = useState(null)
  const [revision, setRevision] = useState(0)
  const [detail, setDetail] = useState(null)
  const week = mondayOf(date)
  const requestKey = `${week}:${revision}`

  useEffect(() => {
    if (!labStaff) return undefined
    const controller = new AbortController()
    labAssistantApi.workspace(week, 7, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return
        if (!Array.isArray(data?.timetable) || !Array.isArray(data?.laboratories)) {
          throw new Error('The laboratory schedule response was incomplete.')
        }
        setSnapshot({
          week,
          rows: data.timetable,
          laboratories: data.laboratories,
        })
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          setRequestError({ key: requestKey, message: reason.message || 'Unable to load assigned laboratory sessions.' })
        }
      })
      .finally(() => { if (!controller.signal.aborted) setSettledRequest(requestKey) })
    return () => controller.abort()
  }, [labStaff, week, revision, requestKey])

  const loading = labStaff && settledRequest !== requestKey
  const error = requestError?.key === requestKey ? requestError.message : ''
  const rows = snapshot?.week === week ? snapshot.rows : []
  const laboratories = snapshot?.week === week ? snapshot.laboratories : []
  const laboratoryById = new Map(laboratories.map(lab => [String(lab.id), lab]))
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const dailyRows = rows.filter(row => row.date === date)
  const completedCount = rows.filter(isCompleted).length
  const upcomingCount = rows.filter(row => !isCompleted(row) && !isCancelled(row) && startsAtOrAfter(row, today, collegeTime())).length
  const todayCount = rows.filter(row => row.date === today).length
  const dataReady = labStaff && !loading && !error
  const noAssignedLaboratories = dataReady && rows.length === 0 && laboratories.length === 0
  const unavailableNote = !labStaff
    ? 'Schedule access is unavailable for this profile'
    : loading
      ? 'Loading live schedule data'
      : error
        ? 'Schedule API unavailable'
        : ''
  const stats = [
    { label: 'Total Duties', value: dataReady ? rows.length : '—', note: dataReady ? 'Published this week' : unavailableNote, Icon: FiGrid },
    { label: 'Upcoming Duties', value: dataReady ? upcomingCount : '—', note: dataReady ? 'Scheduled from today onward' : unavailableNote, Icon: FiClock, tone: 'amber' },
    { label: "Today's Duties", value: dataReady ? (week === mondayOf(today) ? todayCount : '—') : '—', note: dataReady ? (week === mondayOf(today) ? 'On the current college date' : 'Today is outside the selected week') : unavailableNote, Icon: FiCalendar, tone: 'blue' },
    { label: 'Completed Duties', value: dataReady ? completedCount : '—', note: dataReady ? 'Past scheduled duties and published completion status' : unavailableNote, Icon: FiCheckCircle, tone: 'green' },
  ]

  const locations = laboratories
    .filter(lab => lab.id !== undefined && lab.id !== null && lab.name)
    .map(lab => ({ id: String(lab.id), name: lab.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const statuses = [...new Set(rows.map(row => effectiveStatus(row)).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const locationName = row => row.lab || laboratoryById.get(String(row.classroomId))?.name || '—'
  const normalizedSearch = search.trim().toLowerCase()
  const matchesFilters = row => {
    const haystack = [row.subject, row.title, row.dutyTitle, row.batch, row.faculty, locationName(row)]
      .filter(Boolean).join(' ').toLowerCase()
    return (!normalizedSearch || haystack.includes(normalizedSearch))
      && (!statusFilter || effectiveStatus(row) === statusFilter)
      && (!labFilter || String(row.classroomId) === labFilter)
  }
  const filteredRows = rows.filter(matchesFilters)
    .sort((a, b) => `${a.date} ${a.startTime || a.time || ''}`.localeCompare(`${b.date} ${b.startTime || b.time || ''}`))
  const filteredDailyRows = filteredRows.filter(row => row.date === date)
  const filtersActive = Boolean(normalizedSearch || statusFilter || labFilter || date !== today)
  const emptyTitle = filtersActive ? 'No matching sessions'
    : noAssignedLaboratories ? 'No laboratory assignment linked' : 'No duties currently available'
  const emptyDescription = filtersActive
    ? 'Try adjusting your search or filters to see more of the schedule.'
    : noAssignedLaboratories
      ? 'The roster service returned no assigned laboratories for this account. Ask a college administrator to review the laboratory assignment.'
      : 'There are no published laboratory assignments for this schedule period.'
  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
    setLabFilter('')
    setDate(collegeDate())
    setPage(1)
  }
  const periodStep = view === 'day' ? 1 : 7
  const previousDate = addDays(date, -periodStep)
  const nextDate = addDays(date, periodStep)
  const moveSchedule = direction => {
    const target = direction < 0 ? previousDate : nextDate
    if (isValidScheduleDate(target)) {
      setDate(target)
      setPage(1)
    }
  }
  const scheduledHours = dailyRows.reduce((sum, row) => {
    const start = String(row.startTime || '').split(':').map(Number)
    const end = String(row.endTime || '').split(':').map(Number)
    if (start.length < 2 || end.length < 2 || start.some(Number.isNaN) || end.some(Number.isNaN)) return sum
    return sum + Math.max(0, end[0] * 60 + end[1] - start[0] * 60 - start[1])
  }, 0) / 60

  const renderTable = sessions => {
    const pageCount = Math.max(1, Math.ceil(sessions.length / 5))
    const currentPage = Math.min(page, pageCount)
    const visibleSessions = sessions.slice((currentPage - 1) * 5, currentPage * 5)
    return <>
      <div className="dr-table-wrap"><table className="dr-table">
        <thead><tr><th>Duty / assignment</th><th>Date</th><th>Start time</th><th>End time</th><th>Location / laboratory</th><th>Assigned faculty</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {loading && <tr><td className="dr-state-cell" colSpan="8"><div className="dr-skeleton-table" role="status" aria-label="Loading assigned laboratory sessions">
            {Array.from({ length: 4 }, (_, index) => <div className="dr-skeleton-row" key={index}><i /><i /><i /><i /></div>)}
          </div></td></tr>}
          {!loading && error && <tr><td className="dr-state-cell" colSpan="8"><div className="dr-error-state" role="alert">
            <span><FiX aria-hidden="true" /></span><div><strong>Schedule unavailable</strong><p>{error}</p></div>
            <button type="button" onClick={() => setRevision(value => value + 1)}><FiRefreshCw aria-hidden="true" /> Retry</button>
          </div></td></tr>}
          {!loading && !error && !labStaff && <tr><td className="dr-state-cell" colSpan="8"><EmptySchedule
            title="Laboratory roster access unavailable"
            description="This roster is for published laboratory assignments. Your current profile is not identified as laboratory staff, so no roster request was made. Ask an administrator to verify your staff role and laboratory assignment."
          /></td></tr>}
          {!loading && !error && labStaff && !sessions.length && <tr><td className="dr-state-cell" colSpan="8"><EmptySchedule
            filtered={filtersActive}
            onClear={clearFilters}
            title={emptyTitle}
            description={emptyDescription}
          /></td></tr>}
          {!loading && !error && labStaff && visibleSessions.map(row => <tr key={sessionKey(row)}>
            <td><strong>{row.subject || 'Laboratory session'}</strong>{row.batch && <small>{row.batch}</small>}</td>
            <td>{row.date ? dateLabel(row.date) : '—'}</td>
            <td className="dr-time-cell">{timeValue(row, 'startTime', 0)}</td>
            <td className="dr-time-cell">{timeValue(row, 'endTime', 1)}</td>
            <td>{locationName(row)}</td>
            <td>{row.faculty || '—'}</td>
            <td><StatusBadge row={row} /></td>
            <td><button type="button" className="dr-details-button" onClick={() => setDetail(row)}>View details</button></td>
          </tr>)}
        </tbody>
      </table></div>
      {!loading && !error && labStaff && pageCount > 1 && <footer className="dr-pagination">
        <span>Showing {(currentPage - 1) * 5 + 1}–{Math.min(currentPage * 5, sessions.length)} of {sessions.length} sessions</span>
        <div><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <strong>Page {currentPage} of {pageCount}</strong>
          <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>
      </footer>}
    </>
  }

  return <main className="dr-root">
    <header className="dr-page-heading">
      <div>
        <p className="dr-eyebrow">MY WORKSPACE / LABORATORY OPERATIONS</p>
        <h1>Duty Roster</h1>
        <p className="dr-sub">View published practical sessions assigned to your laboratories.</p>
      </div>
      <span className="dr-period-chip"><FiCalendar aria-hidden="true" /> Week of {dateLabel(week)}</span>
    </header>

    <section className="dr-metrics" aria-label="Duty roster summary">
      {stats.map(({ label, value, note, Icon, tone = '' }) => <article className={`dr-metric ${tone ? `dr-metric--${tone}` : ''} ${!dataReady ? 'dr-metric--unavailable' : ''}`} key={label}>
        <span className="dr-metric-icon"><Icon aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
      </article>)}
    </section>

    <section className="dr-panel dr-schedule-panel" aria-label="Duty schedule">
      <div className="dr-panel-heading dr-schedule-heading">
        <div><h2>Laboratory schedule</h2><p>{view === 'day' ? `Assignments for ${dateLabel(date)}` : `Published assignments for ${dateLabel(week)} – ${dateLabel(addDays(week, 6))}`}</p></div>
        {labStaff && <button type="button" className="dr-today-button" onClick={() => { setDate(collegeDate()); setPage(1) }}><FiRefreshCw aria-hidden="true" /> Today</button>}
      </div>
      <div className={`dr-filter-bar ${!labStaff ? 'is-disabled' : ''}`} aria-label="Schedule filters">
        <label className="dr-search-field"><span className="sr-only">Search assignments</span><FiSearch aria-hidden="true" />
          <input type="search" aria-label="Search assignments" placeholder="Search subject, batch, faculty…" value={search} disabled={!dataReady} onChange={event => { setSearch(event.target.value); setPage(1) }} />
        </label>
        <label className="dr-filter-field"><span>Schedule date</span><span className="dr-date-control"><FiCalendar aria-hidden="true" />
          <input aria-label="Select date" type="date" min={minScheduleDate} max={maxScheduleDate} value={date} onChange={event => {
            if (isValidScheduleDate(event.target.value)) { setDate(event.target.value); setPage(1) }
          }} />
        </span></label>
        <label className="dr-filter-field"><span>Status</span><select aria-label="Filter by status" value={statusFilter} disabled={!dataReady || !statuses.length} onChange={event => { setStatusFilter(event.target.value); setPage(1) }}>
          <option value="">All statuses</option>{statuses.map(status => <option key={status} value={status}>{status}</option>)}
        </select></label>
        <label className="dr-filter-field"><span>Laboratory</span><select aria-label="Filter by laboratory" value={labFilter} disabled={!dataReady || !locations.length} onChange={event => { setLabFilter(event.target.value); setPage(1) }}>
          <option value="">All laboratories</option>{locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
        </select></label>
        <button type="button" className="dr-clear-button" onClick={clearFilters} disabled={!filtersActive}>Clear filters</button>
      </div>

      <div className="dr-schedule-toolbar">
        <div className="dr-view-tabs" role="tablist" aria-label="Schedule view">
          <button type="button" role="tab" aria-selected={view === 'day'} className={view === 'day' ? 'is-active' : ''} onClick={() => setView('day')}>Day view</button>
          <button type="button" role="tab" aria-selected={view === 'week'} className={view === 'week' ? 'is-active' : ''} onClick={() => setView('week')}>Week view</button>
        </div>
        <div className="dr-week-controls">
          <button type="button" aria-label={view === 'day' ? 'Previous day' : 'Previous week'} disabled={!isValidScheduleDate(previousDate)} onClick={() => moveSchedule(-1)}><FiChevronLeft /></button>
          <strong>{view === 'day' ? dateLabel(date) : `${dateLabel(week)} – ${dateLabel(addDays(week, 6))}`}</strong>
          <button type="button" aria-label={view === 'day' ? 'Next day' : 'Next week'} disabled={!isValidScheduleDate(nextDate)} onClick={() => moveSchedule(1)}><FiChevronRight /></button>
        </div>
        {view === 'week' && labStaff && <div className="dr-layout-toggle" aria-label="Week layout">
          <button type="button" className={layout === 'grid' ? 'is-active' : ''} aria-label="Grid layout" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><FiGrid /></button>
          <button type="button" className={layout === 'list' ? 'is-active' : ''} aria-label="List layout" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><FiUsers /></button>
        </div>}
      </div>

      {view === 'day' ? <section className="dr-day-schedule">
        <header className="dr-day-heading"><div><h3>{dateLabel(date)}</h3><p>{dataReady ? `${filteredDailyRows.length} ${filteredDailyRows.length === 1 ? 'session' : 'sessions'} · ${scheduledHours.toFixed(1)} scheduled hours` : loading ? 'Loading schedule data…' : error ? 'Live schedule is unavailable' : 'Schedule details are restricted to assigned laboratory staff'}</p></div></header>
        {renderTable(filteredDailyRows)}
      </section> : !labStaff ? <section className="dr-week-unavailable"><EmptySchedule
        title="Laboratory roster access unavailable"
        description="This roster is for published laboratory assignments. Your current profile is not identified as laboratory staff, so no roster request was made. Ask an administrator to verify your staff role and laboratory assignment."
      /></section> : loading ? <LoadingSchedule /> : error ? <div className="dr-error-state" role="alert">
        <span><FiX aria-hidden="true" /></span><div><strong>Schedule unavailable</strong><p>{error}</p></div>
        <button type="button" onClick={() => setRevision(value => value + 1)}><FiRefreshCw aria-hidden="true" /> Retry</button>
      </div> : filteredRows.length ? <section className={`dr-week-overview ${layout}`} aria-label="Weekly duty roster">
        {days.map(day => {
          const sessions = filteredRows.filter(row => row.date === day)
          return <article className={`dr-week-day ${day === today ? 'is-today' : ''} ${day === date ? 'is-selected' : ''}`} key={day}>
            <header className="dr-week-day-heading"><button type="button" onClick={() => { setDate(day); setView('day'); setPage(1) }}>
              <strong>{dateLabel(day)}</strong><span>{sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}</span>
            </button></header>
            <div className="dr-week-day-duties">{sessions.length ? sessions.map(row => <button className="dr-week-duty" type="button" key={sessionKey(row)} onClick={() => setDetail(row)}>
              <span className="dr-week-duty-time"><FiClock aria-hidden="true" />{timeRange(row)}</span>
              <strong>{row.subject || 'Laboratory session'}</strong>
              <span className="dr-week-duty-location"><FiMapPin aria-hidden="true" />{locationName(row)}</span>
              <StatusBadge row={row} />
            </button>) : <p className="dr-day-note">No sessions</p>}</div>
          </article>
        })}
      </section> : <EmptySchedule filtered={filtersActive} onClear={clearFilters} title={emptyTitle} description={emptyDescription} />}
    </section>

    {detail && <div className="dr-overlay" onClick={() => setDetail(null)}>
      <section className="dr-dialog" role="dialog" aria-modal="true" aria-labelledby="dr-dialog-title" onClick={event => event.stopPropagation()}>
        <header className="dr-dlg-head"><div><p className="dr-eyebrow">SESSION DETAILS</p><h2 id="dr-dialog-title">{detail.subject || 'Laboratory session'}</h2></div>
          <button type="button" aria-label="Close details" onClick={() => setDetail(null)}><FiX /></button>
        </header>
        <dl className="dr-detail-grid">
          <div><dt>Date</dt><dd>{detail.date ? dateLabel(detail.date) : '—'}</dd></div>
          <div><dt>Time</dt><dd>{timeRange(detail)}</dd></div>
          <div><dt>Laboratory</dt><dd>{locationName(detail)}</dd></div>
          <div><dt>Faculty</dt><dd>{detail.faculty || '—'}</dd></div>
          <div><dt>Batch</dt><dd>{detail.batch || '—'}</dd></div>
          <div><dt>Status</dt><dd><StatusBadge row={detail} /></dd></div>
        </dl>
      </section>
    </div>}
  </main>
}
