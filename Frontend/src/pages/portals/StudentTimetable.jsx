import { useEffect, useMemo, useState } from 'react'
import { FiChevronLeft, FiChevronRight, FiClock, FiPrinter, FiSearch } from 'react-icons/fi'
import { profileApi, studentExaminationApi, timetableManagementApi } from '../../api/apiEndpoints'
import './student-timetable.css'

const calendarZone = 'Asia/Kolkata'
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: calendarZone, year: 'numeric', month: '2-digit', day: '2-digit',
})
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: calendarZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const dayFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' })
const rangeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
})
const dayMs = 86_400_000
const dateKey = date => {
  const parts = dateFormatter.formatToParts(date)
  const part = key => parts.find(item => item.type === key).value
  return [part('year'), part('month'), part('day')].join('-')
}
const utcDay = key => new Date(`${key}T00:00:00Z`)
const shiftDay = (key, days) => new Date(utcDay(key).getTime() + days * dayMs).toISOString().slice(0, 10)
const weekStart = date => shiftDay(date, -((utcDay(date).getUTCDay() + 6) % 7))
const weekday = key => dayFormatter.format(utcDay(key))
const time = value => /^\d{2}:\d{2}/.test(String(value ?? '')) ? String(value).slice(0, 5) : ''
const lower = value => String(value ?? '').trim().toLowerCase()
const subjectKey = row => String(row.subjectId ?? row.subjectCode ?? row.subjectName ?? '')
const room = row => row.classroomName || row.classroomCode || row.roomName
const isLab = row => /\b(lab|laboratory|practical|workshop)\b/i.test(
  [row.entryType, row.slotName, row.subjectName].join(' ').replaceAll('_', ' '),
)
const breakLabel = /^(break|short break|lunch|lunch break|recess|interval)$/i
const isBreak = row => breakLabel.test(String(row.slotType || row.entryType || '').trim()) ||
  breakLabel.test(String(row.slotName || '').trim())
const matchesSearch = (row, query) =>
  [row.subjectName, row.subjectCode, row.facultyName, row.examName, room(row)]
    .some(value => lower(value).includes(query))

async function loadDay(date) {
  const rows = await timetableManagementApi.get('/views/me', { date })
  if (!Array.isArray(rows)) throw new Error('The timetable API returned an invalid response.')
  const day = lower(weekday(date))
  return { date, rows: rows.filter(row => !row.dayOfWeek || lower(row.dayOfWeek) === day) }
}

const periodKey = row => `${time(row.startTime)}–${time(row.endTime)}`

async function loadPublishedPeriods(startDate) {
  const days = await timetableManagementApi.get('/views/me/periods', { startDate })
  if (!Array.isArray(days) || days.some(day => !Array.isArray(day.periods)))
    throw new Error('The timetable API returned invalid published periods.')
  return days
}

function alignToPublishedPeriods(days, publishedDays) {
  const schedules = new Map(publishedDays.map(day => [day.date, day]))
  return days.map(day => {
    const schedule = schedules.get(day.date)
    if (!schedule) return { ...day, rows: [], periods: [] }

    const teachingPeriods = new Set(schedule.periods.filter(period => !isBreak(period)).map(periodKey))
    const lessons = day.rows.filter(row => !isBreak(row) &&
      String(row.timetableId) === String(schedule.timetableId) && teachingPeriods.has(periodKey(row)))
    const breaks = schedule.periods.filter(isBreak)
    return { ...day, rows: [...lessons, ...breaks], periods: schedule.periods }
  })
}

function buildGrid(schedule) {
  const columns = new Map()
  const days = schedule.map(day => {
    const cells = new Map()
    const available = new Set()
    for (const row of day.periods) {
      const start = time(row.startTime)
      const end = time(row.endTime)
      if (!start || !end) continue
      if (!columns.has(start)) columns.set(start, new Set())
      columns.get(start).add(end)
      available.add(start)
    }
    for (const row of day.rows) {
      const start = time(row.startTime)
      if (!available.has(start)) continue
      if (!cells.has(start)) cells.set(start, [])
      cells.get(start).push(row)
    }
    return { date: day.date, cells, available }
  })
  const slots = [...columns.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([start, ends]) => ({ start, end: ends.size === 1 ? [...ends][0] : null }))
  return { slots, days }
}

function EntryCard({ row, showTime }) {
  const lab = isLab(row)
  return <article className={`st-entry st-entry--${lab ? 'lab' : 'theory'}`}>
    <strong>{row.subjectName || row.subjectCode || row.slotName || 'Class'}</strong>
    {showTime && <span>{time(row.startTime)}–{time(row.endTime)}</span>}
    <span>{room(row) || 'Room to be confirmed'}</span>
    {row.facultyName && <span>{row.facultyName}</span>}
    <span className="st-sr-only">{lab ? 'Lab' : 'Theory'}</span>
  </article>
}

function TimetableGrid({ grid, today, filter }) {
  return <div className="st-scroll" role="region" aria-label="Timetable grid" tabIndex={0}>
    <table className="st-grid">
      <thead><tr><th scope="col">Day</th>{grid.slots.map(slot => <th key={slot.start} scope="col">
        <span>{slot.end ? `${slot.start}–${slot.end}` : slot.start}</span>
      </th>)}</tr></thead>
      <tbody>{grid.days.map(day => <tr key={day.date} className={day.date === today ? 'st-today' : undefined}>
        <th scope="row">{weekday(day.date)} <span>{utcDay(day.date).getUTCDate()}</span></th>
        {grid.slots.map(slot => {
          const entries = day.cells.get(slot.start) || []
          const shown = entries.filter(row => isBreak(row) || filter(row))
          const alreadyInSession = entries.length === 0 && [...day.cells.entries()].some(([start, rows]) =>
            start < slot.start && rows.some(row => time(row.endTime) > slot.start)
          )
          return <td key={slot.start} className={shown.length && shown.every(isBreak) ? 'st-break' : undefined}>
            {shown.length ? shown.map((row, index) => isBreak(row)
              ? <span className="st-break-label" key={row.timetableEntryId ?? index}>
                {row.slotName || 'Break'}{!slot.end && <small> {time(row.startTime)}–{time(row.endTime)}</small>}
              </span>
              : <EntryCard key={row.timetableEntryId ?? index} row={row} showTime={!slot.end || entries.length > 1} />)
              : <span className="st-free">{entries.length ? 'Filtered' : alreadyInSession ? 'Continued' : day.available.has(slot.start) ? 'Free' : '—'}</span>}
          </td>
        })}
      </tr>)}</tbody>
    </table>
  </div>
}

function ExamSchedule({ rows }) {
  return <div className="st-scroll" role="region" aria-label="Exam schedule" tabIndex={0}>
    <table className="st-exam-grid"><thead><tr>
      {['Date', 'Examination', 'Subject', 'Time', 'Room', 'Status'].map(label => <th scope="col" key={label}>{label}</th>)}
    </tr></thead><tbody>{rows.map((row, index) => <tr key={row.examScheduleId ?? index}>
      <td>{row.examDate ? rangeFormatter.format(utcDay(String(row.examDate).slice(0, 10))) : '—'}</td>
      <td>{row.examName || row.examinationName || '—'}</td>
      <td>{row.subjectName || row.subjectCode || '—'}</td>
      <td>{[time(row.startTime), time(row.endTime)].filter(Boolean).join('–') || '—'}</td>
      <td>{room(row) || '—'}</td><td>{row.status || 'Scheduled'}</td>
    </tr>)}</tbody></table>
  </div>
}

export default function StudentTimetable() {
  const [now, setNow] = useState(() => new Date())
  const [weekOffset, setWeekOffset] = useState(0)
  const [view, setView] = useState('week')
  const [scheduleResult, setScheduleResult] = useState(null)
  const [examResult, setExamResult] = useState(null)
  const [profile, setProfile] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [examAttempt, setExamAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [type, setType] = useState('')
  const today = dateKey(now)
  const start = shiftDay(weekStart(today), 7 * weekOffset)
  const end = shiftDay(start, 6)
  const schedule = scheduleResult?.start === start && scheduleResult.attempt === attempt ? scheduleResult : null
  const exams = examResult?.attempt === examAttempt ? examResult : null
  const showExams = view === 'exams'

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let current = true
    profileApi.getProfile().then(data => { if (current) setProfile(data) }).catch(() => {})
    return () => { current = false }
  }, [])

  useEffect(() => {
    let current = true
    const classes = Promise.all(Array.from({ length: 7 }, (_, offset) => loadDay(shiftDay(start, offset))))
    Promise.all([classes, loadPublishedPeriods(start)]).then(([days, periods]) => {
      if (current) setScheduleResult({ start, attempt, days: alignToPublishedPeriods(days, periods) })
    }).catch(error => {
      if (current) setScheduleResult({ start, attempt, error: error.message || 'Unable to load your timetable.' })
    })
    return () => { current = false }
  }, [start, attempt])

  useEffect(() => {
    if (!showExams) return
    let current = true
    studentExaminationApi.getSchedule().then(rows => {
      if (!Array.isArray(rows)) throw new Error('The exam schedule API returned an invalid response.')
      if (current) setExamResult({ attempt: examAttempt, rows })
    }).catch(error => {
      if (current) setExamResult({ attempt: examAttempt, error: error.message || 'Unable to load your examination schedule.' })
    })
    return () => { current = false }
  }, [showExams, examAttempt])

  const days = schedule?.days
  const visibleDays = useMemo(() => {
    if (!days) return []
    if (view === 'day') return days.filter(day => day.date === today)
    return days.filter(day => day.date !== end || day.periods.length)
  }, [days, view, today, end])
  const allRows = days?.flatMap(day => day.rows) || []
  const grid = useMemo(() => buildGrid(visibleDays), [visibleDays])
  const mapping = allRows.find(row => !isBreak(row)) || {}
  const context = [
    mapping.branchName || profile?.branchName || profile?.branch,
    mapping.semesterName || profile?.semesterName || profile?.semester,
    mapping.sectionName || profile?.sectionName || profile?.section,
  ].filter(Boolean).join(' · ')
  const subjects = [...new Map(allRows.filter(row => !isBreak(row) && subjectKey(row))
    .map(row => [subjectKey(row), row.subjectName || row.subjectCode])).entries()]
  const search = lower(query)
  const filter = row => matchesSearch(row, search) && (!subject || subjectKey(row) === subject) &&
    (!type || isLab(row) === (type === 'lab'))
  const studentSection = lower(profile?.sectionName || profile?.sectionCode || profile?.section || mapping.sectionName)
  const examRows = (exams?.rows || []).filter(row => {
    const status = row.statusValue ?? row.status
    const active = status == null || status === '' || (Number.isFinite(Number(status)) ? Number(status) === 1
      : ['active', 'scheduled', 'published', 'upcoming'].includes(lower(status)))
    const matchesSection = !studentSection || [row.sectionName, row.sectionCode].some(name => lower(name) === studentSection)
    return active && matchesSection && matchesSearch(row, search)
  }).sort((a, b) => String(a.examDate || '').localeCompare(String(b.examDate || '')) || time(a.startTime).localeCompare(time(b.startTime)))
  const next = days?.find(day => day.date === today)?.rows.filter(row => !isBreak(row) && time(row.startTime) >= timeFormatter.format(now))
    .sort((a, b) => time(a.startTime).localeCompare(time(b.startTime)))[0]
  const current = showExams ? exams : schedule
  const switchView = nextView => {
    setView(nextView)
    if (nextView === 'day') setWeekOffset(0)
  }
  const changeWeek = direction => {
    setView('week')
    setWeekOffset(offset => offset + direction)
  }

  return <main className="portal-page student-dashboard student-timetable">
    <header className="st-heading">
      <div><h1>My Timetable</h1>{context && <p>{context}</p>}</div>
      <div className="st-controls">
        <div className="st-switch" role="group" aria-label="Timetable view">
          {[['day', 'Today'], ['week', 'Full Week'], ['exams', 'Exam Schedule']].map(([id, label]) =>
            <button key={id} type="button" aria-pressed={view === id} onClick={() => switchView(id)}>{label}</button>
          )}
        </div>
        {!showExams && <div className="st-week-nav">
          <button type="button" aria-label="Previous week" onClick={() => changeWeek(-1)}><FiChevronLeft aria-hidden="true" /></button>
          <strong>{view === 'day' ? rangeFormatter.format(utcDay(today))
            : rangeFormatter.formatRange(utcDay(start), utcDay(visibleDays.at(-1)?.date || end))}</strong>
          <button type="button" aria-label="Next week" onClick={() => changeWeek(1)}><FiChevronRight aria-hidden="true" /></button>
        </div>}
      </div>
    </header>

    {!showExams && weekOffset === 0 && schedule?.days && <section className="st-next" aria-label="Next class today">
      <strong><FiClock aria-hidden="true" /> Next class today</strong>
      <span>{next ? [time(next.startTime), next.subjectName || next.subjectCode || 'Class', room(next)].filter(Boolean).join(' · ')
        : 'No more classes scheduled today'}</span>
    </section>}

    <section className="st-schedule" aria-label={showExams ? 'Exam schedule' : 'Class and lab timetable'}>
      <div className="st-filters">
        <label className="st-search"><FiSearch aria-hidden="true" /><span className="st-sr-only">Search timetable</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search subject, faculty or room" />
        </label>
        {!showExams && <>
          <label><span className="st-sr-only">Subject</span><select value={subject} onChange={event => setSubject(event.target.value)}>
            <option value="">All subjects</option>
            {subjects.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label><span className="st-sr-only">Session type</span><select value={type} onChange={event => setType(event.target.value)}>
            <option value="">Theory and labs</option><option value="theory">Theory only</option><option value="lab">Labs only</option>
          </select></label>
        </>}
        <button type="button" onClick={() => { setQuery(''); setSubject(''); setType('') }} disabled={!query && !subject && !type}>Clear filters</button>
        <button type="button" onClick={() => window.print()}><FiPrinter aria-hidden="true" /> Print / PDF</button>
      </div>

      {!current ? <p className="st-state" role="status">Loading {showExams ? 'exams' : 'timetable'}…</p>
        : current.error ? <div className="st-state st-state--error" role="alert">
          <span>{current.error}</span>
          <button type="button" onClick={() => showExams ? setExamAttempt(value => value + 1) : setAttempt(value => value + 1)}>Retry</button>
        </div>
          : showExams ? (examRows.length ? <ExamSchedule rows={examRows} />
            : <p className="st-state">No exams match this view.</p>)
            : grid.slots.length ? <TimetableGrid grid={grid} today={today} filter={filter} />
              : <p className="st-state">No classes are scheduled {view === 'day' ? 'today' : 'this week'}.</p>}
    </section>

    {!showExams && !!grid.slots.length && <ul className="st-legend" aria-label="Timetable legend">
      <li><span className="st-entry--theory" aria-hidden="true" /> Theory</li>
      <li><span className="st-entry--lab" aria-hidden="true" /> Lab</li>
    </ul>}
  </main>
}
