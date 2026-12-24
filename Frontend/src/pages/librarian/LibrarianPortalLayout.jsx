import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import useAssignedCollegeName from '../../hooks/useAssignedCollegeName.js'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { list } from '../../services/scopedModulesService.js'
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router-dom'
import { FiAlertCircle, FiBarChart2, FiBell, FiBookOpen, FiBox, FiBriefcase, FiCalendar, FiCheckCircle, FiCheckSquare, FiChevronDown, FiChevronLeft, FiChevronRight, FiClock, FiCreditCard, FiDollarSign, FiGrid, FiLayers, FiLock, FiLogOut, FiMenu, FiRepeat, FiSearch, FiSettings, FiShoppingBag, FiSliders, FiTag, FiUser, FiUserCheck, FiUsers, FiX } from 'react-icons/fi'
import { getAuthStorage, getUserRoleDisplayName, signOut } from '../../auth/auth.js'
import ThemeColorPicker from '../../components/ThemeColorPicker.jsx'
import ModulePageTransition from '../../components/ModulePageTransition.jsx'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import FacultyChangePassword from '../../components/portals/FacultyChangePassword.jsx'
import { LibrarianPageRefreshButton, LibrarianRefreshProvider } from './LibrarianRefreshContext.jsx'
import './LibrarianPortal.css'

const groups = [
  { label: 'Book management', items: [['all-books', 'All Books', FiBookOpen], ['book-categories', 'Book Categories', FiTag], ['authors-publishers', 'Authors & Publishers', FiUsers]] },
  { label: 'Circulation', items: [['issue-books', 'Issue & Return', FiRepeat], ['reservations', 'Reservation Requests', FiClock]] },
  { label: 'Students & members', items: [['members', 'All Members', FiUsers], ['student-accounts', 'Student Library Accounts', FiUser], ['faculty-accounts', 'Faculty Library Accounts', FiBriefcase]] },
  { label: 'Fine management', items: [['pending-fines', 'Pending Fines', FiAlertCircle], ['paid-fines', 'Paid Fines', FiCheckCircle], ['fine-rules', 'Fine Rules', FiDollarSign]] },
  { label: 'Inventory', items: [['inventory', 'Book Inventory', FiLayers], ['stock-verification', 'Stock Verification', FiCheckSquare], ['my-assets', 'My Assets & Repairs', FiBox], ['supply-requests', 'Supply Requests', FiShoppingBag]] },
  { label: 'Account', items: [['notifications', 'Notifications', FiBell], ['settings', 'Library Settings', FiSliders], ['profile', 'My Profile', FiUserCheck]] },
  { label: 'My workday', items: [['daily-attendance', 'Attendance & Leave', FiCalendar], ['payslips', 'My Payslips', FiCreditCard]] },
  { label: 'Reports & analytics', items: [['reports', 'Reports & Analytics', FiBarChart2]] },
]
const librarianIconModules = {
  dashboard: 'workspace_dashboard', 'all-books': 'library', 'book-categories': 'subjects', 'authors-publishers': 'faculty_directory',
  'issue-books': 'timetable', reservations: 'workspace_exams', members: 'workspace_students', 'student-accounts': 'student_admissions',
  'faculty-accounts': 'workspace_faculty', 'pending-fines': 'fee_management', 'paid-fines': 'workspace_student_fees',
  'fine-rules': 'academic_settings', inventory: 'workspace_academic_structure', 'stock-verification': 'workspace_certificates',
  'my-assets': 'workspace_academic_structure', 'supply-requests': 'workspace_certificates',
  'daily-attendance': 'workspace_attendance', payslips: 'fee_management', notifications: 'workspace_administration', settings: 'librarian_settings',
  profile: 'librarian_profile', reports: 'results',
}
const librarianGroupIcons = {
  'Book management': ['all-books', FiBookOpen],
  Circulation: ['issue-books', FiRepeat],
  'Students & members': ['members', FiUsers],
  'Fine management': ['pending-fines', FiDollarSign],
  Inventory: ['inventory', FiLayers],
  Account: ['settings', FiSliders],
  'My workday': ['daily-attendance', FiCalendar],
}
function LibrarianNavigationIcon({ screen, icon: Icon, className = '' }) {
  const moduleId = librarianIconModules[screen] || 'library'
  return <span className={`librarian-nav-icon${className ? ` ${className}` : ''}`}><NavigationIcon moduleId={moduleId} icon={Icon} /></span>
}

export default function LibrarianPortalLayout({ children, title, basePath = '/faculty-portal' }) {
  const collegeName = useAssignedCollegeName()
  const { selectedCollege, selectedCollegeId } = useAcademic()
  const collegeDisplayName = collegeName || selectedCollege?.name || selectedCollege?.collegeName || 'College Library'
  const { screen = 'dashboard' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const groupAliases = { 'return-books': 'issue-books', 'renew-books': 'issue-books', 'issued-books': 'issue-books', 'damaged-books': 'inventory', 'lost-books': 'inventory', 'overdue-report': 'reports', 'member-activity': 'reports', 'most-borrowed': 'reports' }
  const currentGroup = groups.find(group => group.items.some(([key]) => key === (groupAliases[screen] || screen)) || (group.label === 'Book management' && screen === 'add-book'))?.label
  const navigationRef = useRef(null)
  const accountTriggerRef = useRef(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState({ route: null, values: {} })
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pirnav-librarian-sidebar-collapsed') === 'true')
  const [query, setQuery] = useState('')
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)
  const name = getAuthStorage()?.getItem('btech-user-name') || 'Librarian'
  const roleLabel = getUserRoleDisplayName() || 'Librarian'
  const visibleGroups = groups.map(group => ({ ...group, items: group.items.filter(([, label]) => !query.trim() || label.toLowerCase().includes(query.trim().toLowerCase())) })).filter(group => group.items.length)
  const toggleCollapsed = () => setCollapsed(value => { localStorage.setItem('pirnav-librarian-sidebar-collapsed', String(!value)); return !value })
  const screenInGroup = group => group.items.some(([key]) => key === (groupAliases[screen] || screen)) || (group.label === 'Book management' && screen === 'add-book')
  const groupIsExpanded = group => Boolean(query.trim() || (expandedGroups.route === currentGroup ? expandedGroups.values[group.label] : screenInGroup(group)))
  const toggleGroup = group => setExpandedGroups({ route: currentGroup, values: { [group.label]: !groupIsExpanded(group) } })
  useEffect(() => {
    let active = true
    const refreshUnreadCount = async () => {
      if (!selectedCollegeId) { setUnreadNotificationCount(0); return }
      const [libraryResult, announcementResult] = await Promise.allSettled([
        list('library/notifications', { collegeId: selectedCollegeId, unreadOnly: true }),
        announcementsApi.list({ collegeId: selectedCollegeId, page: 1, pageSize: 100 }),
      ])
      if (!active) return
      const libraryCount = libraryResult.status === 'fulfilled'
        ? libraryResult.value.filter(row => !Number(row.isRead)).length
        : 0
      const announcementCount = announcementResult.status === 'fulfilled'
        ? announcementResult.value.filter(row => !row.isRead).length
        : 0
      setUnreadNotificationCount(libraryCount + announcementCount)
    }
    refreshUnreadCount()
    const timer = window.setInterval(refreshUnreadCount, 60_000)
    window.addEventListener('librarian-notifications-updated', refreshUnreadCount)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('librarian-notifications-updated', refreshUnreadCount)
    }
  }, [selectedCollegeId])
  useLayoutEffect(() => {
    const navigation = navigationRef.current
    const activeLink = navigation?.querySelector('.sidebar-link.active')
    if (!navigation || !activeLink) return
    const navigationRect = navigation.getBoundingClientRect()
    const linkRect = activeLink.getBoundingClientRect()
    if (linkRect.top < navigationRect.top) navigation.scrollTop -= navigationRect.top - linkRect.top
    else if (linkRect.bottom > navigationRect.bottom) navigation.scrollTop += linkRect.bottom - navigationRect.bottom
  }, [screen, expandedGroups])
  const href = screen => `${basePath}/${screen}`
  const finishLogout = () => { signOut(); sessionStorage.setItem('btech-logout-message', 'You have been signed out successfully.'); navigate('/login', { replace: true }) }
  return <LibrarianRefreshProvider><div className={`dashboard-layout portal-shell librarian-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
    <button className={`sidebar-scrim ${mobileOpen ? 'is-visible' : ''}`} type="button" onClick={() => setMobileOpen(false)} aria-label="Close library navigation" tabIndex={mobileOpen ? 0 : -1} />
    <aside className={`sidebar ${mobileOpen ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} aria-label="Librarian navigation">
      <div className="sidebar-brand"><span className="sidebar-brand__mark"><FiBookOpen /></span><div className="sidebar-brand__copy"><strong title={collegeDisplayName}>{collegeDisplayName}</strong><span className="sidebar-brand__subtitle">Library Portal</span></div>
        <button type="button" className="sidebar-collapse" onClick={toggleCollapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <FiChevronRight /> : <FiChevronLeft />}</button>
        <button type="button" className="sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close library navigation"><FiX /></button>
      </div>
      <nav ref={navigationRef} className="sidebar-navigation librarian-navigation">
        <section className="librarian-nav-group librarian-nav-group--main" aria-label="Main menu">
          <p className="sidebar-section-label">Main menu</p>
          <NavLink to={href('dashboard')} end onClick={() => { setMobileOpen(false); setQuery('') }} title={collapsed ? 'Dashboard' : undefined} className={({ isActive }) => `sidebar-link sidebar-link--blue ${isActive || screen === 'dashboard' ? 'active' : ''}`}><LibrarianNavigationIcon screen="dashboard" icon={FiGrid} className="librarian-nav-icon--dashboard" /><span>Dashboard</span></NavLink>
        </section>
        {visibleGroups.map(group => {
          const [singleKey, singleLabel, SingleIcon] = group.items[0]
          return <section className={`librarian-nav-group${group.items.length === 1 ? ' librarian-nav-group--single' : ''}`} key={group.label}>
          {group.items.length === 1 ? <div className="librarian-nav-items"><NavLink to={href(singleKey)} end={singleKey !== 'reports'} onClick={() => { setMobileOpen(false); setQuery('') }} title={collapsed ? singleLabel : undefined} className={({ isActive }) => `sidebar-link sidebar-link--blue ${isActive || screen === singleKey || groupAliases[screen] === singleKey ? 'active' : ''}`}><LibrarianNavigationIcon screen={singleKey} icon={SingleIcon} /><span>{singleLabel}</span></NavLink></div> : <>
            <button type="button" className={`sidebar-section-label librarian-nav-toggle${screenInGroup(group) ? ' is-current' : ''}`} aria-label={`${group.label} navigation`} title={collapsed ? group.label : undefined} aria-expanded={groupIsExpanded(group)} aria-controls={`librarian-nav-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} onClick={() => toggleGroup(group)}>
              <span className="librarian-nav-toggle__identity"><LibrarianNavigationIcon screen={(librarianGroupIcons[group.label] || [])[0] || 'dashboard'} icon={(librarianGroupIcons[group.label] || [])[1] || FiGrid} className="librarian-nav-icon--group" /><span>{group.label}</span></span><FiChevronDown className="librarian-nav-toggle__chevron" aria-hidden="true" />
            </button>
            <div className="librarian-nav-items" id={`librarian-nav-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} hidden={!groupIsExpanded(group)}>
              {group.items.map(([key, label, Icon]) => <NavLink key={key} to={href(key)} end onClick={() => { setMobileOpen(false); setQuery('') }} title={collapsed ? label : undefined} className={({ isActive }) => `sidebar-link sidebar-link--blue ${isActive || screen === key || groupAliases[screen] === key || (key === 'all-books' && screen === 'add-book') ? 'active' : ''}`}><LibrarianNavigationIcon screen={key} icon={Icon} /><span>{label}</span></NavLink>)}
            </div>
          </>}
        </section>
        })}
      </nav>
      {!collapsed && <div className="librarian-sidebar-card"><FiBookOpen aria-hidden="true" /><strong>Central Library</strong><span>Knowledge is Power</span></div>}
    </aside>
    <div className="portal-content"><header className="dashboard-header">
      <button className="header-sidebar-toggle portal-menu" type="button" aria-label={mobileOpen ? 'Close library navigation' : 'Open library navigation'} aria-expanded={mobileOpen} onClick={() => setMobileOpen(value => !value)}><FiMenu /></button>
      <div className="global-search"><FiSearch aria-hidden="true" /><input type="search" aria-label="Search library screens" placeholder="Search library menu..." value={query} onChange={event => setQuery(event.target.value)} /></div>
      <div className="dashboard-header__actions"><Link className="portal-notification-link" to={href('notifications')} aria-label={unreadNotificationCount ? `Notifications, ${unreadNotificationCount} unread` : 'Notifications'}><FiBell aria-hidden="true" />{unreadNotificationCount > 0 && <span className="librarian-notification-count" aria-hidden="true">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}</Link><ThemeColorPicker />
        <details className="account-menu faculty-account-menu"><summary ref={accountTriggerRef} aria-label="Open librarian account menu"><span className="account-avatar faculty-account-avatar"><FiUser aria-hidden="true" /></span><span className="faculty-account-identity"><strong>{name}</strong><small>{roleLabel}</small></span><FiChevronDown className="faculty-account-chevron" aria-hidden="true" /></summary>
          <div className="account-menu__panel faculty-account-panel"><Link to={href('profile')}><FiUser aria-hidden="true" />My Profile</Link><button type="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); setChangePasswordOpen(true) }}><FiLock aria-hidden="true" />Change Password</button><button type="button" className="faculty-account-signout" onClick={() => setConfirmLogout(true)}><FiLogOut aria-hidden="true" />Sign Out</button></div>
        </details>
      </div>
    </header>
      <div className="page-content portal-workspace"><nav className="app-breadcrumb" aria-label="Breadcrumb"><Link to={href('dashboard')}>Home</Link><span aria-hidden="true">/</span><span>Library Management</span><span aria-hidden="true">/</span><strong>{title}</strong><LibrarianPageRefreshButton /></nav><ModulePageTransition routeKey={location.pathname}>{children}</ModulePageTransition></div>
    </div>
    {changePasswordOpen && <FacultyChangePassword onClose={() => { setChangePasswordOpen(false); accountTriggerRef.current?.focus() }} />}
    {confirmLogout && <div className="librarian-confirm-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setConfirmLogout(false) }}><section className="librarian-confirm" role="alertdialog" aria-modal="true" aria-labelledby="librarian-logout-title"><h2 id="librarian-logout-title">Sign out of the library portal?</h2><p>You can sign in again to continue managing library operations.</p><div><button type="button" onClick={() => setConfirmLogout(false)}>Cancel</button><button type="button" className="is-primary" onClick={finishLogout}>Sign out</button></div></section></div>}
  </div></LibrarianRefreshProvider>
}

