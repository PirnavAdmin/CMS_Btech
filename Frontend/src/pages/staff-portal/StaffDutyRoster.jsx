import { useEffect, useMemo, useState } from 'react'
import {
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiGrid,
  FiList,
  FiMapPin,
  FiRefreshCw,
  FiUser,
  FiX,
} from 'react-icons/fi'
import './staff-duty-roster.css'

const pad = value => String(value).padStart(2, '0')
const toIso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const TODAY = toIso(new Date())
const WEEKLY_OFF = [0, 6]
const HOLIDAYS = { '2026-11-11': 'Public holiday' }
const LEAVES = { '2026-10-19': 'Approved', '2026-11-02': 'Pending' }
const SHIFT = 'Morning shift · 08:30 AM – 04:30 PM'

const TEMPLATE = {
  1: [
    { title: 'Lab setup and chemical check', type: 'Lab preparation', start: '08:30', end: '10:30', location: 'Chem Lab 102', incharge: 'Dr. K. V. Raman' },
    { title: 'Practical session assistance', type: 'Session support', start: '10:45', end: '12:45', location: 'Chem Lab 102', incharge: 'Dr. Meera Nair' },
    { title: 'Equipment inventory', type: 'Inventory', start: '14:00', end: '16:00', location: 'Store Room', incharge: 'Mr. S. Prasad' },
  ],
  2: [
    { title: 'Lab setup and chemical check', type: 'Lab preparation', start: '08:30', end: '10:30', location: 'Chem Lab 102', incharge: 'Dr. K. V. Raman' },
    { title: 'Practical session assistance', type: 'Session support', start: '10:45', end: '12:45', location: 'Chem Lab 104', incharge: 'Dr. Meera Nair' },
    { title: 'Glassware cleaning and storage', type: 'Lab upkeep', start: '14:00', end: '16:00', location: 'Chem Lab 102', incharge: 'Mr. S. Prasad' },
  ],
  3: [
    { title: 'Reagent preparation', type: 'Lab preparation', start: '08:30', end: '10:30', location: 'Prep Room', incharge: 'Dr. K. V. Raman' },
    { title: 'Practical session assistance', type: 'Session support', start: '10:45', end: '12:45', location: 'Chem Lab 101', incharge: 'Dr. A. Rao' },
    { title: 'Lab safety audit', type: 'Safety', start: '14:00', end: '16:00', location: 'All Chemistry Labs', incharge: 'Safety Officer' },
  ],
  4: [
    { title: 'Lab setup and chemical check', type: 'Lab preparation', start: '08:30', end: '10:30', location: 'Chem Lab 102', incharge: 'Dr. K. V. Raman' },
    { title: 'Practical session assistance', type: 'Session support', start: '10:45', end: '12:45', location: 'Chem Lab 102', incharge: 'Dr. Meera Nair' },
    { title: 'Waste disposal logging', type: 'Safety', start: '14:00', end: '15:30', location: 'Waste Store', incharge: 'Mr. S. Prasad' },
  ],
  5: [
    { title: 'Reagent preparation', type: 'Lab preparation', start: '08:30', end: '10:30', location: 'Prep Room', incharge: 'Dr. K. V. Raman' },
    { title: 'Practical session assistance', type: 'Session support', start: '10:45', end: '12:45', location: 'Chem Lab 103', incharge: 'Dr. A. Rao' },
    { title: 'Weekly cleaning and lock-up', type: 'Lab upkeep', start: '14:00', end: '16:00', location: 'Chem Lab 102', incharge: 'Mr. S. Prasad' },
  ],
}

const parse = iso => new Date(`${iso}T12:00:00`)
const addDays = (iso, count) => {
  const date = parse(iso)
  date.setDate(date.getDate() + count)
  return toIso(date)
}
const mondayOf = iso => addDays(iso, -((parse(iso).getDay() + 6) % 7))
const timeLabel = value => {
  const [hours, minutes] = value.split(':').map(Number)
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'AM' : 'PM'}`
}
const timeRange = (start, end) => `${timeLabel(start)} – ${timeLabel(end)}`
const minutesBetween = (start, end) => {
  const [startHour, startMinute] = start.split(':').map(Number)
  const [endHour, endMinute] = end.split(':').map(Number)
  return endHour * 60 + endMinute - (startHour * 60 + startMinute)
}
const formatDate = (iso, options = { day: '2-digit', month: 'short' }) =>
  parse(iso).toLocaleDateString('en-GB', options)
const fullDate = iso => parse(iso).toLocaleDateString('en-GB', {
  weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
})

function dayInfo(iso) {
  if (LEAVES[iso]) return { kind: 'leave', label: LEAVES[iso] === 'Approved' ? 'On leave' : 'Leave requested' }
  if (HOLIDAYS[iso]) return { kind: 'holiday', label: HOLIDAYS[iso] }
  if (WEEKLY_OFF.includes(parse(iso).getDay())) return { kind: 'off', label: 'Weekly off' }
  return { kind: 'work', label: '' }
}

function dutiesFor(iso) {
  if (dayInfo(iso).kind !== 'work') return []
  return (TEMPLATE[parse(iso).getDay()] || []).map((duty, index) => ({
    ...duty,
    id: `${iso}-${index}`,
    date: iso,
    status: iso < TODAY
      ? 'Completed'
      : iso > TODAY
        ? 'Upcoming'
        : currentMinutes() < toMinutes(duty.start)
          ? 'Upcoming'
          : currentMinutes() <= toMinutes(duty.end)
            ? 'In Progress'
            : 'Completed',
  }))
}

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function currentMinutes() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, '-')
}

export default function StaffDutyRoster() {
  const [selectedDate, setSelectedDate] = useState(TODAY)
  const [view, setView] = useState('day')
  const [layout, setLayout] = useState('grid')
  const [detail, setDetail] = useState(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const weekStart = mondayOf(selectedDate)
  const weekEnd = addDays(weekStart, 4)
  const selectedInfo = dayInfo(selectedDate)
  const selectedDuties = useMemo(() => dutiesFor(selectedDate), [selectedDate])
  const days = useMemo(() => Array.from({ length: 5 }, (_, index) => {
    const iso = addDays(weekStart, index)
    return { iso, info: dayInfo(iso), duties: dutiesFor(iso) }
  }), [weekStart])
  const weekDuties = days.flatMap(day => day.duties)
  const scheduledMinutes = selectedDuties.reduce((total, duty) => total + minutesBetween(duty.start, duty.end), 0)
  const scheduledHours = (scheduledMinutes / 60).toFixed(1)
  const isUpcoming = duty => duty.date >= TODAY && (duty.date > selectedDate || (duty.date === selectedDate && duty.status === 'Upcoming'))
  const nextDuty = weekDuties.find(isUpcoming)
  const upcomingDuties = weekDuties.filter(isUpcoming).slice(0, 3)
  const categories = [...new Set(weekDuties.map(duty => duty.type))].map(type => ({
    type,
    count: weekDuties.filter(duty => duty.type === type).length,
  }))
  const isToday = selectedDate === TODAY
  const onDutyNow = isToday && selectedDuties.some(duty => duty.status === 'In Progress')

  const showToast = message => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2500)
  }

  const selectWeek = offset => setSelectedDate(current => addDays(current, offset * 7))

  return (
    <main className="dr-root">
      <header className="dr-page-heading">
        <div>
          <p className="dr-eyebrow">NON-TEACHING STAFF / MY WORKSPACE</p>
          <h1>Duty Roster</h1>
          <p className="dr-sub">Review your assigned duties, shift times, and work locations.</p>
        </div>
        <div className="dr-live-indicator"><span /> My assigned roster</div>
      </header>

      <section className="dr-metrics" aria-label="Duty summary">
        <article className="dr-metric dr-metric--blue">
          <span className="dr-metric-icon"><FiCalendar /></span>
          <div><span>Assigned duties</span><strong>{selectedDuties.length}</strong><small>{isToday ? 'Today' : formatDate(selectedDate)}</small></div>
        </article>
        <article className="dr-metric dr-metric--green">
          <span className="dr-metric-icon"><FiCheckCircle /></span>
          <div><span>Scheduled hours</span><strong>{scheduledHours} <small>hrs</small></strong><small>{SHIFT.split(' · ')[0]}</small></div>
        </article>
        <article className="dr-metric dr-metric--orange">
          <span className="dr-metric-icon"><FiClock /></span>
          <div><span>Day status</span><strong className="dr-metric-status">{selectedInfo.kind === 'work' ? 'Working day' : selectedInfo.label}</strong><small>{selectedInfo.kind === 'work' ? `${selectedDuties.length} scheduled duties` : 'No scheduled shift'}</small></div>
        </article>
        <article className="dr-metric dr-metric--violet">
          <span className="dr-metric-icon"><FiUser /></span>
          <div><span>On duty (you)</span><strong>{onDutyNow ? '1' : '0'}</strong><small>{onDutyNow ? 'Chemistry Lab' : 'No active duty'}</small></div>
        </article>
      </section>

      <section className="dr-filter-bar" aria-label="Roster filters">
        <label className="dr-filter-field">
          <span>Select date</span>
          <span className="dr-date-control"><FiCalendar aria-hidden="true" /><input type="date" value={selectedDate} onChange={event => setSelectedDate(event.target.value)} /></span>
        </label>
        <div className="dr-filter-field">
          <span>Department</span>
          <span className="dr-static-filter">Chemistry Lab</span>
        </div>
        <div className="dr-filter-field">
          <span>Shift</span>
          <span className="dr-static-filter">Morning · 08:30 AM – 04:30 PM</span>
        </div>
        <button type="button" className="dr-view-button" onClick={() => setView('day')}>
          <FiCalendar aria-hidden="true" /> View Roster
        </button>
        <button type="button" className="dr-today-button" onClick={() => { setSelectedDate(TODAY); showToast('Showing today’s roster') }}>
          <FiRefreshCw aria-hidden="true" /> Today
        </button>
      </section>

      <div className="dr-view-tabs" role="tablist" aria-label="Roster view">
        <button type="button" role="tab" aria-selected={view === 'day'} className={view === 'day' ? 'is-active' : ''} onClick={() => setView('day')}>Daily schedule</button>
        <button type="button" role="tab" aria-selected={view === 'week'} className={view === 'week' ? 'is-active' : ''} onClick={() => setView('week')}>Week overview</button>
        {view === 'week' && (
          <div className="dr-week-controls">
            <button type="button" aria-label="Previous week" onClick={() => selectWeek(-1)}><FiChevronLeft /></button>
            <strong>{formatDate(weekStart)} – {formatDate(weekEnd)} {parse(weekEnd).getFullYear()}</strong>
            <button type="button" aria-label="Next week" onClick={() => selectWeek(1)}><FiChevronRight /></button>
            <div className="dr-layout-toggle" role="group" aria-label="Week layout">
              <button type="button" className={layout === 'grid' ? 'is-active' : ''} aria-label="Grid view" onClick={() => setLayout('grid')}><FiGrid /></button>
              <button type="button" className={layout === 'list' ? 'is-active' : ''} aria-label="List view" onClick={() => setLayout('list')}><FiList /></button>
            </div>
          </div>
        )}
      </div>

      {view === 'day' ? (
        <>
          <section className="dr-panel dr-schedule-panel" aria-labelledby="dr-schedule-title">
              <header className="dr-panel-heading">
                <div>
                  <h2 id="dr-schedule-title"><FiCalendar aria-hidden="true" /> Duty schedule — {fullDate(selectedDate)}</h2>
                  <p>{selectedInfo.kind === 'work' ? `${SHIFT} · ${selectedDuties.length} assigned duties` : selectedInfo.label}</p>
                </div>
              </header>
              {selectedDuties.length ? (
                <div className="dr-table-wrap">
                  <table className="dr-table">
                    <thead><tr><th>Time</th><th>Duty</th><th>Location</th><th>In-charge</th><th>Status</th></tr></thead>
                    <tbody>
                      {selectedDuties.map(duty => (
                        <tr key={duty.id} onClick={() => setDetail(duty)} tabIndex={0} onKeyDown={event => event.key === 'Enter' && setDetail(duty)}>
                          <td className="dr-time-cell">{timeRange(duty.start, duty.end)}</td>
                          <td><strong>{duty.title}</strong><small>{duty.type}</small></td>
                          <td><span className="dr-table-location"><FiMapPin aria-hidden="true" /> {duty.location}</span></td>
                          <td>{duty.incharge}</td>
                          <td><span className={`dr-status dr-status--${statusClass(duty.status)}`}><i />{duty.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="dr-empty-schedule"><FiCalendar /><strong>No duties scheduled</strong><span>{selectedInfo.label || 'There are no assigned duties for this date.'}</span></div>
              )}
            </section>

          <div className="dr-daily-support-grid">
            <section className="dr-panel dr-upcoming-panel">
                <header className="dr-panel-heading"><h2><FiCalendar aria-hidden="true" /> Upcoming duties</h2><button type="button" onClick={() => setView('week')}>Week view <FiArrowRight /></button></header>
                {upcomingDuties.length ? (
                  <ul className="dr-upcoming-list">
                    {upcomingDuties.map(duty => (
                      <li key={duty.id}>
                        <span className={`dr-upcoming-dot dr-upcoming-dot--${duty.type.toLowerCase().replace(/\s+/g, '-')}`} />
                        <button type="button" onClick={() => setDetail(duty)}><strong>{formatDate(duty.date)} · {timeLabel(duty.start)}</strong><span>{duty.title}</span></button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="dr-no-upcoming">No upcoming duties in this week.</p>}
                {nextDuty && <p className="dr-next-update"><FiClock /> Next duty {nextDuty.date === selectedDate ? `at ${timeLabel(nextDuty.start)}` : `on ${formatDate(nextDuty.date)}`}</p>}
            </section>
            <section className="dr-panel dr-category-panel" aria-labelledby="dr-category-title">
              <header className="dr-panel-heading dr-category-heading">
                <h2 id="dr-category-title"><FiUser aria-hidden="true" /> My duties this week</h2>
                <span className="dr-category-week">{formatDate(weekStart)} – {formatDate(weekEnd)}</span>
              </header>
              <div className="dr-category-grid">
                {categories.map((category, index) => (
                  <article className={`dr-category-card dr-category-card--${index % 5}`} key={category.type}>
                    <span className="dr-category-icon"><FiCheckCircle /></span>
                    <div><strong>{category.type}</strong><small>{category.count} {category.count === 1 ? 'duty' : 'duties'}</small></div>
                    <span className="dr-category-bar"><i style={{ width: `${Math.min(100, category.count / Math.max(1, weekDuties.length) * 100)}%` }} /></span>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </>
      ) : (
        <section className={`dr-week-overview ${layout}`} aria-label="Weekly duty roster">
          <p className="dr-week-off-note">Saturday and Sunday are weekly off.</p>
          {days.map(({ iso, info, duties }) => (
            <article key={iso} className={`dr-week-day ${selectedDate === iso ? 'is-selected' : ''} ${iso === TODAY ? 'is-today' : ''}`}>
              <header className="dr-week-day-heading"><button type="button" onClick={() => { setSelectedDate(iso); setView('day') }}><strong>{parse(iso).toLocaleDateString('en-GB', { weekday: 'long' })}</strong><span>{formatDate(iso, { day: '2-digit', month: 'short', year: 'numeric' })}</span></button>{iso === TODAY && <em>Today</em>}</header>
              {info.kind !== 'work' ? <p className={`dr-day-note dr-day-note--${info.kind}`}>{info.label}</p> : (
                <div className="dr-week-day-duties">
                  {duties.map(duty => (
                    <button type="button" className="dr-week-duty" key={duty.id} onClick={() => setDetail(duty)}>
                      <span className="dr-week-duty-time"><FiClock aria-hidden="true" />{timeRange(duty.start, duty.end)}</span>
                      <strong>{duty.title}</strong>
                      <span className="dr-week-duty-location"><FiMapPin aria-hidden="true" />{duty.location}</span>
                      <span className="dr-week-duty-incharge"><FiUser aria-hidden="true" />{duty.incharge}</span>
                      <em className={`dr-status dr-status--${statusClass(duty.status)}`}><i />{duty.status}</em>
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {detail && (
        <div className="dr-overlay" onClick={() => setDetail(null)}>
          <div className="dr-dialog" role="dialog" aria-modal="true" aria-label="Duty details" onClick={event => event.stopPropagation()}>
            <div className="dr-dlg-head"><h2>{detail.title}</h2><button type="button" aria-label="Close" onClick={() => setDetail(null)}><FiX /></button></div>
            <p>{fullDate(detail.date)} · {timeRange(detail.start, detail.end)}</p>
            <p className="dr-muted"><FiMapPin aria-hidden="true" /> {detail.location}</p>
            <p className="dr-muted"><FiUser aria-hidden="true" /> In-charge: {detail.incharge}</p>
            <p><span className={`dr-status dr-status--${statusClass(detail.status)}`}><i />{detail.status}</span></p>
            <div className="dr-actions">
              <button type="button" onClick={() => setDetail(null)}>Close</button>
              {detail.status === 'Upcoming' && <button type="button" className="dr-primary" onClick={() => { setDetail(null); showToast('Swap request sent to your in-charge') }}>Request swap</button>}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="dr-toast" role="status">{toast}</div>}
    </main>
  )
}
