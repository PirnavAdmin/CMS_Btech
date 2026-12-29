import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiCalendar, FiClipboard, FiMapPin, FiUsers } from 'react-icons/fi'
import { useAcademic } from '../../context/AcademicContext'
import { list, record } from '../../services/scopedModulesService'
import './examination-dedicated.css'

const dateOnly = value => String(value || '').slice(0, 10)
const examId = exam => exam.examId ?? exam.id
const scheduleId = schedule => schedule.examScheduleId ?? schedule.scheduleId ?? schedule.id
const hasInvigilator = schedule => Boolean(schedule.invigilatorFacultyId || schedule.facultyId || schedule.invigilatorName || schedule.facultyName)

/** Examination overview rendered inside the shared Staff Dashboard. */
export default function ExaminationDashboard() {
  const academic = useAcademic()
  const [state, setState] = useState({ loading: true, error: '', exams: [], schedules: [], allocations: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    if (!academic.selectedCollegeId) {
      setState({ loading: false, error: 'Select a college to load the examination overview.', exams: [], schedules: [], allocations: [] })
      return undefined
    }
    const scope = {
      collegeId: academic.selectedCollegeId,
      ...(academic.selectedAcademicYearId ? { academicYearId: academic.selectedAcademicYearId } : {}),
    }
    setState(current => ({ ...current, loading: true, error: '' }))
    Promise.all([list('exams', scope), list('exam-schedules/hall-allocations', scope)])
      .then(async ([examRows, allocationRows]) => {
        const exams = examRows.map(record)
        const scheduleGroups = await Promise.all(exams.map(async exam => {
          const id = examId(exam)
          if (id == null) return []
          const rows = await list(`exams/${id}/schedules`, scope)
          return rows.map(row => ({ ...record(row), examId: id, examName: exam.examName || exam.name || 'Examination' }))
        }))
        if (active) setState({ loading: false, error: '', exams, schedules: scheduleGroups.flat(), allocations: allocationRows.map(record) })
      })
      .catch(error => {
        if (active) setState({ loading: false, error: error?.message || 'Examination overview is unavailable.', exams: [], schedules: [], allocations: [] })
      })
    return () => { active = false }
  }, [academic.selectedCollegeId, academic.selectedAcademicYearId, attempt])

  const upcoming = useMemo(() => state.schedules
    .filter(schedule => dateOnly(schedule.examDate || schedule.scheduledDate) >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => dateOnly(a.examDate || a.scheduledDate).localeCompare(dateOnly(b.examDate || b.scheduledDate))), [state.schedules])
  const allocatedScheduleIds = new Set(state.allocations.map(row => String(row.examScheduleId ?? row.scheduleId ?? '')))
  const unassigned = state.schedules.filter(schedule => !hasInvigilator(schedule)).length
  const cards = [
    { label: 'Examinations', value: state.exams.length, icon: FiClipboard },
    { label: 'Upcoming sessions', value: upcoming.length, icon: FiCalendar },
    { label: 'Hall allocations', value: state.allocations.length, icon: FiMapPin },
    { label: 'Unassigned invigilator duties', value: unassigned, icon: FiUsers },
  ]

  return <section className="exam-dedicated exam-dashboard exam-dashboard--embedded" aria-labelledby="staff-exam-overview-title">
    <header className="exam-dedicated__heading"><div><p className="exam-dedicated__eyebrow">EXAMINATION OPERATIONS</p><h2 id="staff-exam-overview-title">Examination overview</h2><p>Summary from saved examinations, schedules and hall allocations.</p></div></header>
    {state.error && <div className="exam-dedicated__notice is-error" role="alert">{state.error}<button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>}
    <section className="exam-dashboard__cards" aria-label="Examination overview statistics">
      {cards.map(({ label, value, icon: Icon }) => <article key={label} className="exam-dashboard__card"><span className="exam-dashboard__card-icon"><Icon aria-hidden="true" /></span><div><strong>{state.loading ? 'Loading…' : value}</strong><span>{label}</span></div></article>)}
    </section>
    <div className="exam-dashboard__grid">
      <section className="exam-dedicated__panel"><header className="exam-dedicated__panel-heading"><div><h3>Upcoming timetable</h3><p>Saved sessions in date order</p></div><Link to="/staff-portal/exam-calendar">Full calendar</Link></header>
        {state.loading ? <p className="exam-dedicated__state" role="status">Loading timetable…</p> : !upcoming.length ? <p className="exam-dedicated__state">No upcoming sessions are available from saved records.</p> : <div className="exam-dashboard__table-wrap"><table><thead><tr><th>Examination</th><th>Subject</th><th>Date</th><th>Time</th><th>Hall</th></tr></thead><tbody>{upcoming.slice(0, 5).map((schedule, index) => <tr key={scheduleId(schedule) ?? `${schedule.examId}-${index}`}><td>{schedule.examName}</td><td>{schedule.subjectName || schedule.subjectCode || '—'}</td><td>{dateOnly(schedule.examDate || schedule.scheduledDate) || '—'}</td><td>{schedule.startTime || '—'}–{schedule.endTime || '—'}</td><td>{schedule.roomName || schedule.classroomName || (allocatedScheduleIds.has(String(scheduleId(schedule))) ? 'Allocated' : 'Not assigned')}</td></tr>)}</tbody></table></div>}
      </section>
      <section className="exam-dedicated__panel"><header className="exam-dedicated__panel-heading"><div><h3>Examination quick actions</h3><p>Open an existing examination workflow</p></div></header><div className="exam-dashboard__actions">
        <Link to="/staff-portal/exam-examinations"><FiClipboard aria-hidden="true" /><span>Exam Management</span></Link>
        <Link to="/staff-portal/exam-timetable"><FiCalendar aria-hidden="true" /><span>Timetable Management</span></Link>
        <Link to="/staff-portal/exam-halls"><FiMapPin aria-hidden="true" /><span>Hall allocations</span></Link>
        <Link to="/staff-portal/exam-invigilation"><FiUsers aria-hidden="true" /><span>Invigilator duties</span></Link>
      </div></section>
    </div>
  </section>
}
