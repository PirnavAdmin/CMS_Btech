import ThemeColorPicker from '../../components/ThemeColorPicker'
import { getAuthStorage, getUserRoleDisplayName } from '../../auth/auth'
import { getUserCollegeId } from '../../auth/auth.js'
import { profileApi } from '../../api/apiEndpoints.js'
import { fetchCollegeLogo, getCollegeLogoUrl, isBackendCollegeLogo } from '../../auth/collegeApi.js'
import { createContext, useContext } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiCheckSquare, FiChevronDown, FiChevronLeft, FiChevronRight, FiClock, FiFileText, FiGrid, FiLock, FiLogOut, FiMenu, FiSearch, FiUser, FiUsers, FiX, FiTool, FiPackage, FiShield, FiClipboard } from 'react-icons/fi'
import '../../layouts/DashboardLayout.css'
import '../../layouts/AccountMenu.css'
import '../../components/Sidebar.css'
import '../../styles/portals.css'
import '../../styles/portalAdmin.css'
import '../../components/portals/FacultyNavbarActions.css'
import './staff-portal.css'
import { useAcademic } from '../../context/AcademicContext.jsx'

const StaffCollegeContext = createContext({ collegeName: '', collegeLogo: '' })
export const useStaffCollegeInfo = () => useContext(StaffCollegeContext)

export const STAFF_NAVIGATION = [
  { key: 'dashboard', label: 'Dashboard', path: '/staff-portal/dashboard', icon: FiGrid, tone: 'blue', desc: 'Daily operations overview, duties and announcements.' },
  { key: 'my-profile', label: 'My Profile', path: '/staff-portal/my-profile', icon: FiUser, tone: 'purple', desc: 'Employment details, personal information and contact settings.' },
  { key: 'my-attendance', label: 'My Attendance', path: '/staff-portal/my-attendance', icon: FiCheckSquare, tone: 'green', desc: 'Punch-in records, monthly calendar and attendance trends.' },
  { key: 'leave', label: 'Leave Management', path: '/staff-portal/leave', icon: FiCalendar, tone: 'pink', desc: 'Apply for leave, check balances and track leave history.' },
  { key: 'duty-roster', label: 'Duty Roster', path: '/staff-portal/duty-roster', icon: FiClock, tone: 'orange', desc: 'Weekly shift schedule, lab assignments and hall duties.' },
  { key: 'tasks', label: 'My Tasks', path: '/staff-portal/tasks', icon: FiCheckCircle, tone: 'cyan', desc: 'Operational tasks, lab maintenance and equipment servicing.' },
  { key: 'notices', label: 'Announcements', path: '/staff-portal/notices', icon: FiBell, tone: 'gold', desc: 'Official administrative circulars, drills and department memos.' },
  { key: 'meetings-events', label: 'Campus Calendar', path: '/staff-portal/meetings-events', icon: FiUsers, tone: 'teal', desc: 'Staff meetings, safety workshops and campus activities.' },
  { key: 'documents', label: 'My Documents', path: '/staff-portal/documents', icon: FiFileText, tone: 'blue', desc: 'Appointment letters, service registers, payslips and circulars.' },
]

export const LAB_ASSISTANT_NAVIGATION = [
  STAFF_NAVIGATION[0], STAFF_NAVIGATION[1], STAFF_NAVIGATION[2], STAFF_NAVIGATION[3], STAFF_NAVIGATION[4],
  { key: 'my-laboratories', label: 'My Laboratories', path: '/staff-portal/my-laboratories', icon: FiGrid, tone: 'teal', desc: 'Assigned laboratory rooms and availability.' },
  { key: 'lab-timetable', label: 'Lab Timetable', path: '/staff-portal/lab-timetable', icon: FiCalendar, tone: 'blue', desc: 'Practical schedule for assigned laboratories.' },
  { key: 'equipment-inventory', label: 'Equipment & Inventory', path: '/staff-portal/equipment-inventory', icon: FiTool, tone: 'orange', desc: 'Equipment register and availability.' },
  { key: 'maintenance-requests', label: 'Maintenance Requests', path: '/staff-portal/maintenance-requests', icon: FiTool, tone: 'pink', desc: 'Report and track equipment maintenance.' },
  { key: 'stock-management', label: 'Stock Management', path: '/staff-portal/stock-management', icon: FiPackage, tone: 'gold', desc: 'Consumables, stock levels and requests.' },
  { key: 'practical-support', label: 'Practical Session Support', path: '/staff-portal/practical-support', icon: FiClipboard, tone: 'cyan', desc: 'Session preparation and completion checklists.' },
  { key: 'safety-inspection', label: 'Safety Inspection', path: '/staff-portal/safety-inspection', icon: FiShield, tone: 'green', desc: 'Laboratory safety inspection checklist.' },
  STAFF_NAVIGATION.find(item => item.key === 'documents'),
  { ...STAFF_NAVIGATION.find(item => item.key === 'notices'), label: 'Notices & Alerts' },
]

export default function StaffPortalLayout({ children, currentScreen = 'dashboard', title = 'Dashboard', subtitle, navigation = STAFF_NAVIGATION }) {
  const [collegeInfo, setCollegeInfo] = useState({ collegeName: '', collegeLogo: '' })
  const navigate = useNavigate()
  const userName = getAuthStorage()?.getItem('btech-user-name')?.trim() || 'Staff'
  const roleDisplayName = getUserRoleDisplayName()
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pirnav-sidebar-collapsed') === 'true')
  const [query, setQuery] = useState('')
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    let active = true
    let logoObjectUrl = ''
    const loadCollegeInfo = async () => {
      try {
        const profile = await profileApi.getProfile()
        const assignedCollegeId = getUserCollegeId()
        const profileCollegeId = String(profile.collegeId || assignedCollegeId || '')
        // The profile endpoint is authenticated; still reject mismatched IDs before showing any college data.
        if (assignedCollegeId && profile.collegeId && String(profile.collegeId) !== String(assignedCollegeId)) return
        const collegeName = String(profile.collegeName || '').trim()
        const nextInfo = { collegeName, collegeLogo: '' }
        if (active) setCollegeInfo(nextInfo)
        if (!profileCollegeId || !profile.collegeLogo) return
        const logoUrl = getCollegeLogoUrl(profileCollegeId, profile.collegeLogo)
        if (!logoUrl) return
        let src = logoUrl
        if (isBackendCollegeLogo(logoUrl)) {
          const blob = await fetchCollegeLogo(logoUrl)
          logoObjectUrl = URL.createObjectURL(blob)
          src = logoObjectUrl
        }
        if (active) setCollegeInfo(current => ({ ...current, collegeLogo: src }))
      } catch {
        // Keep the existing book mark and an empty college label when profile branding is unavailable.
      }
    }
    loadCollegeInfo()
    return () => {
      active = false
      if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl)
    }
  }, [])
  const collegeName = collegeInfo.collegeName

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [currentScreen])

  const toggleCollapse = () => {
    setCollapsed(prev => {
      const next = !prev
      localStorage.setItem('pirnav-sidebar-collapsed', String(next))
      return next
    })
  }

  // Filter modules for global search
  const filteredModules = query.trim()
    ? navigation.filter(item =>
        item.label.toLowerCase().includes(query.trim().toLowerCase()) ||
        item.desc.toLowerCase().includes(query.trim().toLowerCase())
      )
    : []
  const sidebarNavigation = navigation.filter(item => item.key !== 'my-profile')

  const closeMenu = () => {
    menuRef.current?.removeAttribute('open')
  }

  return (
    <StaffCollegeContext.Provider value={collegeInfo}>
    <div className={`dashboard-layout portal-shell staff-portal-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Mobile Backdrop Scrim */}
      <button
        type="button"
        className={`sidebar-scrim ${open ? 'is-visible' : ''}`}
        onClick={() => setOpen(false)}
        aria-label="Close navigation"
        tabIndex={open ? 0 : -1}
      />

      {/* Left Navy Sidebar */}
      <aside className={`sidebar ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} aria-label="Staff Portal navigation">
        <div className="sidebar-brand">
          <span className="sidebar-brand__mark" aria-hidden="true">
            {collegeInfo.collegeLogo
              ? <img src={collegeInfo.collegeLogo} alt="" onError={() => setCollegeInfo(current => ({ ...current, collegeLogo: '' }))} />
              : <FiBookOpen />}
          </span>
          <div className="sidebar-brand__copy">
            <strong title={collegeName || undefined}>{collegeName}</strong>
            <span className="sidebar-brand__subtitle">Staff Portal</span>
          </div>
          <button
            type="button"
            className="sidebar-collapse"
            onClick={toggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <FiChevronRight /> : <FiChevronLeft />}
          </button>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <FiX />
          </button>
        </div>

        <nav className="sidebar-navigation">
          <p className="sidebar-section-label">MY WORKSPACE</p>
          {sidebarNavigation.map(item => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.key}
                to={item.path}
                onClick={() => {
                  setOpen(false)
                  setQuery('')
                }}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) => {
                  const isMatch = isActive || currentScreen === item.key || (item.key === 'my-profile' && currentScreen === 'profile') || (item.key === 'my-attendance' && currentScreen === 'attendance')
                  return `sidebar-link sidebar-link--${item.tone} ${isMatch ? 'active' : ''}`
                }}
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="portal-content">
        {/* Top Bar */}
        <header className="dashboard-header">
          <button
            type="button"
            className="header-sidebar-toggle portal-menu"
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <FiMenu />
          </button>

          {/* Search modules */}
          <div className="global-search">
            <FiSearch aria-hidden="true" />
            <input
              type="search"
              aria-label="Search modules"
              placeholder="Search modules..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            {query.trim() && (
              <div className="global-search-results">
                {filteredModules.length ? (
                  filteredModules.map(item => (
                    <Link
                      key={item.key}
                      to={item.path}
                      onClick={() => setQuery('')}
                    >
                      <strong>{item.label}</strong>
                      <small style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>
                        {item.desc}
                      </small>
                    </Link>
                  ))
                ) : (
                  <p>No matching modules found</p>
                )}
              </div>
            )}
          </div>

          {/* Top Bar Actions */}
          <div className="dashboard-header__actions">
            <div className="faculty-navbar-actions">
              {/* Notification Bell */}
              <Link
                className={`faculty-navbar-icon ${currentScreen === 'notices' ? 'is-active' : ''}`}
                to="/staff-portal/notices"
                aria-label="Notices and Announcements"
                title="Notices"
              >
                <FiBell aria-hidden="true" />
              </Link>

              {/* Dark-mode toggle */}
              <ThemeColorPicker />

              {/* Signed-in staff account */}
              <details className="account-menu faculty-account-menu" ref={menuRef}>
                <summary aria-label="Open staff account menu">
                  <span className="account-avatar faculty-account-avatar">
                    <FiUser aria-hidden="true" />
                  </span>
                  <span className="faculty-account-identity">
                    <strong title={userName}>{userName}</strong>
                    <small>{roleDisplayName || 'Non-Teaching Staff'}</small>
                  </span>
                  <FiChevronDown className="faculty-account-chevron" aria-hidden="true" />
                </summary>
                <div className="account-menu__panel faculty-account-panel">
                  <Link to="/staff-portal/my-profile" onClick={closeMenu}>
                    <FiUser aria-hidden="true" />
                    My Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setPasswordOpen(true)
                    }}
                  >
                    <FiLock aria-hidden="true" />
                    Change Password
                  </button>
                  <button
                    type="button"
                    className="faculty-account-signout"
                    onClick={() => {
                      closeMenu()
                      setLogoutOpen(true)
                    }}
                  >
                    <FiLogOut aria-hidden="true" />
                    Logout
                  </button>
                </div>
              </details>
            </div>
          </div>
        </header>

        {/* Workspace Container */}
        <div className={`page-content portal-workspace staff-portal-workspace ${currentScreen === 'duty-roster' ? 'staff-portal-workspace--roster' : ''}`}>
          {/* Breadcrumb */}
          <nav className="app-breadcrumb" aria-label="Breadcrumb">
            <Link to="/staff-portal/dashboard">Home</Link>
            <span aria-hidden="true">/</span>
            <span>Staff Portal</span>
            <span aria-hidden="true">/</span>
            <strong>{title}</strong>
          </nav>

          {children}
        </div>
      </div>

      {/* Change Password Modal Dialog */}
      {passwordOpen && (
        <dialog className="portal-dialog" open style={{ zIndex: 9999 }}>
          <header>
            <h2>Change Account Password</h2>
            <button
              type="button"
              onClick={() => setPasswordOpen(false)}
              aria-label="Close dialog"
            >
              <FiX />
            </button>
          </header>
          <p>Update your password to keep your staff account secure.</p>
          <form
            onSubmit={e => {
              e.preventDefault()
              setPasswordOpen(false)
              alert('Password updated successfully (UI simulation).')
            }}
          >
            <div className="portal-field">
              <label htmlFor="current-pw">Current Password</label>
              <input id="current-pw" type="password" required placeholder="Enter current password" />
            </div>
            <div className="portal-field">
              <label htmlFor="new-pw">New Password</label>
              <input id="new-pw" type="password" required minLength={8} placeholder="Minimum 8 characters" />
            </div>
            <div className="portal-field">
              <label htmlFor="confirm-pw">Confirm New Password</label>
              <input id="confirm-pw" type="password" required minLength={8} placeholder="Re-enter new password" />
            </div>
            <div className="portal-actions">
              <button type="button" onClick={() => setPasswordOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="primary">
                Update Password
              </button>
            </div>
          </form>
        </dialog>
      )}

      {/* Logout Confirmation Dialog */}
      {logoutOpen && (
        <dialog className="portal-dialog" open style={{ zIndex: 9999 }}>
          <header>
            <h2>Sign Out from Staff Portal?</h2>
            <button
              type="button"
              onClick={() => setLogoutOpen(false)}
              aria-label="Close dialog"
            >
              <FiX />
            </button>
          </header>
          <p>Are you sure you want to log out of your session, {userName}?</p>
          <div className="portal-actions">
            <button type="button" onClick={() => setLogoutOpen(false)}>
              Stay Signed In
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setLogoutOpen(false)
                navigate('/login')
              }}
            >
              Confirm Sign Out
            </button>
          </div>
        </dialog>
      )}
    </div>
    </StaffCollegeContext.Provider>
  )
}
