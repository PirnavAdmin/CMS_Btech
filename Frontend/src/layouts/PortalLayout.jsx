import Link from '../components/portals/PermissionLink.jsx'
import { useScreenAccess } from '../auth/ScreenAccess.jsx'
import { additionalScreens } from '../auth/screenPermissions.js'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { FiAward, FiBell, FiBarChart2, FiBriefcase, FiBook, FiBookOpen, FiCalendar, FiCheckSquare, FiChevronDown, FiChevronLeft, FiChevronRight, FiClipboard, FiClock, FiCoffee, FiCreditCard, FiEdit3, FiFileText, FiFolder, FiGrid, FiLayers, FiLock, FiLogOut, FiMenu, FiMessageSquare, FiMonitor, FiSearch, FiSend, FiSettings, FiShield, FiTruck, FiUser, FiUsers, FiX } from 'react-icons/fi'
import { API_BASE_URL, profileApi, transportApi } from '../api/apiEndpoints.js'
import { getAuthStorage, getUserCollegeId, getUserRole, getUserRoleDisplayName, signOut } from '../auth/auth.js'
import { facultyNavigation, studentNavigation, facultySidebarKeys } from '../components/portals/portalNavigation.js'
import FacultySidebarIcon from '../components/portals/FacultySidebarIcon.jsx'
import NavigationIcon from '../config/NavigationIcon.jsx'
import { isPortalPreview } from '../auth/portalPreview.js'
import { PortalDialog } from '../components/portals/PortalUI.jsx'
import FacultyNavbarActions from '../components/portals/FacultyNavbarActions.jsx'
import FacultyChangePassword from '../components/portals/FacultyChangePassword.jsx'
import FacultySignOutDialog from '../components/portals/FacultySignOutDialog.jsx'
import StudentNotificationBell from '../components/portals/StudentNotificationBell.jsx'
import ThemeColorPicker from '../components/ThemeColorPicker.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import FacultyBreadcrumbs from '../features/faculty/components/FacultyBreadcrumbs.jsx'
import ModulePageTransition from '../components/ModulePageTransition.jsx'
import './DashboardLayout.css'
import './AccountMenu.css'
import '../components/Sidebar.css'
import '../styles/portals.css'
import '../styles/portalAdmin.css'
import useAssignedCollegeName from '../hooks/useAssignedCollegeName.js'
import './PortalLayout.css'
import './StudentTheme.css'

const navigationIcons = {
  dashboard: [FiGrid, 'blue'], students: [FiUsers, 'cyan'], subjects: [FiBook, 'purple'], syllabus: [FiFileText, 'cyan'],
  attendance: [FiCheckSquare, 'green'], 'my-attendance': [FiClock, 'blue'], marks: [FiEdit3, 'gold'], results: [FiFileText, 'gold'],
  timetable: [FiCalendar, 'orange'], materials: [FiFolder, 'cyan'], leave: [FiSend, 'pink'],
  events: [FiCalendar, 'orange'], meetings: [FiMessageSquare, 'orange'], placements: [FiBriefcase, 'green'], notifications: [FiBell, 'orange'], profile: [FiUser, 'purple'], canteen: [FiCoffee, 'green'], fees: [FiCreditCard, 'green'], users: [FiShield, 'blue'],
  assignments: [FiClipboard, 'gold'], exams: [FiAward, 'purple'], electives: [FiLayers, 'purple'], documents: [FiFolder, 'cyan'], library: [FiBookOpen, 'blue'], messages: [FiMessageSquare, 'cyan'], settings: [FiSettings, 'blue'],
}

const studentNavigationIcons = {
  dashboard: [FiGrid, 'blue'], subjects: [FiBook, 'purple'], electives: [FiLayers, 'purple'],
  syllabus: [FiFileText, 'cyan'], timetable: [FiCalendar, 'orange'], assignments: [FiClipboard, 'gold'],
  exams: [FiAward, 'purple'], materials: [FiFolder, 'cyan'], attendance: [FiCheckSquare, 'green'],
  results: [FiBarChart2, 'gold'], placements: [FiBriefcase, 'green'],
  'placement-training-resources': [FiMonitor, 'purple'], notifications: [FiBell, 'orange'],
  fees: [FiCreditCard, 'green'], transport: [FiTruck, 'blue'], library: [FiBookOpen, 'blue'], profile: [FiUser, 'purple'], canteen: [FiCoffee, 'green'],
}

const studentNavigationGroups = [
  { id: 'placements', label: 'Placements', keys: ['placements', 'placement-training-resources'] },
  { id: 'learning-resources', label: 'Learning Resources', keys: ['materials', 'library'] },
  { id: 'student-services', label: 'Student Services', keys: ['notifications', 'fees', 'transport'] },
]
const studentAcademicKeys = ['subjects', 'electives', 'syllabus', 'timetable', 'assignments', 'exams', 'attendance', 'results']
const studentSidebarIconModules = {
  dashboard: 'dashboard', academics: 'workspace_academic_structure', subjects: 'subjects',
  syllabus: 'workspace_academic_structure', electives: 'electives', timetable: 'timetable', assignments: 'marks',
  exams: 'examinations', materials: 'subjects', attendance: 'student_attendance', results: 'results',
  placements: 'placement',
  'placement-training-resources': 'placement',
  notifications: 'meetings_events', fees: 'fees', transport: 'transport', library: 'library', settings: 'settings',
  'learning-resources': 'library', 'student-services': 'workspace_administration',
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
  const [studentGroupsOpen, setStudentGroupsOpen] = useState({})
  const [studentProfile, setStudentProfile] = useState(null)
  const [studentHasTransport, setStudentHasTransport] = useState(false)
  const assignedCollegeName = useAssignedCollegeName(['staff', 'faculty'].includes(role))
  const staffCollegeName = role === 'staff' ? assignedCollegeName : ''
  const facultyCollegeName = role === 'faculty' ? assignedCollegeName : ''
  const base = role === 'admin' ? '/roles-designations' : `/${role}-portal`
  const destination = key => key.startsWith('/') ? key : role === 'admin' ? base : `${base}/${key}`
  useEffect(() => { let active = true; if (role === 'student' && !isPortalPreview()) profileApi.getProfile().then(row => { if (active) setStudentProfile(row) }).catch(() => {}); return () => { active = false } }, [role])
  useEffect(() => {
    let active = true
    if (role !== 'student' || isPortalPreview()) return () => { active = false }
    transportApi.getStudentDetails()
      .then(res => { if (active) setStudentHasTransport(Boolean(res?.hasTransport)) })
      .catch(() => { if (active) setStudentHasTransport(false) })
    return () => { active = false }
  }, [role])
  useEffect(() => {
    const closeOnOutsideClick = event => { if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) accountMenuRef.current.removeAttribute('open') }
    const closeOnEscape = event => { if (event.key === 'Escape') accountMenuRef.current?.removeAttribute('open') }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('pointerdown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape) }
  }, [])
  const allNav = role === 'faculty' ? facultyNavigation : role === 'student' ? studentNavigation.filter(([key]) => key !== 'settings') : role === 'staff' ? [['dashboard', 'Dashboard'], ['canteen', 'Campus Canteen'], ['profile', 'My Profile']] : [['users', 'Permissions']]
  const nav = [...allNav.filter(([key]) => canView(`/${role}-portal/${key}`)), ...(['faculty', 'staff'].includes(role) ? additionalScreens.filter(([path]) => canView(path)) : [])]
  const sidebarNav = nav.filter(([key]) => (role === 'faculty'
    ? facultySidebarKeys.has(key)
    : role === 'student'
      ? key !== 'profile' && (key !== 'transport' || studentHasTransport || location.pathname.startsWith('/student-portal/transport'))
      : key !== 'notifications'))
  const sidebarMenuSignature = sidebarNav.map(([key]) => key).join('|')
  const activeStudentGroup = role === 'student'
    ? studentNavigationGroups.find(group => group.keys.some(key => sidebarNav.some(([navKey]) => navKey === key) && location.pathname.replace(/\/+$/, '') === destination(key).replace(/\/+$/, '')))?.id
    : null
  useEffect(() => {
    if (activeStudentGroup) setStudentGroupsOpen(previous => previous[activeStudentGroup] ? previous : { ...previous, [activeStudentGroup]: true })
  }, [activeStudentGroup, location.pathname])
  const storage = getAuthStorage()
  const name = studentProfile?.fullName || storage?.getItem('btech-user-name') || role
  const photo = studentProfile?.profileImagePath
  const photoSrc = photo && (/^(data:|https?:\/\/)/i.test(photo) ? photo : `${import.meta.env.DEV ? '' : API_BASE_URL}/${String(photo).replace(/^\/+/, '')}`)
  const roleDisplayName = getUserRoleDisplayName()
  const profileUrl = role === 'admin' ? base : `${base}/profile`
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
  const renderSidebarLink = ([key, label]) => {
    const [, tone] = (role === 'student' ? studentNavigationIcons[key] : navigationIcons[key]) || [FiGrid, 'blue']
    const Icon = (role === 'student' ? studentNavigationIcons[key] : navigationIcons[key])?.[0] || FiGrid
    const path = destination(key)
    const isCurrentPath = location.pathname.replace(/\/+$/, '') === path.replace(/\/+$/, '')
    return <NavLink key={key} to={path} end ref={element => { if (isCurrentPath) activeMenuItemRef.current = element }} onClick={() => { setOpen(false); setQuery('') }} title={collapsed ? t(label) : undefined} className={({ isActive }) => `sidebar-link sidebar-link--${tone} ${isActive ? 'active' : ''}`}><Icon aria-hidden="true" /><span>{t(label)}</span></NavLink>
  }
  const renderStudentSidebar = () => {
    const navByKey = new Map(sidebarNav.map(entry => [entry[0], entry]))
    const standalone = new Set(['dashboard', 'settings'])
    const grouped = new Set(studentNavigationGroups.flatMap(group => group.keys))
    const menuGroups = studentNavigationGroups.map(group => ({ ...group, children: group.keys.map(key => navByKey.get(key)).filter(Boolean) })).filter(group => group.children.length)
    return <>
      {navByKey.has('dashboard') && renderSidebarLink(navByKey.get('dashboard'))}
      {studentAcademicKeys.map(key => navByKey.get(key)).filter(Boolean).map(renderSidebarLink)}
      {menuGroups.map(group => {
        const expanded = studentGroupsOpen[group.id] ?? activeStudentGroup === group.id
        const submenuId = `student-sidebar-${group.id}`
        return <div className="student-sidebar-group" key={group.id}>
          <button type="button" className={`sidebar-link sidebar-disclosure ${activeStudentGroup === group.id ? 'is-module-active' : ''}`} aria-expanded={expanded} aria-controls={submenuId} onClick={() => {
            if (collapsed) {
              setStudentGroupsOpen(previous => ({ ...previous, [group.id]: true }))
              toggleCollapse()
              return
            }
            setStudentGroupsOpen(previous => ({ ...previous, [group.id]: !(previous[group.id] ?? activeStudentGroup === group.id) }))
          }} title={collapsed ? t(group.label) : undefined}>
            <NavigationIcon moduleId={studentSidebarIconModules[group.id]} /><span>{t(group.label)}</span><FiChevronDown className="sidebar-disclosure__chevron" aria-hidden="true" />
          </button>
          <div className={`sidebar-submenu student-sidebar-submenu ${expanded ? 'is-expanded' : ''}`} id={submenuId} aria-hidden={!expanded} inert={!expanded}>
            {group.children.map(renderSidebarLink)}
          </div>
        </div>
      })}
      {sidebarNav.filter(([key]) => standalone.has(key) && key !== 'dashboard' || !standalone.has(key) && !grouped.has(key) && !studentAcademicKeys.includes(key)).map(renderSidebarLink)}
    </>
  }

  return <div className={`dashboard-layout portal-shell portal-shell--${role} ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <button className={`sidebar-scrim ${open ? 'is-visible' : ''}`} onClick={() => setOpen(false)} aria-label="Close navigation" tabIndex={open ? 0 : -1} />
    <aside className={`sidebar ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} aria-label="Portal navigation">
      <div className="sidebar-brand"><span className="sidebar-brand__mark" aria-hidden="true"><FiBookOpen /></span><div className="sidebar-brand__copy"><strong>{isPortalPreview() ? 'Campus Preview' : role === 'faculty' ? facultyCollegeName : staffCollegeName || studentProfile?.collegeName || 'Digital Campus'}</strong><span className="sidebar-brand__subtitle">{role === 'faculty' ? 'Teaching Faculty' : role} Portal</span></div><button className="sidebar-collapse" onClick={toggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <FiChevronRight /> : <FiChevronLeft />}</button><button className="sidebar-close" onClick={() => setOpen(false)} aria-label="Close navigation"><FiX /></button></div>
      <nav ref={navigationRef} className="sidebar-navigation"><p className="sidebar-section-label">{t('My workspace')}</p>{role === 'student' ? renderStudentSidebar() : sidebarNav.map(([key, label]) => {
        const [DefaultIcon, tone] = navigationIcons[key] || [FiGrid, 'blue']
        const Icon = DefaultIcon
        const path = destination(key)
        const isCurrentPath = location.pathname.replace(/\/+$/, '') === path.replace(/\/+$/, '')
        return <NavLink key={key} to={path} end ref={element => { if (isCurrentPath) activeMenuItemRef.current = element }} onClick={() => { setOpen(false); setQuery('') }} title={collapsed ? t(label) : undefined} className={({ isActive }) => `sidebar-link sidebar-link--${tone} ${isActive ? 'active' : ''}`}>{role === 'faculty' ? <FacultySidebarIcon moduleKey={key} /> : <Icon aria-hidden="true" />}<span>{t(label)}</span></NavLink>
      })}</nav>
    </aside>
    <div className="portal-content"><header className="dashboard-header">
      <button className="header-sidebar-toggle portal-menu" aria-label="Open navigation" onClick={() => setOpen(true)}><FiMenu /></button>
      <div className="global-search"><FiSearch aria-hidden="true" /><input aria-label={t('Search workspace')} placeholder={t('Search modules')} value={query} onChange={event => setQuery(event.target.value)} />{query.trim() && <div className="global-search-results">{results.length ? results.map(([key, label]) => <Link key={key} to={destination(key)} onClick={() => setQuery('')}>{t(label)}</Link>) : <p>{t('No matching modules')}</p>}</div>}</div>
      <div className="dashboard-header__actions">{role === 'faculty' ? <><FacultyNavbarActions name={name} roleLabel={t(roleDisplayName)} onSignOut={() => setLogout(true)} /><ThemeColorPicker /></> : <>{role === 'student' && !isPortalPreview() && canView(destination('notifications')) && <StudentNotificationBell collegeId={getUserCollegeId()} />}<ThemeColorPicker /><details ref={accountMenuRef} className="account-menu"><summary aria-label={t('Open account menu')}><span className="account-avatar">{photoSrc ? <img src={photoSrc} alt="" /> : <FiUser aria-hidden="true" />}</span><span><strong>{name}</strong><small>{studentProfile?.registrationNumber || t(roleDisplayName)}</small></span><i className="account-menu__chevron" aria-hidden="true" /></summary><div className="account-menu__panel">{canView(profileUrl) && <><button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); navigate(profileUrl) }}><FiUser aria-hidden="true" />{role === 'student' ? t('View Profile') : t('My Profile')}</button>{role === 'student' && <button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); navigate(`${profileUrl}?edit=1`) }}><FiEdit3 aria-hidden="true" />{t('Edit My Profile')}</button>}</>}{role === 'student' && <button onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); setPasswordOpen(true) }}><FiLock aria-hidden="true" />{t('Change Password')}</button>}<button className="account-menu__signout" onClick={event => { event.currentTarget.closest('details').removeAttribute('open'); setLogout(true) }}><FiLogOut aria-hidden="true" />{t(role === 'student' ? 'Logout' : 'Sign out')}</button></div></details></>}</div>
    </header>
      <div className="page-content portal-workspace">
        {role === 'faculty' ? (
          <div className="faculty-page-container">
            <FacultyBreadcrumbs crumbs={breadcrumbTitle ? [{ label: breadcrumbTitle }] : []} />
            <div className="faculty-page-container__content"><ModulePageTransition routeKey={location.pathname}>{children}</ModulePageTransition></div>
          </div>
        ) : (
          <>
            <nav className="app-breadcrumb" aria-label={t('Breadcrumb')}><Link to={destination('dashboard')}>{t('Home')}</Link><span aria-hidden="true">/</span><span>{t(`${role} Portal`)}</span><span aria-hidden="true">/</span><strong>{t(title)}</strong></nav>
            <ModulePageTransition routeKey={location.pathname}>{children}</ModulePageTransition>
          </>
        )}
      </div>
    </div>
    {logout && role === 'faculty' && <FacultySignOutDialog onClose={() => setLogout(false)} onConfirm={() => { signOut(); sessionStorage.setItem('btech-logout-message', 'You have been signed out successfully.'); navigate('/login', { replace: true }) }} />}
    {logout && role !== 'faculty' && <PortalDialog title="Sign out?" onClose={() => setLogout(false)}><p>You can sign in again to return to your workspace.</p><div className="portal-actions"><button onClick={() => setLogout(false)}>Cancel</button><button className="primary" onClick={() => { signOut(); navigate('/login', { replace: true }) }}>Sign out</button></div></PortalDialog>}
    {passwordOpen && role === 'student' && <FacultyChangePassword onClose={() => setPasswordOpen(false)} />}
  </div>
}
