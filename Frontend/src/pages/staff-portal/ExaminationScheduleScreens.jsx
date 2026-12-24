import { useEffect, useMemo, useState } from 'react'
import { FiChevronLeft, FiChevronRight, FiSearch, FiX } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import { useAcademic } from '../../context/AcademicContext'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { list, record } from '../../services/scopedModulesService'
import { DEMO_DATA_NOTE, DEMO_EXAMS, DEMO_SCHEDULES } from './examinationDemoData.js'
import './examination-dedicated.css'

const dateOnly = value => String(value || '').slice(0, 10)
const monthStart = date => new Date(date.getFullYear(), date.getMonth(), 1)

function useExamSchedules() {
  const academic = useAcademic()
  const preview = isPortalPreview()
  const [exams, setExams] = useState([])
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [demo, setDemo] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    if (preview || !academic.selectedCollegeId) {
      setExams(DEMO_EXAMS)
      setSchedules(DEMO_SCHEDULES)
      setLoading(false)
      setError('')
      setDemo(true)
      return undefined
    }
    list('exams', { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId || undefined })
      .then(async rows => {
        const examRows = rows.map(record)
        const groups = await Promise.all(examRows.map(async exam => {
          const examId = exam.examId ?? exam.id
          if (!examId) return []
          return (await list(`exams/${examId}/schedules`, { collegeId: academic.selectedCollegeId })).map(record).map(schedule => ({
            ...schedule,
            examId,
            examName: exam.examName || exam.name || 'Examination',
          }))
        }))
        if (active) {
          const sessions = groups.flat()
          setExams(examRows.length ? examRows : DEMO_EXAMS)
          setSchedules(sessions.length ? sessions : DEMO_SCHEDULES)
          setError('')
          setDemo(!examRows.length || !sessions.length)
        }
      })
      .catch(() => { if (active) { setExams(DEMO_EXAMS); setSchedules(DEMO_SCHEDULES); setError(''); setDemo(true) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [preview, academic.selectedCollegeId, academic.selectedAcademicYearId, attempt])

  return preview || !academic.selectedCollegeId
    ? { exams: DEMO_EXAMS, schedules: DEMO_SCHEDULES, loading: false, error: '', demo: true, academic, retry: () => setAttempt(value => value + 1) }
    : { exams, schedules, loading, error, demo, academic, retry: () => setAttempt(value => value + 1) }
}

export function ExaminationCalendar() {
  const { schedules, loading, error, demo, academic, retry } = useExamSchedules()
  const [cursor, setCursor] = useState(() => monthStart(new Date()))
  const [view, setView] = useState('month')
  const [query, setQuery] = useState('')
  const [selectedSchedule, setSelectedSchedule] = useState(null)

  const visibleSchedules = useMemo(() => schedules.filter(schedule =>
    `${schedule.examName || ''} ${schedule.subjectName || schedule.subjectCode || ''}`.toLowerCase().includes(query.toLowerCase())
  ), [schedules, query])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const start = new Date(year, month, 1)
  const startOffset = start.getDay()
  const days = view === 'month'
    ? Array.from({ length: 42 }, (_, index) => new Date(year, month, index - startOffset + 1))
    : view === 'day'
    ? [new Date(cursor)]
    : Array.from({ length: 7 }, (_, index) => {
      const day = new Date(cursor)
      day.setDate(cursor.getDate() - cursor.getDay() + index)
      return day
    })

  const shift = amount => setCursor(value => view === 'month'
    ? new Date(value.getFullYear(), value.getMonth() + amount, 1)
    : new Date(value.getFullYear(), value.getMonth(), value.getDate() + amount * 7))

  return (
    <main className="exam-dedicated">
      <header className="exam-dedicated__heading"><div><p className="exam-dedicated__eyebrow">EXAMINATION SETUP</p><h1>Examination Calendar</h1><p>Browse live saved subject sessions by date.</p></div></header>
      {demo && <p className="exam-dedicated__demo-note" role="note">Demo workspace · {DEMO_DATA_NOTE}</p>}
      <section className="exam-dedicated__toolbar">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search calendar" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search examination or subject" /></label>
        <div className="exam-dedicated__segmented" role="group" aria-label="Calendar view">
          {['month', 'week', 'day'].map(option => <button type="button" key={option} aria-pressed={view === option} onClick={() => setView(option)}>{option[0].toUpperCase() + option.slice(1)}</button>)}
        </div>
        <div className="exam-dedicated__date-nav">
          <button type="button" onClick={() => view === 'day' ? setCursor(value => new Date(value.getFullYear(), value.getMonth(), value.getDate() - 1)) : shift(-1)} aria-label="Previous period"><FiChevronLeft /></button>
          <strong>{view === 'day' ? cursor.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}</strong>
          <button type="button" onClick={() => view === 'day' ? setCursor(value => new Date(value.getFullYear(), value.getMonth(), value.getDate() + 1)) : shift(1)} aria-label="Next period"><FiChevronRight /></button>
          <button type="button" onClick={() => setCursor(new Date())}>Today</button>
        </div>
      </section>
      {!academic.selectedCollegeId ? <div className="exam-dedicated__notice is-error" role="alert">Select a college to load examination schedules.</div> :
        error ? <div className="exam-dedicated__notice is-error" role="alert">{error} <button type="button" onClick={retry}>Retry</button></div> :
        loading ? <p className="exam-dedicated__state" role="status">Loading calendar…</p> :
        <section className={`exam-calendar ${view === 'week' ? 'is-week' : ''}`} aria-label={`${view} examination calendar`}>
          {days.map(day => {
            const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
            const rows = visibleSchedules.filter(schedule => dateOnly(schedule.examDate || schedule.scheduledDate) === iso)
            return <article className={day.getMonth() !== month ? 'is-outside' : ''} key={iso}>
              <header><strong>{day.getDate()}</strong></header>
              {rows.map(schedule => <button type="button" key={schedule.scheduleId ?? schedule.examScheduleId ?? `${schedule.examId}-${schedule.subjectId}`} className="exam-calendar__event" onClick={() => setSelectedSchedule(schedule)} aria-label={`View ${schedule.subjectName || schedule.subjectCode || 'exam session'} details`}>
                <span>{schedule.startTime || 'Time unavailable'}{schedule.endTime ? `–${schedule.endTime}` : ''}</span>
                <strong>{schedule.subjectName || schedule.subjectCode || 'Scheduled subject'}</strong>
                <small>{schedule.examName}</small>
              </button>)}
            </article>
          })}
        </section>}
      {selectedSchedule && <div className="exam-dedicated__modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedSchedule(null) }}><section className="exam-dedicated__modal" role="dialog" aria-modal="true" aria-labelledby="exam-calendar-detail-title"><header><div><p className="exam-dedicated__eyebrow">SAVED EXAMINATION SESSION</p><h2 id="exam-calendar-detail-title">{selectedSchedule.subjectName || selectedSchedule.subjectCode || 'Examination session'}</h2></div><button type="button" onClick={() => setSelectedSchedule(null)} aria-label="Close session details"><FiX /></button></header><dl><div><dt>Examination</dt><dd>{selectedSchedule.examName}</dd></div><div><dt>Date</dt><dd>{dateOnly(selectedSchedule.examDate || selectedSchedule.scheduledDate) || 'Unavailable'}</dd></div><div><dt>Time</dt><dd>{selectedSchedule.startTime || '—'} – {selectedSchedule.endTime || '—'}</dd></div><div><dt>Hall</dt><dd>{selectedSchedule.roomName || selectedSchedule.classroomName || 'Not assigned'}</dd></div></dl><footer><button type="button" onClick={() => setSelectedSchedule(null)}>Close</button></footer></section></div>}
    </main>
  )
}

export function TimetableManagement() {
  const { schedules, loading, error, demo, academic, retry } = useExamSchedules()
  const [query, setQuery] = useState('')
  const [date, setDate] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const pageSize = 10

  const filtered = useMemo(() => schedules.filter(schedule => {
    const haystack = `${schedule.examName || ''} ${schedule.subjectName || schedule.subjectCode || ''} ${schedule.sectionName || ''}`.toLowerCase()
    return haystack.includes(query.toLowerCase())
      && (!date || dateOnly(schedule.examDate || schedule.scheduledDate) === date)
      && (status === 'all' || String(schedule.status || 'DRAFT').toLowerCase() === status)
  }), [schedules, query, date, status])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize)

  const resetPageForFilters = () => {
    setQuery('')
    setDate('')
    setStatus('all')
    setPage(1)
  }

  return (
    <main className="exam-dedicated">
      <header className="exam-dedicated__heading"><div><p className="exam-dedicated__eyebrow">SCHEDULING & INFRASTRUCTURE</p><h1>Timetable Management</h1><p>Review saved examination subject sessions and edit them through the existing examination workflow.</p></div><Link className="exam-dedicated__action-link" to="/staff-portal/exam-examinations">Manage timetable entries</Link></header>
      {demo && <p className="exam-dedicated__demo-note" role="note">Demo workspace · {DEMO_DATA_NOTE}</p>}
      <section className="exam-dedicated__toolbar exam-dedicated__toolbar--filters">
        <label className="exam-dedicated__search"><FiSearch aria-hidden="true" /><input aria-label="Search timetable" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} placeholder="Search exam, subject or section" /></label>
        <label><span>Date</span><input type="date" value={date} onChange={event => { setDate(event.target.value); setPage(1) }} /></label>
        <label><span>Status</span><select value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}><option value="all">All statuses</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="published">Published</option></select></label>
        <button type="button" onClick={resetPageForFilters}>Clear filters</button>
      </section>
      {!academic.selectedCollegeId ? <div className="exam-dedicated__notice is-error" role="alert">Select a college to load examination schedules.</div> :
        error ? <div className="exam-dedicated__notice is-error" role="alert">{error} <button type="button" onClick={retry}>Retry</button></div> :
        loading ? <p className="exam-dedicated__state" role="status">Loading timetable…</p> :
        <section className="exam-dedicated__panel">
          <div className="exam-dedicated__table-wrap"><table>
            <thead><tr><th>Examination</th><th>Subject</th><th>Section</th><th>Date</th><th>Time</th><th>Room</th><th>Status</th></tr></thead>
            <tbody>{visible.map(schedule => <tr key={schedule.scheduleId ?? schedule.examScheduleId ?? `${schedule.examId}-${schedule.subjectId}`}>
              <td>{schedule.examName || '—'}</td><td>{schedule.subjectName || schedule.subjectCode || '—'}</td><td>{schedule.sectionName || '—'}</td><td>{dateOnly(schedule.examDate || schedule.scheduledDate) || '—'}</td><td>{schedule.startTime || '—'}–{schedule.endTime || '—'}</td><td>{schedule.roomName || schedule.classroomName || '—'}</td><td>{schedule.status || '—'}</td>
            </tr>)}</tbody>
          </table></div>
          {!visible.length && <p className="exam-dedicated__state">No timetable sessions match the current filters.</p>}
          <footer className="exam-dedicated__pagination"><span>{filtered.length} session(s)</span><div><button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page} of {pageCount}</span><button type="button" disabled={page >= pageCount} onClick={() => setPage(value => value + 1)}>Next</button></div></footer>
        </section>}
    </main>
  )
}
