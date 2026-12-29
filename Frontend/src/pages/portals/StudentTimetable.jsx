import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiChevronLeft, FiChevronRight, FiClock, FiPrinter, FiSearch } from 'react-icons/fi'
import { profileApi, studentExaminationApi, timetableManagementApi } from '../../api/apiEndpoints'
import StudentTimetableStatus, { isTimetableSectionPending } from './StudentTimetableStatus.jsx'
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

function EntryCard({ row, showTime, isNext }) {
  const lab = isLab(row)
  return <article className={`st-entry st-entry--${lab ? 'lab' : 'theory'}${isNext ? ' st-entry--next' : ''}`}>
    <strong>{row.subjectName || row.subjectCode || row.slotName || 'Class'}</strong>
    {showTime && <span>{time(row.startTime)}–{time(row.endTime)}</span>}
    <span>{room(row) || 'Room to be confirmed'}</span>
    {row.facultyName && <span>{row.facultyName}</span>}
    <span className="st-sr-only">{isNext ? 'Next class · ' : ''}{lab ? 'Lab' : 'Theory'}</span>
  </article>
}

function slotContent(day, slot, filter) {
  const entries = day.cells.get(slot.start) || []
  const shown = entries.filter(row => isBreak(row) || filter(row))
  const continued = !entries.length && [...day.cells.entries()].some(([start, rows]) =>
    start < slot.start && rows.some(row => !isBreak(row) && time(row.endTime) > slot.start))
  return {
    entries, shown, continued,
    isBreakSlot: shown.length > 0 && shown.every(isBreak),
  }
}

function SlotEntries({ day, slot, content, next }) {
  const { entries, shown, continued } = content
  if (!shown.length) return <span className="st-free">
    {entries.length ? 'Filtered' : continued ? 'Continued' : day.available.has(slot.start) ? 'Free Period' : '—'}
  </span>

  return shown.map((row, index) => isBreak(row)
    ? <span className="st-break-label" key={row.timetableEntryId ?? index}>
      {row.slotName || (/lunch/i.test(String(row.slotType || row.entryType)) ? 'Lunch' : 'Break')}
      {!slot.end && <small> {time(row.startTime)}–{time(row.endTime)}</small>}
    </span>
    : <EntryCard key={row.timetableEntryId ?? index} row={row}
      showTime={!slot.end || entries.length > 1} isNext={row === next} />)
}

function TimetableGrid({ grid, today, filter, next }) {
  return <div className="st-scroll" role="region" aria-label="Timetable grid" tabIndex={0}>
    <table className="st-grid">
      <thead><tr><th scope="col">Day / Date</th>{grid.slots.map(slot => <th key={slot.start} scope="col">
        <span>{slot.end ? `${slot.start}–${slot.end}` : slot.start}</span>
      </th>)}</tr></thead>
      <tbody>{grid.days.map(day => {
        const isToday = day.date === today
        return <tr key={day.date} className={isToday ? 'st-today' : undefined}>
          <th scope="row"><strong>{weekday(day.date)}</strong><time dateTime={day.date}>{rangeFormatter.format(utcDay(day.date))}</time>
            {isToday && <span className="st-today-label">Today</span>}
          </th>
          {grid.slots.map(slot => {
            const content = slotContent(day, slot, filter)
            return <td key={slot.start} className={content.isBreakSlot ? 'st-break' : undefined}>
              <SlotEntries day={day} slot={slot} content={content} next={next} />
            </td>
          })}
        </tr>
      })}</tbody>
    </table>
  </div>
}

function DaySchedule({ grid, filter, next }) {
  const [day] = grid.days
  return <ol className="st-day-list" aria-label="Daily timetable">
    {grid.slots.map(slot => {
      const content = slotContent(day, slot, filter)
      return <li key={slot.start} className={content.isBreakSlot ? 'st-break' : undefined}>
        <span className="st-day-time">{slot.end ? `${slot.start}–${slot.end}` : slot.start}</span>
        <div><SlotEntries day={day} slot={slot} content={content} next={next} /></div>
      </li>
    })}
  </ol>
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

function printTimetable() {
  const source = document.querySelector('body > .student-timetable-print')
  if (!source) return
  const printWindow = window.open('', '_blank', 'width=1200,height=900')
  if (!printWindow) return
  printWindow.document.open()
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Student Timetable</title><style>
    @page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{margin:0;padding:0;color:#172b4d;background:#fff;font:10px/1.4 Arial,sans-serif}
    .student-timetable-print{display:block!important;width:100%;color:#172b4d}.student-timetable-print h1{margin:0 0 4px;font-size:18pt}.student-timetable-print p{margin:0 0 4px;font-size:9pt}
    .st-scroll{width:100%;overflow:visible!important}.student-timetable-print table{width:100%;min-width:0;border-collapse:collapse;table-layout:fixed}
    .student-timetable-print th,.student-timetable-print td{padding:5px;border:1px solid #9aa9ba;text-align:left;vertical-align:middle;overflow-wrap:anywhere;font-size:8pt}
    .student-timetable-print thead{display:table-header-group}.student-timetable-print tr,.student-timetable-print .st-day-list li{break-inside:avoid;page-break-inside:avoid}
    .st-grid thead th{text-align:center!important;white-space:nowrap;padding:4px 2px;font-size:6.5pt;background:#e9eef5}.st-grid th:first-child{width:22mm}.st-grid tbody th{width:22mm;text-align:center!important;white-space:normal;background:#f2f5f9}.st-grid tbody th strong,.st-grid tbody th time{display:block;line-height:1.25}.st-grid tbody th time{margin-top:3px}.st-grid td{text-align:center}.st-entry{text-align:left;display:grid;gap:2px;padding:4px;border:1px solid #c8d4e2;border-radius:4px;background:#f4f7fb;break-inside:avoid}.st-entry--lab{background:#eef5ff}.st-entry--theory{background:#f4f7fb}.st-entry strong{font-size:8pt}.st-entry span{font-size:7pt}.st-break{background:#f0f1f2}.st-break-label,.st-free{display:block;text-align:center;color:#526276}.st-day-list{margin:0;padding:0;list-style:none}.st-day-list li{display:grid;grid-template-columns:26mm 1fr;gap:8px;padding:6px 0;border-bottom:1px solid #ccd5df}.st-day-time{font-weight:700}.st-day-list li>div{display:grid;gap:3px}.st-today-label,.st-sr-only{display:none!important}
    @media screen{body{padding:20px}}
  </style></head><body>${source.innerHTML}</body></html>`)
  printWindow.document.close()
  printWindow.focus()
  window.setTimeout(() => {
    if (!printWindow.closed) printWindow.print()
  }, 250)
}

export default function StudentTimetable() {
  const [now, setNow] = useState(() => new Date())
  const [weekOffset, setWeekOffset] = useState(0)
  const [view, setView] = useState(() => window.matchMedia?.('(max-width: 600px)').matches ? 'day' : 'week')
  const [selectedDay, setSelectedDay] = useState(null)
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
      if (current) setScheduleResult(isTimetableSectionPending(error)
        ? { start, attempt, sectionPending: true }
        : { start, attempt, error: true })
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
  const dayDate = selectedDay && selectedDay >= start && selectedDay <= end
    ? selectedDay : weekOffset === 0 ? today : start
  const weekDays = useMemo(() => days?.filter(day => day.date !== end || day.periods.length) || [], [days, end])
  const visibleDays = useMemo(() => view === 'day' ? days?.filter(day => day.date === dayDate) || [] : weekDays,
    [view, days, dayDate, weekDays])
  const allRows = days?.flatMap(day => day.rows) || []
  const grid = useMemo(() => buildGrid(visibleDays), [visibleDays])
  const mapping = allRows.find(row => !isBreak(row)) || {}
  const context = [
    mapping.courseName || profile?.courseName || profile?.course,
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
  const todaySchedule = days?.find(day => day.date === today)
  const next = todaySchedule?.rows
    .filter(row => !isBreak(row) && time(row.startTime) >= timeFormatter.format(now))
    .sort((a, b) => time(a.startTime).localeCompare(time(b.startTime)))[0]
  const current = showExams ? exams : schedule
  const goToToday = () => {
    setWeekOffset(0)
    setSelectedDay(today)
  }
  const changeWeek = direction => {
    setWeekOffset(offset => offset + direction)
    setSelectedDay(null)
  }
  const dayOptions = weekDays.length ? weekDays.map(day => day.date) : Array.from({ length: 6 }, (_, index) => shiftDay(start, index))
  const selectableDays = dayOptions.includes(dayDate) ? dayOptions : [...dayOptions, dayDate].sort()

  const weekLabel = rangeFormatter.formatRange(utcDay(start), utcDay(weekDays.at(-1)?.date || shiftDay(start, 5)))
  const canPrint = Boolean(current && !current.error && (showExams ? examRows.length : grid.slots.length))
  const scheduleContent = !canPrint ? null
    : showExams ? <ExamSchedule rows={examRows} />
      : view === 'day' ? <DaySchedule grid={grid} filter={filter} next={next} />
        : <TimetableGrid grid={grid} today={today} filter={filter} next={next} />

  return <main className="portal-page student-dashboard student-timetable">
    <header className="st-heading">
      <div><h1>My Timetable</h1>{context && <p>{context}</p>}</div>
      {!showExams && weekOffset === 0 && !schedule?.error && !schedule?.sectionPending && <section className="st-next" aria-label="Next class today">
        <FiClock aria-hidden="true" />
        <div>
          <span>Next Class</span>
          {next ? <>
            <strong>{next.subjectName || next.subjectCode || 'Class'}</strong>
            <small>{['Today', [time(next.startTime), time(next.endTime)].filter(Boolean).join('–'), room(next)].filter(Boolean).join(' · ')}</small>
          </> : <strong>{!schedule ? 'Loading today’s schedule…' : !todaySchedule?.periods.length
            ? 'No published timetable today' : 'No more classes scheduled today'}</strong>}
        </div>
      </section>}
    </header>

    <div className="st-toolbar">
      {!showExams && !schedule?.sectionPending && <div className="st-week-nav">
        <button type="button" aria-label="Previous week" onClick={() => changeWeek(-1)}><FiChevronLeft aria-hidden="true" /></button>
        <strong>{weekLabel}</strong>
        <button type="button" aria-label="Next week" onClick={() => changeWeek(1)}><FiChevronRight aria-hidden="true" /></button>
        <button className="st-go-today" type="button" onClick={goToToday}>Today</button>
        {view === 'day' && <label><span className="st-sr-only">Timetable day</span>
          <select value={dayDate} onChange={event => setSelectedDay(event.target.value)}>
            {selectableDays.map(date => <option key={date} value={date}>{weekday(date)} · {rangeFormatter.format(utcDay(date))}</option>)}
          </select>
        </label>}
      </div>}
      <div className="st-switch" role="group" aria-label="Timetable view">
        {[['week', 'Week'], ['day', 'Day'], ['exams', 'Exam Schedule']].map(([id, label]) =>
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        )}
      </div>
    </div>

    <section className="st-schedule" aria-label={showExams ? 'Exam schedule' : 'Class and lab timetable'}>
      {(showExams || !schedule?.sectionPending) && <div className="st-filters">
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
        <button type="button" disabled={!canPrint} onClick={printTimetable}><FiPrinter aria-hidden="true" /> Print / PDF</button>
      </div>}

      {!current ? <p className="st-state" role="status">Loading {showExams ? 'exams' : 'timetable'}…</p>
        : !showExams && (current.sectionPending || current.error)
          ? <StudentTimetableStatus pending={current.sectionPending} onRetry={() => setAttempt(value => value + 1)} />
        : current.error ? <div className="st-state st-state--error" role="alert">
          <span>{current.error}</span>
          <button type="button" onClick={() => showExams ? setExamAttempt(value => value + 1) : setAttempt(value => value + 1)}>Retry</button>
        </div>
        : scheduleContent || <p className="st-state">{showExams ? 'No exams match this view.'
          : `No published timetable for ${view === 'day' ? 'this day' : 'this week'}.`}</p>}
    </section>

    {!showExams && !!grid.slots.length && <ul className="st-legend" aria-label="Timetable legend">
      <li><span className="st-entry--theory" aria-hidden="true" /> Theory</li>
      <li><span className="st-entry--lab" aria-hidden="true" /> Lab</li>
    </ul>}
    {canPrint && createPortal(
      <section className="student-timetable student-timetable-print">
        <h1>{showExams ? 'Exam Schedule' : 'My Timetable'}</h1>
        {context && <p>{context}</p>}
        {!showExams && <p>{view === 'day' ? `${weekday(dayDate)} · ${rangeFormatter.format(utcDay(dayDate))}` : weekLabel}</p>}
        {scheduleContent}
      </section>,
      document.body,
    )}
  </main>
}
