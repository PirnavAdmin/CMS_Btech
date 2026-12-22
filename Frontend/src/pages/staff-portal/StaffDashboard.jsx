import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiBell, FiCalendar, FiCheckCircle, FiClock, FiFileText, FiMapPin, FiUser, FiUserCheck, FiUsers, FiX } from 'react-icons/fi'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { getAccessToken, getAuthStorage } from '../../auth/auth.js'
import {
  getDashboardMetrics,
  RECENT_NOTICES,
  STAFF_USER,
  TODAY_DUTIES,
  UPCOMING_MEETINGS,
} from './staffSampleData.js'
import './staff-portal.css'
import { getStaffEmployeeIdentity, isExaminationHead } from './staffPortalConfig.js'
import { formatEmployeeShift } from './staffLocalAttendanceService.js'
import StaffDashboardData from './StaffDashboardData.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { isPortalPreview } from '../../auth/portalPreview.js'

export default function StaffDashboard() {
  const identity = getStaffEmployeeIdentity()
  const { canView } = useScreenAccess()
  const userName = identity.name || getAuthStorage()?.getItem('btech-user-name')?.trim() || STAFF_USER.name

  // Interactive local states
  const [selectedNotice, setSelectedNotice] = useState(null)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [liveNotices, setLiveNotices] = useState(null)

  useEffect(() => {
    if (!getAccessToken()) return
    let active = true
    announcementsApi.list({ page: 1, pageSize: 5 })
      .then(rows => {
        if (!active || !Array.isArray(rows)) return
        setLiveNotices(rows.map(r => ({
          id: r.announcementId ?? r.id,
          title: r.title,
          preview: r.description,
          date: r.holidayDate ? `Holiday: ${new Date(r.holidayDate).toLocaleDateString([], { dateStyle: 'medium' })}` : new Date(r.publishedOn).toLocaleDateString([], { dateStyle: 'medium' }),
          department: r.categoryName || 'Circular',
          priority: r.priorityName || 'Medium',
          publishedBy: r.publishedByName || 'Administration',
        })))
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const dashboardNotices = liveNotices ?? RECENT_NOTICES
  const isExamHead = isPortalPreview() || isExaminationHead(identity) || canView('/staff-portal/exam-management')

  if (isExamHead) {
    return (
      <div className="sp-page sp-dashboard-page">
        <header className="sp-heading">
          <div>
            <p className="sp-eyebrow">DIGITAL CAMPUS / {identity.department || 'EXAMINATION OFFICE'}</p>
            <h1>Examination Dashboard</h1>
            <p>Welcome back, {userName}. Review examination operations and open your assigned workspace.</p>
          </div>
        </header>

        <div className="sp-dashboard">
          <section className="sp-welcome-card sp-exam-welcome">
            <div className="sp-welcome-content">
              <div className="sp-welcome-greeting">
                <h2>Welcome back, {userName}</h2>
                <span className="sp-chip-role">{identity.designation || 'Examination Head'}</span>
              </div>
              <div className="sp-welcome-line">
                <FiClock aria-hidden="true" />
                <span>{identity.department || 'Examination Office'} · Examination operations</span>
              </div>
              <div className="sp-welcome-actions">
                <Link className="sp-btn-primary" to="/staff-portal/exam-management">
                  <FiFileText /> Open examination workspace
                </Link>
                <Link className="sp-btn-secondary" to="/staff-portal/my-attendance">
                  <FiCheckCircle /> View attendance
                </Link>
                <Link className="sp-btn-secondary" to="/staff-portal/leave">
                  <FiCalendar /> Apply leave
                </Link>
              </div>
            </div>
            <img src="/university-campus.svg" alt="" aria-hidden="true" className="sp-welcome-art" />
          </section>

          <div className="sp-tiles sp-exam-tiles">
            <Link to="/staff-portal/exam-management" className="sp-tile sp-tone-blue">
              <div className="sp-tile-icon"><FiFileText aria-hidden="true" /></div>
              <div className="sp-tile-body"><span className="sp-tile-title">Examination operations</span><div className="sp-tile-value"><strong>Open</strong></div><span className="sp-tile-subtext">Examinations and schedules</span></div>
              <FiArrowRight className="sp-tile-arrow" aria-hidden="true" />
            </Link>
            <Link to="/staff-portal/duty-roster" className="sp-tile sp-tone-orange">
              <div className="sp-tile-icon"><FiClock aria-hidden="true" /></div>
              <div className="sp-tile-body"><span className="sp-tile-title">Duty roster</span><div className="sp-tile-value"><strong>View</strong></div><span className="sp-tile-subtext">Current staff duties</span></div>
              <FiArrowRight className="sp-tile-arrow" aria-hidden="true" />
            </Link>
            <Link to="/staff-portal/notices" className="sp-tile sp-tone-gold">
              <div className="sp-tile-icon"><FiBell aria-hidden="true" /></div>
              <div className="sp-tile-body"><span className="sp-tile-title">Notices</span><div className="sp-tile-value"><strong>View</strong></div><span className="sp-tile-subtext">College circulars</span></div>
              <FiArrowRight className="sp-tile-arrow" aria-hidden="true" />
            </Link>
            <Link to="/staff-portal/meetings-events" className="sp-tile sp-tone-teal">
              <div className="sp-tile-icon"><FiUsers aria-hidden="true" /></div>
              <div className="sp-tile-body"><span className="sp-tile-title">Meetings</span><div className="sp-tile-value"><strong>View</strong></div><span className="sp-tile-subtext">Examination meetings</span></div>
              <FiArrowRight className="sp-tile-arrow" aria-hidden="true" />
            </Link>
          </div>

          <StaffDashboardData />
        </div>
      </div>
    )
  }

  return (
    <div className="sp-page sp-dashboard-page">
      {/* Page Header */}
      <header className="sp-heading">
        <div>
          <p className="sp-eyebrow">DIGITAL CAMPUS / {identity.department || 'NON-TEACHING STAFF'}</p>
          <h1>Dashboard</h1>
          <p>
            Welcome back, {userName}. Review your shifts, pending lab
            operations, circulars and campus meetings.
          </p>
        </div>
      </header>

      <StaffDashboardData />

      <div className="sp-dashboard">
          {/* Welcome Card */}
          <section className="sp-welcome-card">
            <div className="sp-welcome-content">
              <div className="sp-welcome-greeting">
                <h2>Welcome back, {userName}</h2>
                <span className="sp-chip-role">{identity.designation || STAFF_USER.designation}</span>
              </div>

              <div className="sp-welcome-line">
                <FiClock aria-hidden="true" />
                <span>{identity.department || STAFF_USER.department} · {formatEmployeeShift(identity.shift || STAFF_USER.shift)}</span>
              </div>

              <div className="sp-welcome-actions">
                <Link className="sp-btn-primary" to="/staff-portal/my-attendance">
                  <FiCheckCircle />
                  View attendance
                </Link>

                <Link className="sp-btn-secondary" to="/staff-portal/leave">
                  <FiCalendar />
                  Apply Leave
                </Link>

                <Link className="sp-link-action" to="/staff-portal/duty-roster">
                  View my duty roster <FiArrowRight aria-hidden="true" />
                </Link>
              </div>
            </div>

            <img
              src="/university-campus.svg"
              alt=""
              aria-hidden="true"
              className="sp-welcome-art"
            />
          </section>

          {/* Four Metric Tiles */}
          <div className="sp-tiles">
            {getDashboardMetrics().map(tile => {
              const Icon =
                tile.key === 'duties'
                  ? FiClock
                  : tile.key === 'tasks'
                  ? FiCheckCircle
                  : tile.key === 'leave'
                  ? FiCalendar
                  : FiUserCheck

              return (
                <Link
                  key={tile.key}
                  to={tile.link}
                  className={`sp-tile sp-tone-${tile.tone}`}
                >
                  <div className="sp-tile-icon">
                    <Icon aria-hidden="true" />
                  </div>
                  <div className="sp-tile-body">
                    <span className="sp-tile-title">{tile.title}</span>
                    <div className="sp-tile-value">
                      <strong>{tile.value}</strong>
                      {tile.unit && <span>{tile.unit}</span>}
                    </div>
                    <span className="sp-tile-subtext" title={tile.subtext}>
                      {tile.subtext}
                    </span>
                  </div>
                  <FiArrowRight className="sp-tile-arrow" aria-hidden="true" />
                </Link>
              )
            })}
          </div>

          {/* Three Lists */}
          <div className="sp-lists-grid">
            {/* List 1: Today's Duty Roster */}
            <section className="sp-card">
              <header className="sp-card-header">
                <div>
                  <h3>
                    <FiClock style={{ color: 'var(--brand)' }} /> Today's Duty Roster
                  </h3>
                  <p>Scheduled lab duties, practicals & store checks</p>
                </div>
                <Link to="/staff-portal/duty-roster" className="sp-card-link">
                  Full Roster <FiArrowRight />
                </Link>
              </header>

                <div className="sp-duty-list">
                  {TODAY_DUTIES.map(duty => (
                    <article key={duty.id} className="sp-duty-item">
                      <div className="sp-duty-time">
                        <span>{duty.time.split('–')[0].trim()}</span>
                        <small>to {duty.time.split('–')[1]?.trim()}</small>
                      </div>

                      <div className="sp-duty-info">
                        <h4>{duty.title}</h4>
                        <div className="sp-duty-meta">
                          <span>
                            <FiMapPin /> {duty.room}
                          </span>
                          <span>
                            <FiUser /> In-charge: {duty.inCharge}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`sp-duty-badge is-${duty.status
                          .toLowerCase()
                          .replace(/\s+/g, '-')}`}
                      >
                        {duty.status}
                      </span>
                    </article>
                  ))}
                </div>
            </section>

            {/* List 2: Recent Notices */}
            <section className="sp-card">
              <header className="sp-card-header">
                <div>
                  <h3>
                    <FiBell style={{ color: '#d97706' }} /> Recent Notices
                  </h3>
                  <p>Administrative and safety circulars</p>
                </div>
                <Link to="/staff-portal/notices" className="sp-card-link">
                  View All <FiArrowRight />
                </Link>
              </header>

                <div className="sp-notice-list">
                  {dashboardNotices.map(notice => (
                    <article
                      key={notice.id}
                      className="sp-notice-item"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedNotice(notice)}
                      title="Click to view details"
                    >
                      <div className="sp-notice-top">
                        <h4>{notice.title}</h4>
                        <span className="sp-notice-date">{notice.date}</span>
                      </div>
                      <p className="sp-notice-preview">{notice.preview}</p>
                      <div className="sp-notice-footer">
                        <span className="sp-notice-dept">{notice.department}</span>
                        <span
                          className={`sp-priority-tag is-${notice.priority.toLowerCase()}`}
                        >
                          {notice.priority}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
            </section>

            {/* List 3: Upcoming Meetings and Events */}
            <section className="sp-card sp-full-card">
              <header className="sp-card-header">
                <div>
                  <h3>
                    <FiUsers style={{ color: '#0d9488' }} /> Upcoming Meetings and Events
                  </h3>
                  <p>Staff briefings, workshops, and college committee events</p>
                </div>
                <Link to="/staff-portal/meetings-events" className="sp-card-link">
                  All Events <FiArrowRight />
                </Link>
              </header>

                <div className="sp-event-list">
                  {UPCOMING_MEETINGS.map(evt => (
                    <article
                      key={evt.id}
                      className="sp-event-item"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedEvent(evt)}
                      title="Click to view meeting agenda"
                    >
                      <div className="sp-event-date-box">
                        <strong>{evt.day}</strong>
                        <small>{evt.month}</small>
                      </div>

                      <div className="sp-event-info">
                        <h4>{evt.title}</h4>
                        <div className="sp-event-meta">
                          <span>
                            <FiClock /> {evt.time}
                          </span>
                          <span>
                            <FiMapPin /> {evt.room}
                          </span>
                          <span>
                            <FiUser /> {evt.organizer}
                          </span>
                        </div>
                      </div>

                      <span className="sp-event-type-badge">{evt.type}</span>
                    </article>
                  ))}
                </div>
            </section>
          </div>
      </div>

      {/* Notice Detail Dialog */}
      {selectedNotice && (
        <dialog className="portal-dialog" open style={{ zIndex: 9999 }}>
          <header>
            <h2>{selectedNotice.title}</h2>
            <button
              type="button"
              onClick={() => setSelectedNotice(null)}
              aria-label="Close dialog"
            >
              <FiX />
            </button>
          </header>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px', fontSize: '11px', color: 'var(--text-muted)' }}>
            <span>{selectedNotice.date}</span>
            <span>·</span>
            <span>{selectedNotice.department}</span>
            <span>·</span>
            <span className={`sp-priority-tag is-${selectedNotice.priority.toLowerCase()}`}>
              {selectedNotice.priority}
            </span>
          </div>
          <p style={{ fontSize: '13px', lineHeight: '1.7', color: 'var(--text-primary)' }}>
            {selectedNotice.preview}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '12px' }}>
            All non-teaching technical staff must sign the acknowledgment register at the department office before Friday noon.
          </p>
          <div className="portal-actions">
            <button type="button" className="primary" onClick={() => setSelectedNotice(null)}>
              Understood & Close
            </button>
          </div>
        </dialog>
      )}

      {/* Meeting Detail Dialog */}
      {selectedEvent && (
        <dialog className="portal-dialog" open style={{ zIndex: 9999 }}>
          <header>
            <h2>{selectedEvent.title}</h2>
            <button
              type="button"
              onClick={() => setSelectedEvent(null)}
              aria-label="Close dialog"
            >
              <FiX />
            </button>
          </header>
          <div className="portal-profile" style={{ margin: '14px 0' }}>
            <div>
              <dt>Date & Time</dt>
              <dd>{selectedEvent.day} {selectedEvent.month} · {selectedEvent.time}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{selectedEvent.room}</dd>
            </div>
            <div>
              <dt>Organized By</dt>
              <dd>{selectedEvent.organizer}</dd>
            </div>
            <div>
              <dt>Event Type</dt>
              <dd>{selectedEvent.type}</dd>
            </div>
          </div>
          <div className="portal-actions">
            <button type="button" className="primary" onClick={() => setSelectedEvent(null)}>
              Close
            </button>
          </div>
        </dialog>
      )}

    </div>
  )
}
