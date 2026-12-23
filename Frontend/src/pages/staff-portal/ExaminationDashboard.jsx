import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiCalendar, FiClipboard, FiGrid, FiMapPin, FiUsers } from 'react-icons/fi'
import { useAcademic } from '../../context/AcademicContext'
import { list, record } from '../../services/scopedModulesService'
import './examination-dedicated.css'

const dateOnly = value => String(value || '').slice(0, 10)

export default function ExaminationDashboard() {
  const academic = useAcademic()
  const [exams, setExams] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    if (!academic.selectedCollegeId) return undefined
    setLoading(true)
    setError('')
    list('exams', { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId || undefined })
      .then(rows => { if (active) { setExams(rows.map(record)); setError('') } })
      .catch(requestError => { if (active) setError(requestError?.backendMessage || requestError?.message || 'Examination information could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [academic.selectedCollegeId, academic.selectedAcademicYearId, attempt])

  const today = new Date().toISOString().slice(0, 10)
  const upcoming = exams
    .filter(exam => dateOnly(exam.startDate) > today)
    .sort((a, b) => dateOnly(a.startDate).localeCompare(dateOnly(b.startDate)))

  const cards = [
    { label: 'Total examinations', value: loading && academic.selectedCollegeId ? 'Loading…' : !academic.selectedCollegeId || error ? 'Unavailable' : exams.length, icon: FiClipboard },
    { label: 'Upcoming examinations', value: loading && academic.selectedCollegeId ? 'Loading…' : !academic.selectedCollegeId || error ? 'Unavailable' : upcoming.length, icon: FiCalendar },
    { label: 'Registered students', value: 'Unavailable', icon: FiUsers },
    { label: 'Available halls', value: 'Unavailable', icon: FiMapPin },
  ]

  return (
    <main className="exam-dedicated exam-dashboard">
      <header className="exam-dedicated__heading">
        <div>
          <p className="exam-dedicated__eyebrow">EXAMINATION OFFICE</p>
          <h1>Examination Dashboard</h1>
          <p>Review live examination activity and open the most common workflows.</p>
        </div>
      </header>

      {(!academic.selectedCollegeId || error) && <div className="exam-dedicated__notice is-error" role="alert">{!academic.selectedCollegeId ? 'Select a college to load examination information.' : error} {error && <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button>}</div>}

      <section className="exam-dashboard__cards" aria-label="Examination summary">
        {cards.map(card => {
          const Icon = card.icon
          return <article key={card.label} className="exam-dashboard__card">
            <span className="exam-dashboard__card-icon"><Icon aria-hidden="true" /></span>
            <div><strong>{card.value}</strong><span>{card.label}</span></div>
          </article>
        })}
      </section>

      <div className="exam-dashboard__grid">
        <section className="exam-dedicated__panel">
          <header className="exam-dedicated__panel-heading"><div><h2>Upcoming examinations</h2><p>Saved examinations with a future start date</p></div></header>
          {!academic.selectedCollegeId ? <p className="exam-dedicated__state">Select a college to load upcoming examinations.</p> :
            loading ? <p className="exam-dedicated__state" role="status">Loading examinations…</p> :
            error ? <p className="exam-dedicated__state">Upcoming examinations are unavailable.</p> :
            !upcoming.length ? <p className="exam-dedicated__state">No upcoming examinations are available from live records.</p> :
            <div className="exam-dashboard__table-wrap"><table>
              <thead><tr><th>Examination</th><th>Date</th><th>Session</th><th>Status</th></tr></thead>
              <tbody>{upcoming.slice(0, 5).map(exam => <tr key={exam.examId ?? exam.id}>
                <td><strong>{exam.examName || exam.name || 'Examination'}</strong><small>{exam.examCode || 'No code'}</small></td>
                <td>{dateOnly(exam.startDate) || '—'}</td>
                <td>{exam.sessionName || exam.session || '—'}</td>
                <td>{exam.statusName || exam.status || '—'}</td>
              </tr>)}</tbody>
            </table></div>}
        </section>

        <section className="exam-dedicated__panel">
          <header className="exam-dedicated__panel-heading"><div><h2>Quick actions</h2><p>Open a dedicated examination workflow</p></div></header>
          <div className="exam-dashboard__actions">
            <Link to="/staff-portal/exam-examinations"><FiClipboard aria-hidden="true" /><span>Create / manage examination</span><FiArrowRight /></Link>
            <Link to="/staff-portal/exam-timetable"><FiCalendar aria-hidden="true" /><span>Manage timetable</span><FiArrowRight /></Link>
            <Link to="/staff-portal/exam-halls"><FiMapPin aria-hidden="true" /><span>Allocate halls</span><FiArrowRight /></Link>
            <Link to="/staff-portal/exam-invigilation"><FiUsers aria-hidden="true" /><span>Assign invigilators</span><FiArrowRight /></Link>
          </div>
        </section>
      </div>

      <section className="exam-dedicated__panel exam-dashboard__navigation">
        <header className="exam-dedicated__panel-heading"><div><h2>Main workflows</h2><p>Open a module page</p></div></header>
        <nav aria-label="Examination workflows">
          <Link to="/staff-portal/exam-calendar"><FiCalendar /> Calendar</Link>
          <Link to="/staff-portal/exam-subject-mapping"><FiGrid /> Subject mapping</Link>
          <Link to="/staff-portal/exam-attendance"><FiUsers /> Attendance</Link>
          <Link to="/staff-portal/exam-results"><FiClipboard /> Results</Link>
        </nav>
      </section>
    </main>
  )
}
