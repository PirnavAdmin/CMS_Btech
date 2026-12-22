import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiAlertTriangle, FiArrowRight, FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiClock, FiLayers, FiUsers } from 'react-icons/fi'
import FacultyPortalLayout from '../../components/FacultyPortalLayout.jsx'
import { getAuthStorage } from '../../../../auth/auth.js'
import { announcementsApi } from '../../../../api/apiEndpoints.js'
import { teachingService } from '../../../../services/portals/teachingService.js'
import campusHero from '../../../../assets/college-campus-hero.png'
import FacultyCardSkeleton from '../../components/FacultyCardSkeleton.jsx'
import FacultyEmptyState from '../../components/FacultyEmptyState.jsx'
import { useLiveFacultyService } from '../../services/liveFacultyService.js'
import useFacultyDashboard from '../hooks/useFacultyDashboard.js'
import '../../dashboard.css'

const metrics = [
  { key: 'myStudents', label: 'My Students', description: 'Across assigned sections', path: 'students', Icon: FiUsers },
  { key: 'mySubjects', label: 'My Subjects', description: 'Active teaching subjects', path: 'subjects', Icon: FiBookOpen },
  { key: 'assignedSections', label: 'Assigned Sections', description: 'Classroom responsibilities', path: 'subjects', Icon: FiLayers },
  { key: 'todaysClasses', label: "Today's Classes", description: 'On your teaching schedule', path: 'timetable', Icon: FiCalendar },
]

function RecentAnnouncementsPanel() {
  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    announcementsApi.list({ page: 1, pageSize: 200 })
      .then(rows => {
        if (!active) return
        const recent = (Array.isArray(rows) ? rows : []).sort((left, right) => {
          const date = row => new Date(row.publishedOn || row.publishedAt || row.createdAt || row.holidayDate || 0).getTime() || 0
          return date(right) - date(left)
        })
        setAnnouncements(recent.slice(0, 5))
      })
      .catch(reason => { if (active) setError(reason?.message || 'Unable to load recent announcements.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const publishedDate = row => {
    const value = row.publishedOn || row.publishedAt || row.createdAt || row.holidayDate
    if (!value) return 'Date unavailable'
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) : String(value)
  }

  return <section className="faculty-dashboard-panel">
    <header><div><p className="faculty-dashboard-eyebrow">CAMPUS UPDATES</p><h2>Recent announcements</h2></div><Link to="/faculty-portal/announcements">All announcements <FiArrowRight aria-hidden="true" /></Link></header>
    {loading ? <p role="status">Loading announcements…</p> : error ? <p role="alert">{error}</p> : announcements.length ? <ul>
      {announcements.map((row, index) => <li key={row.announcementId ?? row.id ?? `${row.title}-${index}`}>
        <span className="faculty-dashboard-alert-icon"><FiBell aria-hidden="true" /></span>
        <span><strong>{row.title || row.announcementTitle || 'Untitled announcement'}</strong><small>{[row.categoryName || row.category, publishedDate(row)].filter(Boolean).join(' · ')}</small></span>
        {!row.isRead && <b>New</b>}
      </li>)}
    </ul> : <FacultyEmptyState title="No announcements available" description="Published announcements for teaching faculty will appear here." />}
  </section>
}

function LeaveSummaryPanel() {
  const [data, setData] = useState({ balances: [], requests: [] })
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    teachingService.getLeaveData()
      .then(result => { if (active) setData({ balances: result.balances || [], requests: result.requests || [] }) })
      .catch(reason => { if (active) setError(reason.message || 'Leave details could not be loaded.') })
    return () => { active = false }
  }, [])
  const pending = data.requests.filter(row => String(row.status || '').toLowerCase() === 'pending').length
  const approved = data.requests.filter(row => String(row.status || '').toLowerCase() === 'approved').length
  const available = data.balances.reduce((total, row) => total + Math.max(0, Number(row.entitlement || 0) - Number(row.used || 0) - Number(row.pending || 0)), 0)
  const recent = [...data.requests].sort((a, b) => String(b.applied ?? b.appliedOn ?? '').localeCompare(String(a.applied ?? a.appliedOn ?? ''))).slice(0, 3)
  return <section className="faculty-dashboard-panel faculty-dashboard-leave">
    <header><div><p className="faculty-dashboard-eyebrow">LEAVE</p><h2>Leave summary</h2></div><Link to="/faculty-portal/leave">View leave details <FiArrowRight aria-hidden="true" /></Link></header>
    <div className="faculty-dashboard-leave-summary" aria-label="Leave summary">
      <article><span>Applied</span><strong>{data.requests.length}</strong></article>
      <article><span>Pending</span><strong>{pending}</strong></article>
      <article><span>Approved</span><strong>{approved}</strong></article>
      <article><span>Days available</span><strong>{available}</strong></article>
    </div>
    <div className="faculty-dashboard-leave-recent">
      <h3>Recent requests</h3>
      {recent.length ? <ul>{recent.map((row, index) => {
        const status = String(row.status || 'Unknown')
        return <li key={row.id ?? row.leaveRequestId ?? row.requestId ?? index}>
          <span><strong>{row.leaveTypeName ?? row.typeName ?? 'Leave'}</strong><small>{String(row.from ?? row.fromDate ?? '').slice(0, 10)} – {String(row.to ?? row.toDate ?? '').slice(0, 10)}</small></span>
          <b className={`is-${status.toLowerCase()}`}>{status}</b>
        </li>
      })}</ul> : <p>No leave requests submitted yet.</p>}
    </div>
    {error && <p className="faculty-dashboard-leave-error" role="alert">{error}</p>}
  </section>
}

function DashboardContent({ snapshot, facultyName }) {
  const kpis = snapshot.kpis
  const hasRecords = Object.values(kpis).some(count => count > 0)
  const displayName = facultyName || snapshot.faculty.fullName || 'Faculty'
  return <div className="faculty-dashboard">
    <section className="faculty-dashboard-welcome">
      <div className="faculty-dashboard-welcome-copy">
        <p className="faculty-dashboard-eyebrow">YOUR ACADEMIC WORKSPACE</p>
        <div className="faculty-dashboard-greeting">
          <h1>Welcome back, {displayName}</h1>
          <span className="faculty-dashboard-role">{snapshot.faculty.designation || 'Teaching Faculty'}</span>
        </div>
        <p>Keep track of your classes, students and daily academic work.</p>
        <div className="faculty-dashboard-tags">
          <span>{snapshot.faculty.department}</span>
          {snapshot.academicYear && <span>Academic year {snapshot.academicYear}</span>}
        </div>
        <nav className="faculty-dashboard-quick-actions" aria-label="Faculty quick actions">
          <Link to="/faculty-portal/attendance" className="faculty-dashboard-primary">
            <FiCheckCircle aria-hidden="true" /> Mark attendance
          </Link>
          <Link to="/faculty-portal/leave" className="faculty-dashboard-secondary">
            <FiCalendar aria-hidden="true" /> Apply leave
          </Link>
          <Link to="/faculty-portal/timetable" className="faculty-dashboard-text-link">
            View my timetable <FiArrowRight aria-hidden="true" />
          </Link>
        </nav>
      </div>
      <div className="faculty-dashboard-welcome-art" aria-hidden="true">
        <img className="faculty-dashboard-welcome-photo" src={campusHero} alt="" />
      </div>
    </section>

    {!hasRecords && <section className="faculty-dashboard-empty-card">
      <FacultyEmptyState
        icon={FiBookOpen}
        title="No teaching assignments yet"
        description="Your dashboard totals will appear after your teaching sections and subjects are added."
      />
    </section>}

    <section className="faculty-dashboard-schedule">
      <header>
        <div>
          <p className="faculty-dashboard-eyebrow">TODAY</p>
          <h2>Class schedule</h2>
        </div>
        <Link to="/faculty-portal/timetable">Full timetable <FiArrowRight aria-hidden="true" /></Link>
      </header>
      {snapshot.todayClasses.length ? <ol>
        {snapshot.todayClasses.map(row => <li key={row.id}>
          <span className="faculty-dashboard-time"><FiClock aria-hidden="true" />{row.slotTime}</span>
          <span className="faculty-dashboard-class">
            <strong>{row.subjectName}</strong>
            <small>{row.sectionName} · {row.room}</small>
          </span>
          {row.attendanceMarked
            ? <span className="faculty-dashboard-status is-complete">Attendance marked</span>
            : <Link className="faculty-dashboard-action" to="/faculty-portal/attendance">Take attendance</Link>}
        </li>)}
      </ol> : <FacultyEmptyState title="No classes scheduled today" description="Your next scheduled class will appear here." />}
    </section>

    <div className="faculty-dashboard-lower">
      <section className="faculty-dashboard-panel"><header><div><p className="faculty-dashboard-eyebrow">UP NEXT</p><h2>Upcoming exams</h2></div><Link to="/faculty-portal/exams">All exams <FiArrowRight aria-hidden="true" /></Link></header>
        {snapshot.upcomingExams.length ? <ul>{snapshot.upcomingExams.map(row => <li key={row.id}><span className="faculty-dashboard-alert-icon"><FiCalendar aria-hidden="true" /></span><span><strong>{row.subjectName}</strong><small>{row.date} · {row.time} · {row.room}</small></span></li>)}</ul> : <FacultyEmptyState title="No upcoming exams" description="Published exam schedules will appear here." />}
      </section>
      <section className="faculty-dashboard-panel"><header><div><p className="faculty-dashboard-eyebrow">CAMPUS CALENDAR</p><h2>Upcoming meetings</h2></div><Link to="/faculty-portal/meetings">View calendar <FiArrowRight aria-hidden="true" /></Link></header>
        {snapshot.upcomingMeetings.length ? <ul>{snapshot.upcomingMeetings.map(row => <li key={row.id}><span className="faculty-dashboard-alert-icon"><FiClock aria-hidden="true" /></span><span><strong>{row.title}</strong><small>{[row.date, row.time, row.venue].filter(Boolean).join(' · ')}</small></span></li>)}</ul> : <FacultyEmptyState title="No upcoming meetings" description="Scheduled college and faculty meetings will appear here." />}
      </section>
    </div>

    <div className="faculty-dashboard-lower">
      <LeaveSummaryPanel />
      <RecentAnnouncementsPanel />
    </div>
  </div>
}

function DashboardMetrics({ snapshot }) {
  const kpis = snapshot.kpis
  const hasRecords = Object.values(kpis).some(count => count > 0)
  if (!hasRecords) return null

  return <section className="faculty-dashboard-metrics faculty-dashboard-metrics-top" aria-label="Teaching summary">
    {metrics.map(({ key, label, description, path, Icon }) => {
      const value = kpis[key]
      return <Link className="faculty-dashboard-metric" to={`/faculty-portal/${path}`} key={key}>
        <span className="faculty-dashboard-metric-icon"><Icon aria-hidden="true" /></span>
        <span className="faculty-dashboard-metric-copy">
          <span className="faculty-dashboard-metric-label">{label}</span>
          <strong>{value > 0 ? value : '—'}</strong>
          <small>{value > 0 ? description : `No ${label.toLowerCase()} data available`}</small>
        </span>
        <FiArrowRight className="faculty-dashboard-metric-arrow" aria-hidden="true" />
      </Link>
    })}
  </section>
}

function LoadingDashboard() {
  return <div className="faculty-dashboard" aria-label="Loading faculty dashboard" aria-busy="true">
    <div className="faculty-dashboard-welcome-skeleton"><span /><span /><span /></div>
    <FacultyCardSkeleton count={4} height="132px" className="faculty-dashboard-skeleton-grid" />
    <div className="faculty-dashboard-content-skeleton"><span /><span /><span /></div>
  </div>
}

function DashboardError({ message, retry, loading }) {
  return <section className="faculty-dashboard-error" role="alert">
    <span className="faculty-dashboard-error-icon"><FiAlertTriangle aria-hidden="true" /></span>
    <div><p className="faculty-dashboard-eyebrow">DASHBOARD UNAVAILABLE</p><h2>We couldn’t load your teaching summary</h2><p>{message}</p>
      <button type="button" onClick={retry} disabled={loading}>{loading ? 'Retrying…' : 'Try again'}</button>
    </div>
  </section>
}

export default function FacultyDashboardPage() {
  const service = useLiveFacultyService()
  const { snapshot, loading, error, retry } = useFacultyDashboard(service)
  const [facultyName, setFacultyName] = useState(() => getAuthStorage()?.getItem('btech-user-name')?.trim() || '')
  useEffect(() => {
    const syncFacultyName = event => {
      setFacultyName(event.detail?.fullName?.trim() || getAuthStorage()?.getItem('btech-user-name')?.trim() || '')
    }
    window.addEventListener('btech-profile-updated', syncFacultyName)
    window.addEventListener('storage', syncFacultyName)
    return () => {
      window.removeEventListener('btech-profile-updated', syncFacultyName)
      window.removeEventListener('storage', syncFacultyName)
    }
  }, [])
  return <FacultyPortalLayout title="Dashboard">
    <main className="portal-page faculty-dashboard-page">
      <header className="faculty-dashboard-heading">
        <div><h1>Dashboard</h1><p>Welcome back, {facultyName || snapshot?.faculty?.fullName || 'Faculty'}. Review your classes, pending actions and academic schedule.</p></div>
        <div className="faculty-dashboard-heading-aside">
          {snapshot && <DashboardMetrics snapshot={snapshot} />}
        </div>
      </header>
      {loading && !snapshot ? <LoadingDashboard /> : error && !snapshot ? <DashboardError message={error} retry={retry} loading={loading} /> : snapshot ? <>{error && <DashboardError message={error} retry={retry} loading={loading} />}<DashboardContent snapshot={snapshot} facultyName={facultyName} /></> : null}
    </main>
  </FacultyPortalLayout>
}
