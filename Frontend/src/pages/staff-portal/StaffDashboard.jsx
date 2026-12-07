import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiBell, FiCalendar, FiCheckCircle, FiClock, FiUser } from 'react-icons/fi'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { getAccessToken } from '../../auth/auth.js'
import './staff-portal.css'
import { getStaffEmployeeIdentity } from './staffPortalConfig.js'
import StaffDashboardData from './StaffDashboardData.jsx'

const actions = [
  { title: 'My attendance', text: 'View attendance records and available summaries.', to: '/staff-portal/my-attendance', icon: FiCheckCircle },
  { title: 'Leave management', text: 'Review leave balances and manage requests.', to: '/staff-portal/leave', icon: FiCalendar },
  { title: 'Duty roster', text: 'Open assigned shifts and responsibilities.', to: '/staff-portal/duty-roster', icon: FiClock },
  { title: 'Announcements', text: 'View current college notices and circulars.', to: '/staff-portal/notices', icon: FiBell },
]

export default function StaffDashboard() {
  const identity = getStaffEmployeeIdentity()
  const userName = identity.name || 'Staff member'
  const [announcements, setAnnouncements] = useState({ status: getAccessToken() ? 'loading' : 'unavailable', rows: [] })
  useEffect(() => {
    if (!getAccessToken()) return undefined
    let active = true
    announcementsApi.list({ page: 1, pageSize: 5 })
      .then(rows => { if (active) setAnnouncements({ status: 'success', rows: Array.isArray(rows) ? rows : [] }) })
      .catch(() => { if (active) setAnnouncements({ status: 'error', rows: [] }) })
    return () => { active = false }
  }, [])
  return <div className="sp-page sp-dashboard-page sp-dashboard-refresh">
    <header className="sp-heading"><div><p className="sp-eyebrow">DIGITAL CAMPUS / {identity.department || 'STAFF WORKSPACE'}</p><h1>Dashboard</h1><p>Your staff workspace and live operational overview.</p></div></header>
    <StaffDashboardData />
    <section className="sp-welcome-card">
      <div className="sp-welcome-content"><div className="sp-welcome-greeting"><h2>Welcome back, {userName}</h2><span className="sp-chip-role">{identity.designation || 'Staff'}</span></div>
        <div className="sp-welcome-line"><FiUser aria-hidden="true" /><span>{identity.department || 'Department not assigned'}{identity.employeeId ? ` · ${identity.employeeId}` : ''}</span></div>
        <div className="sp-welcome-actions"><Link className="sp-btn-primary" to="/staff-portal/my-profile">View profile</Link><Link className="sp-btn-secondary" to="/staff-portal/my-attendance">View attendance</Link><Link className="sp-link-action" to="/staff-portal/leave">Apply for leave <FiArrowRight aria-hidden="true" /></Link></div>
      </div>
      <img src="/university-campus.svg" alt="" aria-hidden="true" className="sp-welcome-art" />
    </section>
    <section className="sp-dashboard-actions" aria-labelledby="sp-dashboard-actions-title"><header><div><p className="sp-eyebrow">WORKSPACE</p><h2 id="sp-dashboard-actions-title">Quick access</h2><p>Open a staff module to view current records.</p></div></header><div className="sp-dashboard-action-grid">
      {actions.map(({ title, text, to, icon: Icon }) => <Link className="sp-dashboard-action" to={to} key={to}><span><Icon aria-hidden="true" /></span><div><strong>{title}</strong><small>{text}</small></div><FiArrowRight className="sp-dashboard-action__arrow" aria-hidden="true" /></Link>)}
    </div></section>
    <section className="sp-dashboard-actions" aria-labelledby="sp-dashboard-announcements-title"><header><div><p className="sp-eyebrow">LATEST UPDATES</p><h2 id="sp-dashboard-announcements-title">Recent announcements</h2></div><Link className="sp-link-action" to="/staff-portal/notices">All announcements <FiArrowRight aria-hidden="true" /></Link></header>
      {announcements.status === 'loading' && <p className="sp-dashboard-feed-state" role="status">Loading announcements…</p>}
      {announcements.status === 'unavailable' && <p className="sp-dashboard-feed-state" role="status">Sign in to load announcements.</p>}
      {announcements.status === 'error' && <p className="sp-dashboard-feed-state" role="status">Announcements could not be loaded. Open Announcements to retry.</p>}
      {announcements.status === 'success' && announcements.rows.length === 0 && <p className="sp-dashboard-feed-state" role="status">No recent announcements are available.</p>}
      {announcements.status === 'success' && announcements.rows.length > 0 && <ul className="sp-dashboard-feed">{announcements.rows.map((row, index) => <li key={row.announcementId ?? row.id ?? index}><Link to="/staff-portal/notices"><strong>{row.title || row.name || 'Announcement'}</strong><span>{row.categoryName || row.priorityName || 'College update'}{row.publishedOn ? ` · ${new Date(row.publishedOn).toLocaleDateString()}` : ''}</span></Link></li>)}</ul>}
    </section>
    <p className="sp-dashboard-data-note" role="note">Dashboard statistics, attendance charts, recent activities, duties, and meetings are shown only when returned by connected services. No sample statistics are presented as live staff data.</p>
  </div>
}
