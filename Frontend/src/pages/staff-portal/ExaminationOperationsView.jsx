import { useMemo, useState } from 'react'
import { FiAlertCircle, FiCalendar, FiCheckCircle, FiChevronLeft, FiChevronRight, FiFilter, FiMapPin, FiSearch, FiUsers } from 'react-icons/fi'

const PAGE_COPY = {
  'exam-subject-mapping': ['Subject & Course Mapping', 'Review course, branch, semester and subject mappings associated with examinations.'],
  'exam-registration': ['Exam Registration & Eligibility', 'Review student registration and eligibility information when the relevant service is available.'],
  'exam-student-records': ['Student Exam Records', 'Review examination history and student examination information.'],
  'exam-staff-directory': ['Faculty / Staff Directory', 'Find faculty and staff members who may be assigned examination duties.'],
  'exam-invigilation': ['Invigilator Assignment', 'Review invigilator assignments and identify scheduling conflicts.'],
  'exam-duty-schedule': ['Examination Duty Schedule', 'View examination duties for a selected day or week.'],
  'exam-attendance': ['Exam Attendance & Absentees', 'Review student presence and absentee information for examination sessions.'],
  'exam-monitoring': ['Exam Day Monitoring', 'Monitor current examination operations using records returned by the examination service.'],
  'exam-incidents': ['Incident & Malpractice Records', 'Organise examination incidents and malpractice records.'],
  'exam-evaluation': ['Evaluation & Marks Tracking', 'Review subject-wise evaluation progress and marks workflow status.'],
  'exam-results': ['Results Management', 'Review examination results only where actual result data is available.'],
  'exam-reports': ['Examination Reports', 'Open examination reporting categories supported by the existing system.'],
}

export default function ExaminationOperationsView({ screen }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [title, subtitle] = PAGE_COPY[screen] || ['Examination Operations', 'Examination workspace']
  const isDuty = screen === 'exam-duty-schedule'
  const isIncident = screen === 'exam-incidents'
  const isResults = screen === 'exam-results'
  const isAttendance = screen === 'exam-attendance'
  const unavailableMessage = useMemo(() => {
    if (isDuty) return 'A live invigilator duty schedule is not currently available from the staff portal.'
    if (isIncident) return 'No incident service is connected. Incident records cannot be displayed or submitted from this screen.'
    if (isResults) return 'Official result records are not available from this frontend. No grades or pass percentages are inferred.'
    if (isAttendance) return 'Student examination attendance records are not available. Regular staff attendance remains unchanged.'
    if (screen === 'exam-evaluation') return 'Evaluation progress and marks status require a connected examination evaluation service.'
    if (screen === 'exam-reports') return 'No report data source is connected. Report values and downloads are not fabricated.'
    return 'No live records are currently available for this examination workspace.'
  }, [screen, isDuty, isIncident, isResults, isAttendance])

  const shiftDate = amount => {
    const current = new Date(`${date}T00:00:00`)
    current.setDate(current.getDate() + amount)
    setDate(`${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`)
  }

  return (
    <main className="eov-page">
      <header className="eov-heading">
        <div>
          <p className="eov-eyebrow">EXAMINATION OPERATIONS</p>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </header>

      <section className="eov-filterbar" aria-label="Page filters">
        <label className="eov-search">
          <FiSearch aria-hidden="true" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search records" aria-label={`Search ${title}`} />
        </label>
        <label>
          <span>Status</span>
          <select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
        </label>
        {isDuty && <div className="eov-date-nav" aria-label="Duty date navigation">
          <button type="button" onClick={() => shiftDate(-1)} aria-label="Previous day"><FiChevronLeft /></button>
          <label><span>Duty date</span><input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
          <button type="button" onClick={() => shiftDate(1)} aria-label="Next day"><FiChevronRight /></button>
        </div>}
        <button type="button" className="eov-clear" onClick={() => { setQuery(''); setStatus('all') }}><FiFilter aria-hidden="true" /> Clear filters</button>
      </section>

      <section className="eov-content">
        <header className="eov-content-heading">
          <div>
            <h2>{isDuty ? 'Duty Schedule' : title}</h2>
            <p>{query || status !== 'all' ? 'Filtered view — no local records have been simulated.' : 'Live records and integration status'}</p>
          </div>
          {isDuty && <span className="eov-status"><FiCalendar /> {date}</span>}
        </header>
        <div className="eov-empty" role="status">
          <span className="eov-empty-icon" aria-hidden="true">
            {isResults || isIncident ? <FiAlertCircle /> : isAttendance ? <FiCheckCircle /> : isDuty ? <FiCalendar /> : screen === 'exam-halls' ? <FiMapPin /> : <FiUsers />}
          </span>
          <div>
            <strong>{screen === 'exam-reports' ? 'Reporting data unavailable' : 'No records available'}</strong>
            <p>{unavailableMessage}</p>
          </div>
          {isIncident && <button type="button" className="eov-secondary" disabled>Report Incident</button>}
        </div>
      </section>
    </main>
  )
}

export const SubjectCourseMappingView = () => <ExaminationOperationsView screen="exam-subject-mapping" />
export const ExamRegistrationView = () => <ExaminationOperationsView screen="exam-registration" />
export const StudentExamRecordsView = () => <ExaminationOperationsView screen="exam-student-records" />
export const ExamStaffDirectoryView = () => <ExaminationOperationsView screen="exam-staff-directory" />
export const InvigilationAssignmentView = () => <ExaminationOperationsView screen="exam-invigilation" />
export const ExamDutyScheduleView = () => <ExaminationOperationsView screen="exam-duty-schedule" />
export const ExamAttendanceView = () => <ExaminationOperationsView screen="exam-attendance" />
export const ExamMonitoringView = () => <ExaminationOperationsView screen="exam-monitoring" />
export const ExamIncidentsView = () => <ExaminationOperationsView screen="exam-incidents" />
export const ExamEvaluationView = () => <ExaminationOperationsView screen="exam-evaluation" />
export const ExamResultsView = () => <ExaminationOperationsView screen="exam-results" />
export const ExamReportsView = () => <ExaminationOperationsView screen="exam-reports" />
