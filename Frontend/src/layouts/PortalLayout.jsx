import Link from '../components/portals/PermissionLink.jsx'
import { useScreenAccess } from '../auth/ScreenAccess.jsx'
import { additionalScreens } from '../auth/screenPermissions.js'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { FiBell, FiBriefcase, FiBook, FiBookOpen, FiCalendar, FiCheckSquare, FiClock, FiChevronLeft, FiChevronRight, FiCreditCard, FiEdit3, FiFileText, FiGrid, FiLock, FiLogOut, FiMenu, FiMessageSquare, FiSearch, FiSettings, FiShield, FiUser, FiUsers, FiX } from 'react-icons/fi'
import { API_BASE_URL, profileApi } from '../api/apiEndpoints.js'
import { getAuthStorage, getUserCollegeId, getUserRole, getUserRoleDisplayName, signOut } from '../auth/auth.js'
import { facultyNavigation, studentNavigation, facultySidebarKeys } from '../components/portals/portalNavigation.js'
import { isPortalPreview } from '../auth/portalPreview.js'
import { PortalDialog } from '../components/portals/PortalUI.jsx'
import FacultyNavbarActions from '../components/portals/FacultyNavbarActions.jsx'
import FacultyChangePassword from '../components/portals/FacultyChangePassword.jsx'
import FacultySignOutDialog from '../components/portals/FacultySignOutDialog.jsx'
import ThemeColorPicker from '../components/ThemeColorPicker.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { getCollegeById, unwrapCollegeRecord } from '../auth/collegeApi.js'
import { teachingService } from '../services/portals/teachingService.js'
import FacultyBreadcrumbs from '../features/faculty/components/FacultyBreadcrumbs.jsx'
import './DashboardLayout.css'
import './AccountMenu.css'
import '../components/Sidebar.css'
import '../styles/portals.css'
import '../styles/portalAdmin.css'
import useAssignedCollegeName from '../hooks/useAssignedCollegeName.js'
import './PortalLayout.css'
import './StudentTheme.css'

const navigationIcons = {
  dashboard: [FiGrid, 'blue'], students: [FiUsers, 'cyan'], subjects: [FiBook, 'purple'], syllabus: [FiBookOpen, 'cyan'],
  attendance: [FiCheckSquare, 'green'], 'my-attendance': [FiClock, 'blue'], marks: [FiEdit3, 'gold'], results: [FiFileText, 'gold'],
  timetable: [FiCalendar, 'orange'], materials: [FiBookOpen, 'cyan'], leave: [FiCalendar, 'pink'],
  events: [FiCalendar, 'orange'], meetings: [FiCalendar, 'orange'], placements: [FiBriefcase, 'green'], notifications: [FiBell, 'orange'], profile: [FiUser, 'purple'], fees: [FiCreditCard, 'green'], users: [FiShield, 'blue'],
  assignments: [FiFileText, 'gold'], exams: [FiFileText, 'purple'], library: [FiBookOpen, 'blue'], messages: [FiMessageSquare, 'cyan'], settings: [FiSettings, 'blue'],
}

export default function PortalLayout({ children, title, screen }) {
  const { t } = useLanguage()
  const role = getUserRole(), navigate = useNavigate()
  const location = useLocation()
  const navigationRef = useRef(null)
  const activeMenuItemRef = useRef(null)
  const breadcrumbTitle = title || (role === 'faculty' ? facultyNavigation.find(([key]) => key === screen)?.[1] : '')
  const { canView } = useScreenAccess()
  const [open, setOpen] = useState(false), [logout, setLogout] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const accountMenuRef = useRef(null)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pirnav-sidebar-collapsed') === 'true')
  const [query, setQuery] = useState('')
  const [studentProfile, setStudentProfile] = useState(null)
  const staffCollegeName = useAssignedCollegeName(role === 'staff')
  const [facultyCollegeName, setFacultyCollegeName] = useState('')
  useEffect(() => {
    if (role !== 'faculty' || isPortalPreview()) return
    let active = true
    setFacultyCollegeName('')
    teachingService.getFacultyIdentity().then(({ collegeId }) => {
      if (!collegeId || String(collegeId) !== getUserCollegeId()) throw new Error('Faculty college assignment does not match the authenticated account.')
      return getCollegeById(collegeId).then(response => ({ collegeId: String(collegeId), response }))
    }).then(({ collegeId, response }) => {
      const college = unwrapCollegeRecord(response)
      const returnedId = String(college?.collegeId ?? college?.id ?? college?.CollegeId ?? '')
      const collegeName = String(college?.collegeName ?? college?.name ?? college?.CollegeName ?? '').trim()
      if (active) setFacultyCollegeName(returnedId === collegeId ? collegeName : '')
    }).catch(() => { if (active) setFacultyCollegeName('') })
    return () => { active = false }
  }, [role, location.pathname])
  useEffect(() => { let active = true; if (role === 'student' && !isPortalPreview()) profileApi.getProfile().then(row => { if (active) setStudentProfile(row) }).catch(() => {}); return () => { active = false } }, [role])
  useEffect(() => {
    const closeOnOutsideClick = event => { if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) accountMenuRef.current.removeAttribute('open') }
    const closeOnEscape = event => { if (event.key === 'Escape') accountMenuRef.current?.removeAttribute('open') }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('pointerdown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape) }
  }, [])
  const allNav = role === 'faculty' ? facultyNavigation : role === 'student' ? studentNavigation : role === 'staff' ? [['dashboard', 'Dashboard'], ['profile', 'My Profile']] : [['users', 'Permissions']]
  const nav = [...allNav.filter(([key]) => canView(`/${role}-portal/${key}`)), ...(['faculty', 'staff'].includes(role) ? additionalScreens.filter(([path]) => canView(path)) : [])]
  const sidebarNav = nav.filter(([key]) => role === 'faculty' ? facultySidebarKeys.has(key) : role === 'student' ? key !== 'profile' : key !== 'notifications')
  const sidebarMenuSignature = sidebarNav.map(([key]) => key).join('|')
  const base = role === 'admin' ? '/roles-designations' : `/${role}-portal`
  const storage = getAuthStorage()
  const name = studentProfile?.fullName || storage?.getItem('btech-user-name') || role
  const photo = studentProfile?.profileImagePath
  const photoSrc = photo && (/^(data:|https?:\/\/)/i.test(photo) ? photo : `${import.meta.env.DEV ? '' : API_BASE_URL}/${String(photo).replace(/^\/+/, '')}`)
  const roleDisplayName = getUserRoleDisplayName()
  const profileUrl = role === 'admin' ? base : `${base}/profile`
  const destination = key => key.startsWith('/') ? key : role === 'admin' ? base : `${base}/${key}`
  useLayoutEffect(() => {
    const navigation = navigationRef.current
    const activeLink = activeMenuItemRef.current
    if (!navigation || !activeLink || !navigation.contains(activeLink)) return
    const navigationBounds = navigation.getBoundingClientRect()
    const linkBounds = activeLink.getBoundingClientRect()
    const visibleTop = navigationBounds.top + navigation.clientTop
    const visibleBottom = visibleTop + navigation.clientHeight
    if (linkBounds.top < visibleTop || linkBounds.bottom > visibleBottom) {
      activeLink.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [location.pathname, sidebarMenuSignature])
  const results = query.trim() ? nav.filter(([, label]) => label.toLowerCase().includes(query.trim().toLowerCase())) : []
  const toggleCollapse = () => setCollapsed(value => { localStorage.setItem('pirnav-sidebar-collapsed', String(!value)); return !value })

  return <div className={`dashboard-layout portal-shell portal-shell--${role} ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <button className={`sidebar-scrim ${open ? 'is-visible' : ''}`} onClick={() => setOpen(false)} aria-label="Close navigation" tabIndex={open ? 0 : -1} />
    <aside className={`sidebar ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} aria-label="Portal navigation">
      <div className="sidebar-brand"><span className="sidebar-brand__mark" aria-hidden="true"><FiBookOpen /></span><div className="sidebar-brand__copy"><strong>{isPortalPreview() ? 'Campus Preview' : role === 'faculty' ? facultyCollegeName : staffCollegeName || studentProfile?.collegeName || 'Digital Campus'}</strong><span className="sidebar-brand__subtitle">{role === 'faculty' ? 'Teaching Faculty' : role} Portal</span></div><button className="sidebar-collapse" onClick={toggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <FiChevronRight /> : <FiChevronLeft />}</button><button className="sidebar-close" onClick={() => setOpen(false)} aria-label="Close navigation"><FiX /></button></div>
      <nav ref={navigationRef} className="sidebar-navigation"><p className="sidebar-section-label">{t('My workspace')}</p>{sidebarNav.map(([key, label]) => {
        const [Icon, tone] = navigationIcons[key] || [FiGrid, 'blue']
        const path = destination(key)
        const isCurrentPath = location.pathname.replace(/\/+$/, '') === path.replace(/\/+$/, '')
        return <NavLink key={key} to={path} end ref={element => { if (isCurrentPath) activeMenuItemRef.current = element }} onClick={() => { setOpen(false); setQuery('') }} title={collapsed ? t(label) : undefined} className={({ isActive }) => `sidebar-link sidebar-link--${tone} ${isActive ? 'active' : ''}`}><Icon aria-hidden="true" /><span>{t(label)}</span></NavLink>
      })}</nav>
    </aside>
    <div className="portal-content"><header className="dashboard-header">
      <button className="header-sidebar-toggle portal-menu" aria-label="Open navigation" onClick={() => setOpen(true)}><FiMenu /></button>
      <div className="global-search"><FiSearch aria-hidden="true" /><input aria-label={t('Search workspace')} placeholder={t('Search modules')} value={query} onChange={event => setQuery(event.target.value)} />{query.trim() && <div className="global-search-results">{results.length ? results.map(([key, label]) => <Link key={key} to={destination(key)} onClick={() => setQuery('')}>{t(label)}</Link>) : <p>{t('No matching modules')}</p>}</div>}</div>
      <div className="dashboard-header__actions">{role === 'faculty' ? <><FacultyNavbarActions name={name} roleLabel={t(roleDisplayName)} onSignOut={() => setLogout(true)} /><ThemeColorPicker /></> : <>{['faculty', 'student'].includes(role) && canView(destination('notifications')) && <Link className="portal-notification-link" to={destination('notifications')} aria-label={t('Notifications')}><FiBell aria-hidden="true" /></Link>}{role === 'student' && <Link className="portal-notification-link" to={destination('messages')} aria-label={t('Messages')}><FiMessageSquare aria-hidden="true" /></Link>}<ThemeColorPicker /><details ref={accountMenuRef} className="account-menu"><summary aria-label={t('Open account menu')}><span className="account-avatar">{photoSrc ? <img src={photoSrc} alt="" /> : <FiUser aria-hidden="true" />}</span><span><strong>{name}</strong><small>{studentProfile?.registrationNumber || t(roleDisplayName)}</small></span><i className="account-menu__chevron" aria-hidden="true" /></summary><div className="account-menu__panel">{canView(profileUrl) && <><button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); navigate(profileUrl) }}><FiUser aria-hidden="true" />{role === 'student' ? t('View Profile') : t('My Profile')}</button>{role === 'student' && <button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); navigate(`${profileUrl}?edit=1`) }}><FiEdit3 aria-hidden="true" />{t('Edit My Profile')}</button>}</>}{role === 'student' && <><button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); setPasswordOpen(true) }}><FiLock aria-hidden="true" />{t('Change Password')}</button><button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); navigate(destination('settings')) }}><FiSettings aria-hidden="true" />{t('Account Settings')}</button></>}<button className="account-menu__signout" onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); setLogout(true) }}><FiLogOut aria-hidden="true" />{t(role === 'student' ? 'Logout' : 'Sign out')}</button></div></details></>}</div>
    </header>
      <div className="page-content portal-workspace">
        {role === 'faculty' ? (
          <div className="faculty-page-container">
            <FacultyBreadcrumbs crumbs={breadcrumbTitle ? [{ label: breadcrumbTitle }] : []} />
            <div className="faculty-page-container__content">{children}</div>
          </div>
        ) : (
          <>
            <nav className="app-breadcrumb" aria-label={t('Breadcrumb')}><Link to={destination('dashboard')}>{t('Home')}</Link><span aria-hidden="true">/</span><span>{t(`${role} Portal`)}</span><span aria-hidden="true">/</span><strong>{t(title)}</strong></nav>
            {children}
          </>
        )}
      </div>
    </div>
    {logout && role === 'faculty' && <FacultySignOutDialog onClose={() => setLogout(false)} onConfirm={() => { signOut(); sessionStorage.setItem('btech-logout-message', 'You have been signed out successfully.'); navigate('/login', { replace: true }) }} />}
    {logout && role !== 'faculty' && <PortalDialog title="Sign out?" onClose={() => setLogout(false)}><p>You can sign in again to return to your workspace.</p><div className="portal-actions"><button onClick={() => setLogout(false)}>Cancel</button><button className="primary" onClick={() => { signOut(); navigate('/login', { replace: true }) }}>Sign out</button></div></PortalDialog>}
    {passwordOpen && role === 'student' && <FacultyChangePassword onClose={() => setPasswordOpen(false)} />}
  </div>
}
