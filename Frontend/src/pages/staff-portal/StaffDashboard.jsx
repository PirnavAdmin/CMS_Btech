import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiBell, FiCalendar, FiCheckCircle, FiClock, FiFileText } from 'react-icons/fi'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { getAccessToken, getAuthStorage } from '../../auth/auth.js'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { getStaffEmployeeIdentity, isExaminationHead } from './staffPortalConfig.js'
import collegeCampusHero from '../../assets/college-campus-hero.png'
import StaffDashboardData from './StaffDashboardData.jsx'
import ExaminationDashboard from './ExaminationDashboard.jsx'
import './staff-portal.css'

const STAFF_SHORTCUTS = [
  { path: '/staff-portal/my-attendance', label: 'My Attendance', icon: FiCheckCircle },
  { path: '/staff-portal/leave', label: 'Leave Management', icon: FiCalendar },
  { path: '/staff-portal/tasks', label: 'My Tasks', icon: FiFileText },
  { path: '/staff-portal/meetings-events', label: 'Meetings and Events', icon: FiClock },
  { path: '/staff-portal/duty-roster', label: 'Duty Roster', icon: FiClock },
]

export default function StaffDashboard() {
  const identity = getStaffEmployeeIdentity()
  const { canView } = useScreenAccess()
  const userName = identity.name || getAuthStorage()?.getItem('btech-user-name')?.trim() || 'Staff member'
  const isExamHead = isPortalPreview() || isExaminationHead(identity) || canView('/staff-portal/exam-management')
  const [notices, setNotices] = useState(() => isPortalPreview() ? [
    { id: 'preview-notice-1', title: 'Monthly fee collection review', description: 'Review outstanding fee records and reconcile the latest UPI and bank transfer receipts.', date: new Date().toISOString(), category: 'Finance' },
    { id: 'preview-notice-2', title: 'Laboratory safety register update', description: 'Confirm the latest equipment checks and attach supporting documents to the monthly register.', date: new Date(Date.now() - 86400000).toISOString(), category: 'Operations' },
  ] : null)

  useEffect(() => {
    if (!getAccessToken() || isPortalPreview()) return undefined
    let active = true
    announcementsApi.list({ page: 1, pageSize: 5 })
      .then(rows => {
        if (active && Array.isArray(rows)) setNotices(rows.map(row => ({
          id: row.announcementId ?? row.id,
          title: row.title || 'Notice',
          description: row.description || '',
          date: row.publishedOn || row.holidayDate || '',
          category: row.categoryName || row.priorityName || '',
        })))
      })
      .catch(() => { if (active) setNotices([]) })
    return () => { active = false }
  }, [])

  const shortcuts = STAFF_SHORTCUTS.filter(item => canView(item.path))
  return <div className="sp-page sp-dashboard-page">
    <header className="sp-heading"><div>
      <p className="sp-eyebrow">DIGITAL CAMPUS / {identity.department || (isExamHead ? 'EXAMINATION OFFICE' : 'STAFF WORKSPACE')}</p>
      <h1>Dashboard</h1>
      <p>Welcome back, {userName}. Review the information available for your staff workspace.</p>
    </div></header>

    <div className="sp-dashboard">
      <section className={`sp-welcome-card${isExamHead ? ' sp-exam-welcome' : ''}`}>
        <div className="sp-welcome-content">
          <div className="sp-welcome-greeting"><h2>Welcome back, {userName}</h2><span className="sp-chip-role">{identity.designation || (isExamHead ? 'Examination Head' : 'Staff')}</span></div>
          <div className="sp-welcome-line"><FiClock aria-hidden="true" /><span>{identity.department || 'Staff Workspace'} · {identity.designation || 'Staff responsibilities'}</span></div>
          <div className="sp-welcome-actions">
            {isExamHead && <Link className="sp-btn-primary" to="/staff-portal/exam-examinations"><FiFileText aria-hidden="true" /> Manage examinations</Link>}
            {shortcuts.slice(0, 2).map(({ path, label, icon: Icon }) => <Link className="sp-btn-secondary" key={path} to={path}><Icon aria-hidden="true" /> {label}</Link>)}
          </div>
        </div>
        <img src={collegeCampusHero} alt="Modern engineering college campus with students walking outside the academic building" className="sp-welcome-art" />
      </section>

      {isExamHead && <ExaminationDashboard />}

      {!isExamHead && <section className="sp-card sp-dashboard-shortcuts" aria-labelledby="staff-shortcuts-title">
        <header className="sp-card-header"><div><h2 id="staff-shortcuts-title">Your workspaces</h2><p>Open an area available to your staff role.</p></div></header>
        <nav className="exam-dashboard__actions" aria-label="Staff workspace shortcuts">{shortcuts.map(({ path, label, icon: Icon }) => <Link key={path} to={path}><Icon aria-hidden="true" /><span>{label}</span><FiArrowRight aria-hidden="true" /></Link>)}</nav>
      </section>}

      <StaffDashboardData />

      <section className="sp-card sp-dashboard-notices" aria-labelledby="dashboard-notices-title">
        <header className="sp-card-header"><div><h2 id="dashboard-notices-title"><FiBell aria-hidden="true" /> Notices</h2><p>Announcements returned by the staff notices service.</p></div>{canView('/staff-portal/notices') && <Link className="sp-card-link" to="/staff-portal/notices">Open notices <FiArrowRight aria-hidden="true" /></Link>}</header>
        {notices == null ? <p className="sp-api-empty">Notice information is not available in this session.</p> : !notices.length ? <p className="sp-api-empty">No notices were returned by the announcements service.</p> : <div className="sp-notice-list">{notices.map(notice => <article className="sp-notice-item" key={notice.id}><div className="sp-notice-top"><h3>{notice.title}</h3><span className="sp-notice-date">{notice.date ? new Date(notice.date).toLocaleDateString('en-IN') : 'Date unavailable'}</span></div>{notice.description && <p className="sp-notice-preview">{notice.description}</p>}{notice.category && <span className="sp-notice-dept">{notice.category}</span>}</article>)}</div>}
      </section>
    </div>
  </div>
}
