import { sectionAssignmentNotice } from './studentAcademicStatus.js'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiCalendar, FiCheckCircle, FiArrowRight, FiBookOpen, FiClipboard, FiFileText, FiCreditCard, FiCoffee } from 'react-icons/fi'
import {
  API_BASE_URL, authenticatedRequest, profileApi, studentAnnouncementsApi,
  studentExaminationApi, studentFeePortalApi, timetableManagementApi,
} from '../../api/apiEndpoints'
import { loadStudentAttendanceTerm } from '../../utils/studentAttendanceTerm.js'
import studentIllustration from '../../assets/student-dashboard-illustration.png'
import './student-dashboard.css'
import './student-dashboard-overview.css'
import StudentTimetable from './StudentTimetable'
import StudentTimetableStatus, { isTimetableSectionPending } from './StudentTimetableStatus.jsx'
import StudentAssignments from './StudentAssignments'
import StudentExaminations from './StudentExaminations'
import StudentStudyMaterials from './StudentStudyMaterials'
import StudentAttendance from './StudentAttendance'
import StudentGradesReports from './StudentGradesReports'
import StudentAnnouncements from './StudentAnnouncements'
import StudentFeeManagement from './StudentFeeManagement'
import StudentLibrary from './StudentLibrary'
import StudentMessages from './StudentMessages'
import StudentProfile from './StudentProfile'
import StudentPlacements from './StudentPlacements.jsx'
import StudentPlacementTraining from './StudentPlacementTraining.jsx'
import StudentTransport from './StudentTransport.jsx'

const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const display = value => value == null || String(value).trim() === '' ? 'Not available' : value
const calendarDate = value => /^\d{4}-\d{2}-\d{2}/.test(value || '') ? value.slice(0, 10) : ''
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const feeAmount = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const dateValue = value => new Date(`${value}T00:00:00Z`)
const deadlineLabel = value => {
  const day = dateValue(calendarDate(value))
  return Number.isNaN(day.getTime()) ? '' : dayFormat.format(day)
}
const isSubmitted = row => ['submitted', 'late'].includes(String(row.submissionStatus || '').toLowerCase())
const isAttended = row => ['PRESENT', 'LATE'].includes(String(row.attendanceStatus || '').toUpperCase())
const percentage = (attended, total) => `${(100 * attended / total).toFixed(1)}%`

const getStudentRows = async path => {
  const response = await authenticatedRequest(API_BASE_URL + path)
  return response?.data
}
const dashboardFeeds = [
  ['subjects', () => getStudentRows('/api/v1/student-portal/subjects')],
  ['assignments', () => getStudentRows('/api/v1/student-portal/assignments')],
  ['exams', () => studentExaminationApi.getSchedule()],
  ['materials', () => getStudentRows('/api/v1/student-portal/materials?page=1&pageSize=5')],
]

function monthlyAttendance(rows) {
  const months = new Map()
  for (const row of rows) {
    const month = calendarDate(row.attendanceDate).slice(0, 7)
    if (!month || Number.isNaN(dateValue(month + '-01').getTime())) continue
    const stats = months.get(month) || { total: 0, attended: 0 }
    stats.total += 1
    if (isAttended(row)) stats.attended += 1
    months.set(month, stats)
  }
  return [...months.entries()].sort(([a], [b]) => b.localeCompare(a))
}

function Summary({ icon: Icon, title, value, description, to, tone }) {
  return <Link className={`so-metric so-${tone}`} to={to}>
    <span className="so-icon"><Icon aria-hidden="true" /></span>
    <span className="so-metric-copy"><span>{title}</span><strong>{value}</strong><small>{description}</small></span>
    <FiArrowRight className="so-metric-arrow" aria-hidden="true" />
  </Link>
}

function PanelHeading({ title, to, label = 'View all' }) {
  return <header className="so-panel-heading">
    <h2>{title}</h2>
    {to && <Link to={to} aria-label={label === 'View all' ? `View all ${title.toLowerCase()}` : undefined}>
      {label} <FiArrowRight aria-hidden="true" />
    </Link>}
  </header>
}

function DashboardCard({ title, to, feed, empty, onRetry, children }) {
  return <section className="so-panel">
    <PanelHeading title={title} to={to} />
    {feed?.rows && children ? children : <p className="so-message" role={feed?.failed ? 'alert' : 'status'}>
      {feed?.sectionPending ? 'Subjects will appear after your section is assigned.'
          : feed?.failed ? `Could not load ${title.toLowerCase()}.` : !feed ? 'Loading…' : empty}
    </p>}
    {feed?.failed && onRetry && <button type="button" onClick={onRetry}>Retry</button>}
  </section>
}

function DashboardList({ entries, limit = 4 }) {
  return <ul className="so-list">{entries.slice(0, limit).map(({ id, title, detail }) =>
    <li key={id}><strong>{title}</strong>{detail && <small>{detail}</small>}</li>
  )}</ul>
}

function FeeReminder({ fee, today }) {
  const data = fee?.data
  let label = 'Fee balance'
  let value = '—'
  let detail = fee?.failed ? 'Could not load your fee details.' : 'Loading fee details…'
  if (data) {
    const unpaid = data.items.filter(item => item.balanceAmount > 0 && deadlineLabel(item.dueDate))
      .sort((a, b) => calendarDate(a.dueDate).localeCompare(calendarDate(b.dueDate)))
    const next = unpaid[0]
    label = 'Outstanding balance'
    value = feeAmount.format(data.balanceAmount)
    detail = !data.items.length ? 'No fees allocated yet.' : 'No payment due.'
    if (data.balanceAmount > 0) {
      const dueLabel = next && calendarDate(next.dueDate) < today ? 'Overdue since' : 'Next payment due'
      detail = next ? `${dueLabel} ${deadlineLabel(next.dueDate)} · ${feeAmount.format(next.balanceAmount)}`
        : 'No due date available for the outstanding balance.'
    }
  }
  return <section className="so-panel so-fees" aria-labelledby="student-fee-reminder-title">
    <header className="so-panel-heading"><h2 id="student-fee-reminder-title">Fee Reminder</h2>
      <span className="so-icon"><FiCreditCard aria-hidden="true" /></span>
    </header>
    <p className="so-fee-label">{label}</p>
    <strong className="so-fee-value">{value}</strong>
    <p className="so-fee-detail" role={fee?.failed ? 'alert' : undefined}>{detail}</p>
    <Link className="so-panel-link" to="/student-portal/fees">View fee details <FiArrowRight aria-hidden="true" /></Link>
  </section>
}

function ProgressOverview({ attendance }) {
  const months = monthlyAttendance(attendance?.rows || []).slice(0, 4)
  return <section className="so-panel">
    <PanelHeading title="Monthly attendance" to="/student-portal/attendance" label="View attendance" />
    {months.length ? <ul className="so-list so-attendance">{months.map(([month, stats]) => (
      <li key={month}>
        <div><strong>{monthFormat.format(dateValue(month + '-01'))}</strong><strong>{percentage(stats.attended, stats.total)}</strong></div>
        <progress aria-label={monthFormat.format(dateValue(month + '-01'))} value={stats.attended} max={stats.total} />
        <small>{stats.attended} of {stats.total} attended</small>
      </li>
    ))}</ul> : <p className="so-message" role={attendance?.failed ? 'alert' : 'status'}>
        {attendance?.failed ? 'Could not load attendance.' : !attendance ? 'Loading attendance…'
          : attendance.sectionPending ? 'Attendance is waiting for your section assignment.' : 'No attendance recorded for this semester yet.'}
    </p>}
  </section>
}

function AnnouncementsSummaryCard({ items, error }) {
  return <section className="so-panel">
    <PanelHeading title="College announcements" to="/student-portal/notifications" />
    {error ? <p className="so-message" role="alert">{error}</p>
      : !items ? <p className="so-message" role="status">Loading announcements…</p>
      : !items.length ? <p className="so-message">No college notices or holiday circulars yet.</p>
      : <DashboardList entries={items.map((row, index) => ({
        id: row.announcementId ?? row.id ?? index,
        title: row.title,
        detail: [row.holidayDate ? 'Holiday' : row.categoryName || 'Notice',
          deadlineLabel(row.holidayDate || row.publishedOn), row.priorityName && `${row.priorityName} priority`,
          row.publishedByName].filter(Boolean).join(' · '),
      }))} />}
  </section>
}

export default function LiveStudentDashboard() {
  const [state, setState] = useState({ loading: true, profile: null, timetable: null, announcements: null, feeds: {}, error: '', timetableError: '', announcementsError: '' })
  const [retry, setRetry] = useState(0)
  const load = useCallback(async (isActive) => {
    setState({ loading: true, profile: null, timetable: null, announcements: null, feeds: {}, error: '', timetableError: '', announcementsError: '' })
    try {
      const profile = await profileApi.getProfile()
      if (!isActive()) return
      setState(current => ({ ...current, profile, loading: false }))
      studentAnnouncementsApi.list({ page: 1, pageSize: 5 })
        .then(rows => { if (isActive()) setState(current => ({ ...current, announcements: Array.isArray(rows) ? rows : [] })) })
        .catch(error => { if (isActive()) setState(current => ({ ...current, announcements: [], announcementsError: error.message || 'Could not load announcements.' })) })
      if (!/^\d+$/.test(String(profile.studentId)) || Number(profile.studentId) < 1) {
        setState(current => ({
          ...current, timetableError: 'Your student record is not linked to this account.',
          feeds: { ...Object.fromEntries(dashboardFeeds.map(([key]) => [key, { rows: [] }])), attendance: { rows: [] }, fee: { failed: true } },
        }))
        return
      }
      const setFeed = (key, value) => {
        if (isActive()) setState(current => ({ ...current, feeds: { ...current.feeds, [key]: value } }))
      }
      for (const [key, getRows] of dashboardFeeds) {
        Promise.resolve().then(getRows).then(rows => {
          if (!Array.isArray(rows)) throw new Error('Invalid dashboard feed.')
          setFeed(key, { rows })
        }).catch(error => {
          const sectionPending = key === 'subjects' ? sectionAssignmentNotice(error) : null
          setFeed(key, sectionPending ? { sectionPending } : { failed: true })
        })
      }
      loadStudentAttendanceTerm(true)
        .then(data => setFeed('attendance', data))
        .catch(() => setFeed('attendance', { failed: true }))
      studentFeePortalApi.getMyFees()
        .then(data => setFeed('fee', { data }))
        .catch(() => setFeed('fee', { failed: true }))
      try {
        const rows = await timetableManagementApi.get('/views/me', { date: localDate(new Date()) })
        if (!Array.isArray(rows)) throw new Error('The timetable response was incomplete.')
        if (isActive()) setState(current => ({ ...current, timetable: rows }))
      } catch (error) {
        if (isActive()) {
          const sectionPending = isTimetableSectionPending(error)
          setState(current => ({ ...current, timetableSectionPending: sectionPending, timetableError: sectionPending ? '' : 'load-failed' }))
        }
      }
    } catch (error) {
      if (isActive()) setState(current => ({ ...current, loading: false, error: error.message || 'Could not load your profile.' }))
    }
  }, [])
  useEffect(() => { let active = true; load(() => active); return () => { active = false } }, [load, retry])
  if (state.loading) return <main className="portal-page"><p role="status">Loading your dashboard...</p></main>
  if (state.error) return <main className="portal-page"><div className="student-inline-error" role="alert"><span>{state.error}</span><button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div></main>
  const profile = state.profile
  const { subjects, assignments, exams, materials, attendance, fee } = state.feeds
  const attendanceRows = attendance?.rows || []
  const attended = attendanceRows.filter(isAttended).length
  const assignmentRows = assignments?.rows || []
  const submitted = assignmentRows.filter(isSubmitted).length
  const today = localDate(new Date())
  const upcomingTasks = assignmentRows.filter(row => !isSubmitted(row) && calendarDate(row.dueDate) >= today)
    .sort((a, b) => calendarDate(a.dueDate).localeCompare(calendarDate(b.dueDate)))
  const upcomingExams = (exams?.rows || []).filter(row => calendarDate(row.examDate) >= today &&
    !['cancelled', 'canceled', 'completed', 'postponed'].includes(String(row.status || '').toLowerCase()))
    .sort((a, b) => calendarDate(a.examDate).localeCompare(calendarDate(b.examDate)) ||
      String(a.startTime || '').localeCompare(String(b.startTime || '')))
  const timetable = state.timetable?.slice().sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')))
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const academicContext = [profile.branchName || profile.branch, profile.semesterName || profile.semester,
    profile.sectionName || profile.section].filter(Boolean).join(' · ')
  const pendingCount = assignmentRows.length - submitted
  const todayLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full' }).format(new Date())

  return <main className="portal-page student-overview">
    <header className="so-heading">
      <h1>Student Dashboard</h1>
      <time dateTime={today}><FiCalendar aria-hidden="true" />{todayLabel}</time>
    </header>

    <section className="so-welcome">
      <div>
        <p>{greeting}</p>
        <h2>{display(profile.fullName)}</h2>
        {academicContext && <p className="so-context">{academicContext}</p>}
        <div className="so-actions">
          <Link className="so-primary" to="/student-portal/subjects">My academics <FiArrowRight aria-hidden="true" /></Link>
          <Link className="so-secondary" to="/student-portal/results">Grades &amp; reports</Link>
        </div>
      </div>
      <img src={studentIllustration} alt="" />
    </section>

    {subjects?.sectionPending && <section className="so-panel" role="status">
        <strong>{subjects.sectionPending.title}</strong><p className="so-message">{subjects.sectionPending.detail}</p>
    </section>}

    <section className="so-summary" aria-label="Academic summary">
      <Summary icon={FiCalendar} title="Today’s classes" tone="blue" value={timetable?.length ?? '—'}
        description={state.timetableSectionPending ? 'Awaiting section assignment' : state.timetableError
          ? 'Unable to load timetable' : !timetable ? 'Loading timetable…' : 'Classes scheduled today'}
        to="/student-portal/timetable" />
      <Summary icon={FiCheckCircle} title="Attendance" tone="green"
        value={attendanceRows.length ? percentage(attended, attendanceRows.length) : '—'}
        description={attendanceRows.length ? `${attended} of ${attendanceRows.length} attended`
            : attendance?.failed ? 'Could not load attendance' : attendance?.sectionPending ? 'Awaiting section assignment'
              : attendance ? 'No attendance recorded this semester' : 'Loading attendance…'}
        to="/student-portal/attendance" />
      <Summary icon={FiClipboard} title="Assignments" tone="amber"
        value={assignments?.rows ? `${pendingCount} pending` : '—'}
        description={assignments?.rows ? `${submitted} submitted` : assignments?.failed ? 'Could not load assignments' : 'Loading assignments…'}
        to="/student-portal/assignments" />
      <Summary icon={FiBookOpen} title="Subjects" tone="purple" value={subjects?.rows?.length ?? '—'}
        description={subjects?.rows ? 'Assigned subjects' : subjects?.sectionPending ? 'Awaiting section assignment' : subjects?.failed ? 'Could not load subjects' : 'Loading subjects…'}
        to="/student-portal/subjects" />
      <Summary icon={FiCoffee} title="Campus Canteen" tone="green" value="Order food"
        description="Browse the menu and track your orders" to="/student-portal/canteen" />
    </section>

    <div className="so-columns">
      <div className="so-stack">
        <section className="so-panel">
          <PanelHeading title="Today’s timetable" to="/student-portal/timetable" label="Full timetable" />
          {state.timetableSectionPending ? <StudentTimetableStatus pending onRetry={() => setRetry(value => value + 1)} />
            : state.timetableError === 'load-failed' ? <StudentTimetableStatus onRetry={() => setRetry(value => value + 1)} />
            : state.timetableError ? <p className="so-message" role="alert">{state.timetableError}</p>
            : !timetable ? <p className="so-message" role="status">Loading timetable…</p>
            : !timetable.length ? <p className="so-message">No classes scheduled for today.</p>
            : <ol className="so-list so-schedule">{timetable.map((row, index) => (
              <li key={row.timetableEntryId ?? index}>
                <span className="so-time"><strong>{row.startTime?.slice(0, 5) || '—'}</strong>
                  {row.endTime && <small>{row.endTime.slice(0, 5)}</small>}
                </span>
                <div><strong>{display(row.subjectName)}</strong>
                  <small>{[row.facultyName, row.classroomName || row.classroomCode].filter(Boolean).join(' · ')}</small>
                </div>
              </li>
            ))}</ol>}
        </section>

        <div className="so-pair">
          <DashboardCard title="Subjects" to="/student-portal/subjects" feed={subjects} empty="No assigned subjects yet." onRetry={() => setRetry(value => value + 1)}>
            {!!subjects?.rows?.length && <DashboardList limit={subjects.rows.length} entries={subjects.rows.map(row => ({
              id: row.subjectId ?? row.subjectCode, title: row.subjectName || row.subjectCode, detail: row.subjectCode,
            }))} />}
          </DashboardCard>
          <DashboardCard title="Study materials" to="/student-portal/materials" feed={materials} empty="No materials shared yet.">
            {!!materials?.rows?.length && <DashboardList entries={materials.rows.map(row => ({
              id: row.materialId, title: row.title, detail: row.subjectName,
            }))} />}
          </DashboardCard>
        </div>

        <ProgressOverview attendance={attendance} />
      </div>

      <div className="so-stack">
        <DashboardCard title="Upcoming tasks" to="/student-portal/assignments" feed={assignments} empty="No upcoming assignment deadlines.">
          {!!upcomingTasks.length && <DashboardList entries={upcomingTasks.map(row => ({
            id: row.id ?? row.assignmentId, title: row.title, detail: `Due ${deadlineLabel(row.dueDate)}`,
          }))} />}
        </DashboardCard>
        <DashboardCard title="Exam schedule" to="/student-portal/exams" feed={exams} empty="No upcoming exams scheduled.">
          {!!upcomingExams.length && <DashboardList entries={upcomingExams.map(row => ({
            id: row.examScheduleId, title: row.subjectName || row.examName,
            detail: [deadlineLabel(row.examDate), row.startTime?.slice(0, 5)].filter(Boolean).join(' · '),
          }))} />}
        </DashboardCard>
        <FeeReminder fee={fee} today={today} />
        <AnnouncementsSummaryCard items={state.announcements} error={state.announcementsError} />
      </div>
    </div>
  </main>
}

export function LiveStudentModule({ screen, title }) {
  if (screen === 'timetable') return <StudentTimetable />
  if (screen === 'assignments') return <StudentAssignments />
  if (screen === 'exams') return <StudentExaminations />
  if (screen === 'materials') return <StudentStudyMaterials />
  if (screen === 'attendance') return <StudentAttendance />
  if (screen === 'results') return <StudentGradesReports />
  if (screen === 'placements') return <StudentPlacements />
  if (screen === 'placement-training-resources') return <StudentPlacementTraining />
  if (screen === 'transport') return <StudentTransport />
  if (screen === 'notifications') return <StudentAnnouncements />
  if (screen === 'fees') return <StudentFeeManagement />
  if (screen === 'library') return <StudentLibrary />
  if (screen === 'messages') return <StudentMessages />
  if (screen === 'profile') return <StudentProfile />
  return <OtherStudentModule screen={screen} title={title} />
}

function OtherStudentModule({ screen, title }) {
  const [state, setState] = useState({ loading: true, profile: null, timetable: null, error: '' })
  const [dayFilter, setDayFilter] = useState('all')
  useEffect(() => {
    let active = true
    setState({ loading: true, profile: null, timetable: null, error: '' })
    profileApi.getProfile().then(async profile => {
      if (!active) return
      if (screen !== 'timetable') { setState({ loading: false, profile, timetable: null, error: '' }); return }
      if (!/^\d+$/.test(String(profile.studentId)) || Number(profile.studentId) < 1) throw new Error('Your student record is not linked to this account.')
      const timetable = await timetableManagementApi.get('/views/me')
      if (!Array.isArray(timetable)) throw new Error('The timetable response was incomplete.')
      if (active) setState({ loading: false, profile, timetable, error: '' })
    }).catch(error => { if (active) setState({ loading: false, profile: null, timetable: null, error: error.message || 'Unable to load this page.' }) })
    return () => { active = false }
  }, [screen])
  const timetable = state.timetable?.filter(row => dayFilter === 'all' || String(row.dayOfWeek).toLowerCase() === dayFilter)
  return <main className="portal-page student-dashboard"><section className="student-dashboard-card"><header className="student-section-heading"><h1>{title}</h1></header>{state.loading ? <p role="status">Loading...</p> : state.error ? <p role="alert">{state.error}</p> : ['profile', 'subjects'].includes(screen) ? <><dl className="live-student-details">{[['Name', state.profile.fullName], ['Registration number', state.profile.registrationNumber || state.profile.identifier], ['Roll number', state.profile.rollNumber], ['Course', state.profile.course], ['Department', state.profile.department], ['Branch', state.profile.branch], ['Academic year', state.profile.academicYear], ['Semester', state.profile.semester], ['Section', state.profile.section], ['Status', state.profile.status]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{display(value)}</dd></div>)}</dl>{screen === 'profile' ? <Link to="/my-profile">Manage profile</Link> : <><h2>Subjects</h2><p className="student-empty">Your assigned subject list is not available yet.</p></>}</> : screen === 'timetable' ? <><label className="live-timetable-filter">Day <select value={dayFilter} onChange={event => setDayFilter(event.target.value)}><option value="all">All days</option>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => <option key={day} value={day.toLowerCase()}>{day}</option>)}</select></label>{timetable.length ? <div className="live-timetable-list">{timetable.map((row, index) => <article className="live-timetable-row" key={row.timetableEntryId ?? index}><strong>{display(row.dayOfWeek)}</strong><span>{display(row.startTime)} - {display(row.endTime)}</span><span>{display(row.subjectName)}{row.subjectCode ? ` (${row.subjectCode})` : ''}</span><span>{row.facultyName || 'Faculty not listed'}</span><span>{row.classroomName || row.classroomCode || 'Room not listed'}</span></article>)}</div> : <p className="student-empty">No published timetable entries are available for this selection.</p>}</> : <p className="student-empty">{title} information is not available yet.</p>}</section></main>
}
