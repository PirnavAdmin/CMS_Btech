import NavigationIcon from '../../config/NavigationIcon.jsx'
import ThemeColorPicker from '../../components/ThemeColorPicker'
import { getAuthStorage, getUserCollegeId, getUserRoleDisplayName, signOut } from '../../auth/auth'
import { profileApi, transportApi } from '../../api/apiEndpoints.js'
import { fetchCollegeLogo, getCollegeLogoUrl, isBackendCollegeLogo } from '../../auth/collegeApi.js'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, CalendarCheck, ChartNoAxesCombined, FileSearch, GraduationCap, IndianRupee, Landmark, LayoutDashboard, ShieldCheck, UserRound, Users, Wallet } from 'lucide-react'
import labEquipmentInventoryIcon from '../../assets/lab-equipment-inventory-icon.png'
import labSafetyInspectionIcon from '../../assets/lab-safety-inspection-icon.png'
import labMaintenanceRequestsIcon from '../../assets/lab-maintenance-requests-icon.png'
import placementDashboardIcon from '../../assets/icons/placement/dashboard.png'
import placementRecruitmentDrivesIcon from '../../assets/icons/placement/recruitment-drives.png'
import placementTrainingResourcesIcon from '../../assets/icons/placement/training-resources.png'
import placementPartnerCompaniesIcon from '../../assets/icons/placement/partner-companies.png'
import placementStudentApplicationsIcon from '../../assets/icons/placement/student-applications.png'
import placementInterviewScheduleIcon from '../../assets/icons/placement/interview-schedule.png'
import placementOffersSelectionsIcon from '../../assets/icons/placement/offers-selections.png'
import placementReportsIcon from '../../assets/icons/placement/placement-reports.png'
import accountantDashboardIcon from '../../assets/accountant-sidebar/dashboard.png'
import accountantStudentAccountsIcon from '../../assets/accountant-sidebar/student-accounts.png'
import accountantStaffAccountsIcon from '../../assets/accountant-sidebar/staff-accounts.png'
import accountantExpensesIcon from '../../assets/accountant-sidebar/expenses.png'
import accountantCashbookIcon from '../../assets/accountant-sidebar/cashbook.png'
import accountantReconciliationIcon from '../../assets/accountant-sidebar/reconciliation.png'
import accountantTaxComplianceIcon from '../../assets/accountant-sidebar/tax-compliance.png'
import accountantFinancialStatementsIcon from '../../assets/accountant-sidebar/financial-statements.png'
import accountantFeeReportsIcon from '../../assets/accountant-sidebar/fee-reports.png'
import accountantAttendanceLeaveIcon from '../../assets/accountant-sidebar/attendance-leave.png'
import ModulePageTransition from '../../components/ModulePageTransition.jsx'
import FacultySignOutDialog from '../../components/portals/FacultySignOutDialog.jsx'
import HeaderNotifications from '../../components/HeaderNotifications.jsx'
import { FiBell, FiBookOpen, FiCalendar, FiCheckSquare, FiChevronDown, FiChevronLeft, FiChevronRight, FiClock, FiFolder, FiGrid, FiLock, FiLogOut, FiMenu, FiSearch, FiUser, FiUsers, FiX, FiTool, FiPackage, FiShield, FiClipboard } from 'react-icons/fi'
import '../../layouts/DashboardLayout.css'
import '../../layouts/AccountMenu.css'
import '../../components/Sidebar.css'
import '../../styles/portals.css'
import '../../styles/portalAdmin.css'
import '../../components/portals/FacultyNavbarActions.css'
import './staff-portal.css'

const pirnavLogo = `${import.meta.env.BASE_URL}pirnav.png`
const StaffCollegeContext = createContext({ collegeName: '', collegeLogo: '' })
export const useStaffCollegeInfo = () => useContext(StaffCollegeContext)
const StaffFinanceModeContext = createContext('student')
export const useStaffFinanceMode = () => useContext(StaffFinanceModeContext)

export const STAFF_NAVIGATION = [
  { key: 'dashboard', label: 'Dashboard', path: '/staff-portal/dashboard', icon: FiGrid, emoji: '📊', tone: 'blue', section: 'OVERVIEW', desc: 'Daily operations overview, duties and announcements.' },
  { key: 'my-profile', label: 'My Profile', path: '/staff-portal/my-profile', icon: FiUser, tone: 'purple', desc: 'Employment details, personal information and contact settings.' },
  { key: 'my-attendance', label: 'My Attendance', path: '/staff-portal/my-attendance', icon: FiCheckSquare, emoji: '📅', tone: 'green', desc: 'Punch-in records, monthly calendar and attendance trends.' },
  { key: 'leave', label: 'Leave Management', path: '/staff-portal/leave', icon: FiCalendar, emoji: '🗓️', tone: 'pink', desc: 'Apply for leave, check balances and track leave history.' },
  { key: 'duty-roster', label: 'Duty Roster', path: '/staff-portal/duty-roster', icon: FiClock, emoji: '⏱️', tone: 'orange', desc: 'Weekly shift schedule, lab assignments and hall duties.' },
  { key: 'transport-duty', label: 'Transport Duty', path: '/staff-portal/transport-duty', icon: FiClock, emoji: '🚌', tone: 'blue', desc: 'Assigned bus route, stops, daily trips and student boarding attendance.' },
  { key: 'tasks', label: 'My Tasks', path: '/staff-portal/tasks', icon: FiClipboard, emoji: '✅', tone: 'cyan', desc: 'Operational tasks, lab maintenance and equipment servicing.' },
  { key: 'notices', label: 'Notices', path: '/staff-portal/notices', icon: FiBell, tone: 'gold', desc: 'Official administrative circulars, drills and department memos.' },
  { key: 'meetings-events', label: 'Meetings and Events', path: '/staff-portal/meetings-events', icon: FiUsers, emoji: '👥', tone: 'teal', desc: 'Staff meetings, safety workshops and campus activities.' },
  { key: 'documents', label: 'My Documents', path: '/staff-portal/documents', icon: FiFolder, emoji: '📁', tone: 'blue', desc: 'Appointment letters, service registers, payslips and circulars.' },
]

const accountantSidebarIcons = {
  dashboard: LayoutDashboard,
  'my-profile': UserRound,
  'student-accounts': GraduationCap,
  expenses: Wallet,
  reconciliation: Landmark,
  cashbook: Landmark,
  'tax-compliance': ShieldCheck,
  'financial-statements': ChartNoAxesCombined,
  'fee-reports': FileSearch,
  'attendance-leave': CalendarCheck,
  'staff-accounts': Users,
  payroll: IndianRupee,
  'staff-claims': BriefcaseBusiness,
}
const accountantSidebarIllustrations = {
  dashboard: accountantDashboardIcon,
  'student-accounts': accountantStudentAccountsIcon,
  'staff-accounts': accountantStaffAccountsIcon,
  expenses: accountantExpensesIcon,
  cashbook: accountantCashbookIcon,
  reconciliation: accountantReconciliationIcon,
  'tax-compliance': accountantTaxComplianceIcon,
  'financial-statements': accountantFinancialStatementsIcon,
  'fee-reports': accountantFeeReportsIcon,
  'attendance-leave': accountantAttendanceLeaveIcon,
}
const accountantSidebarOrder = [
  'dashboard', 'student-accounts', 'staff-accounts', 'expenses', 'cashbook',
  'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports', 'attendance-leave',
]
const accountantSidebarLabels = {
  'student-accounts': 'Student Accounts',
  'staff-accounts': 'Staff Accounts',
  expenses: 'Expenses',
  cashbook: 'Cashbook',
  reconciliation: 'Reconciliation',
  'tax-compliance': 'Tax Compliance',
  'fee-reports': 'Reports & Audit',
  'attendance-leave': 'Attendance & Leave',
}
const accountantStudentScreens = new Set(['dashboard', 'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-structures', 'payment-plans', 'scholarships', 'refunds'])
const accountantStaffScreens = new Set(['staff-accounts', 'payroll', 'staff-claims'])
const labNavigationIconModules = {
  dashboard: 'workspace_dashboard',
  'my-payroll': 'faculty_payroll',
  'attendance-leave': 'workspace_attendance',
  'duty-roster': 'timetable',
  'transport-duty': 'transport',
  'my-laboratories': 'workspace_academic_structure',
  'maintenance-requests': 'settings',
  'stock-management': 'administration',
  'practical-support': 'examinations',
  'laboratory-operations': 'workspace_administration',
  notices: 'workspace_administration',
}

const placementNavigationIconModules = {
  'placement-dashboard': 'placement',
  'placement-drives': 'faculty_attendance',
  'placement-training-resources': 'placement',
  'placement-companies': 'campus',
  'placement-applications': 'student_admissions',
  'placement-interviews': 'timetable',
  'placement-offers': 'workspace_student_fees',
  'placement-reports': 'results',
  'placement-inventory': 'inventory',
  'my-profile': 'faculty_directory',
  'my-attendance': 'faculty_attendance',
  leave: 'faculty_leaves',
  'meetings-events': 'meetings_events',
}
const placementSidebarIcons = {
  'placement-dashboard': placementDashboardIcon,
  'placement-drives': placementRecruitmentDrivesIcon,
  'placement-training-resources': placementTrainingResourcesIcon,
  'placement-companies': placementPartnerCompaniesIcon,
  'placement-applications': placementStudentApplicationsIcon,
  'placement-interviews': placementInterviewScheduleIcon,
  'placement-offers': placementOffersSelectionsIcon,
  'placement-reports': placementReportsIcon,
}
const labSidebarImageIcons = {
  'equipment-inventory': labEquipmentInventoryIcon,
  'maintenance-requests': labMaintenanceRequestsIcon,
  'safety-inspection': labSafetyInspectionIcon,
  'laboratory-operations': labSafetyInspectionIcon,
}

export const LAB_ASSISTANT_NAVIGATION = [
  { ...STAFF_NAVIGATION[0], group: 'Main menu', iconEmoji: '\u{1F4CA}' },
  { ...STAFF_NAVIGATION[2], key: 'attendance-leave', label: 'Attendance & Leave',
    path: '/staff-portal/attendance-leave', desc: 'Review your attendance, balances and leave requests.', iconEmoji: '\u2705', group: 'My workday' },
  { ...STAFF_NAVIGATION[4], group: 'My workday', iconEmoji: '\u{1F559}' },
  { key: 'my-payroll', label: 'My Payroll & Payslips', path: '/staff-portal/my-payroll', icon: IndianRupee, iconEmoji: '\u{1F4B0}', tone: 'purple', desc: 'View your salary records and released payslips.', group: 'My workday', permissionKey: 'my-payroll' },
  { key: 'my-laboratories', label: 'My Laboratories', path: '/staff-portal/my-laboratories', icon: FiGrid, iconEmoji: '\u{1F9EA}', tone: 'teal', desc: 'Assigned laboratory rooms and availability.', group: 'My Laboratories' },
  { key: 'lab-timetable', label: 'Lab Timetable', path: '/staff-portal/lab-timetable', icon: FiCalendar, iconEmoji: '\u{1F5D3}\uFE0F', tone: 'blue', desc: 'Practical schedule for assigned laboratories.', group: 'My Laboratories', sidebarHidden: true },
  { key: 'equipment-inventory', label: 'Equipment & Inventory', path: '/staff-portal/equipment-inventory', icon: FiTool, iconEmoji: '\u{1F6E0}\uFE0F', tone: 'orange', desc: 'Equipment register and availability.', group: 'Laboratory operations', dropdownGroup: 'Inventory' },
  { key: 'maintenance-requests', label: 'Maintenance Requests', path: '/staff-portal/maintenance-requests', icon: FiTool, iconEmoji: '\u{1F527}', tone: 'pink', desc: 'Report and track equipment maintenance.', group: 'Laboratory operations', dropdownGroup: 'Inventory' },
  { key: 'stock-management', label: 'Stock Management', path: '/staff-portal/stock-management', icon: FiPackage, iconEmoji: '\u{1F4E6}', tone: 'gold', desc: 'Consumables, stock levels and requests.', group: 'Laboratory operations', dropdownGroup: 'Inventory' },
  { key: 'laboratory-operations', label: 'Laboratory Operations', path: '/staff-portal/laboratory-operations', icon: FiTool, iconEmoji: '\u{1F9EA}', tone: 'green', desc: 'Prepare practical sessions and complete laboratory safety inspections.', group: 'Laboratory operations' },
  { ...STAFF_NAVIGATION.find(item => item.key === 'notices'), label: 'Notices & Alerts', iconEmoji: '\u{1F4E3}', group: 'Resources' },
]

export default function StaffPortalLayout({ children, currentScreen = 'dashboard', title = 'Dashboard', subtitle, navigation = STAFF_NAVIGATION, roleLabelOverride = '', hideSidebarProfile = false, flatNavigation = false, accountantAssigned, hideAccountantModeSwitch = false }) {
  const labAssistantWorkspace = navigation.some(item => item.iconEmoji) && !navigation.some(item => item.key === 'my-profile')
  const placementCoordinatorWorkspace = navigation.some(item => item.key.startsWith('placement-')) ||
    roleLabelOverride.toLowerCase().includes('placement coordinator')
  const hostelHeadWorkspace = roleLabelOverride === 'Hostel Management Head' || navigation.some(item => item.key.startsWith('hostel-'))
  const hodWorkspace = roleLabelOverride === 'Head of Department' || navigation.some(item => item.key.startsWith('hod-'))
  const authStorage = getAuthStorage()
  const sidebarDesignation = authStorage?.getItem('btech-user-designation')?.trim() || (placementCoordinatorWorkspace ? 'Placement Coordinator' : getUserRoleDisplayName())
  const [collegeInfo, setCollegeInfo] = useState({ collegeName: '', collegeLogo: '' })
  const roleDisplayName = placementCoordinatorWorkspace ? 'Placement Coordinator' : getUserRoleDisplayName()
  const accountantWorkspace = accountantAssigned ?? /accountant|accounts/i.test(`${sidebarDesignation} ${roleDisplayName}`)
  const location = useLocation()
  const navigate = useNavigate()
  const routeScreen = location.pathname.split('/').filter(Boolean)[1] || 'dashboard'
  const routeAccountantSection = accountantStaffScreens.has(routeScreen) ? 'staff' : accountantStudentScreens.has(routeScreen) ? 'student' : null
  const [accountantSection, setAccountantSection] = useState(() => {
    if (routeAccountantSection) return routeAccountantSection
    try { return localStorage.getItem('pirnav-accountant-section') === 'staff' ? 'staff' : 'student' } catch { return 'student' }
  })
  const userName = authStorage?.getItem('btech-user-name')?.trim() || 'Staff'
  const sidebarName = userName.toLocaleLowerCase() === 'ravikumar kalyanam' ? 'Ravikumar kalyanam' : userName
  const sidebarInitial = sidebarName.charAt(0).toUpperCase()
  const profileNavigation = navigation.find(item => ['my-profile', 'profile'].includes(item.key) && item.path)
  const profilePath = profileNavigation?.path || '/staff-portal/my-profile'
  const hasProfileRoute = Boolean(profileNavigation)
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pirnav-sidebar-collapsed') === 'true')
  const [query, setQuery] = useState('')
  const [expandedSections, setExpandedSections] = useState({})
  const [expandedExamGroups, setExpandedExamGroups] = useState({})
  const [sidebarDropdowns, setSidebarDropdowns] = useState({})
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [isTransportStaff, setIsTransportStaff] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    let active = true
    if (!navigation.some(item => item.key === 'transport-duty')) return () => { active = false }
    transportApi.getStaffDuty()
      .then(res => { if (active) setIsTransportStaff(Boolean(res?.isTransportStaff)) })
      .catch(() => { if (active) setIsTransportStaff(false) })
    return () => { active = false }
  }, [navigation])

  useEffect(() => {
    if (!accountantWorkspace || !routeAccountantSection) return
    setAccountantSection(routeAccountantSection)
    try { localStorage.setItem('pirnav-accountant-section', routeAccountantSection) } catch { /* Keep navigation working when storage is unavailable. */ }
  }, [accountantWorkspace, routeAccountantSection])

  useEffect(() => {
    if (accountantWorkspace) return undefined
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
  }, [accountantWorkspace])
  const collegeName = collegeInfo.collegeName || (accountantWorkspace ? 'Pirnav Engineering College' : '')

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

  const sidebarNavigation = (labAssistantWorkspace
    ? navigation.filter(item => !item.sidebarHidden)
    : accountantWorkspace
      ? accountantSidebarOrder.map(key => navigation.find(item => item.key === key)).filter(Boolean)
      : navigation.filter(item => item.key !== 'my-profile' && item.key !== 'notices'))
    .filter(item => item.key !== 'transport-duty' || isTransportStaff || routeScreen === 'transport-duty')
  const filteredModules = query.trim()
    ? sidebarNavigation.filter(item =>
        item.label.toLowerCase().includes(query.trim().toLowerCase()) ||
        item.desc.toLowerCase().includes(query.trim().toLowerCase())
      )
    : []
  const rawSidebarSections = flatNavigation || accountantWorkspace
    ? [{ title: '', items: sidebarNavigation }]
    : sidebarNavigation.reduce((sections, item) => {
    const title = item.section || 'MY WORKSPACE'
    const current = sections[sections.length - 1]
    if (!current || current.title !== title) sections.push({ title, items: [item] })
    else current.items.push(item)
    return sections
  }, [])
  const examinationTitles = new Set([
    'EXAMINATION WORKSPACES',
  ])
  const examinationSections = rawSidebarSections.filter(section => examinationTitles.has(section.title))
  const sidebarSections = []
  let examinationInserted = false
  for (const section of rawSidebarSections) {
    if (examinationTitles.has(section.title)) {
      if (!examinationInserted) {
        sidebarSections.push({ title: 'Examination Management', items: examinationSections.flatMap(item => item.items) })
        examinationInserted = true
      }
    } else {
      sidebarSections.push(section)
    }
  }
  const activeSectionTitle = sidebarSections.find(section =>
    section.items.some(item => item.key === currentScreen)
  )?.title

  const closeMenu = () => {
    menuRef.current?.removeAttribute('open')
  }

  return (
    <StaffCollegeContext.Provider value={collegeInfo}>
    <StaffFinanceModeContext.Provider value={accountantSection}>
    <div className={`dashboard-layout portal-shell staff-portal-shell ${hostelHeadWorkspace ? 'hostel-head-shell' : ''} ${hodWorkspace ? 'staff-portal-shell--hod' : ''} ${labAssistantWorkspace ? 'lab-assistant-shell' : ''} ${flatNavigation ? 'staff-portal-flat-navigation' : ''} ${hideSidebarProfile ? 'staff-portal-hide-sidebar-profile' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Mobile Backdrop Scrim */}
      <button
        type="button"
        className={`sidebar-scrim ${open ? 'is-visible' : ''}`}
        onClick={() => setOpen(false)}
        aria-label="Close navigation"
        tabIndex={open ? 0 : -1}
      />

      {/* Left Navy Sidebar */}
      <aside className={`sidebar ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''} ${accountantWorkspace ? 'accountant-sidebar' : ''}`} aria-label="Staff Portal navigation">
        <div className="sidebar-brand">
          <span className="sidebar-brand__mark" aria-hidden="true" title={collegeName || 'Pirnav Engineering College'}>
            {accountantWorkspace
              ? <img src={pirnavLogo} alt="" />
              : collegeInfo.collegeLogo
                ? <img src={collegeInfo.collegeLogo} alt="" onError={() => setCollegeInfo(current => ({ ...current, collegeLogo: '' }))} />
                : placementCoordinatorWorkspace
                  ? <span className="sidebar-brand__college-initial">{(collegeName.trim().charAt(0) || 'C').toUpperCase()}</span>
                  : <FiBookOpen />}
          </span>
          <div className="sidebar-brand__copy">
            <strong title={collegeName || 'Pirnav Engineering College'}>{collegeName || (accountantWorkspace ? 'Pirnav Engineering College' : '')}</strong>
            <span className="sidebar-brand__subtitle">{hostelHeadWorkspace ? 'Hostel Management' : placementCoordinatorWorkspace ? 'Placement Coordinator' : labAssistantWorkspace ? 'Laboratory Operations' : 'Staff Portal'}</span>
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

        <nav className={`sidebar-navigation${labAssistantWorkspace ? ' lab-assistant-navigation' : ''}`} aria-label={labAssistantWorkspace ? 'Laboratory operations navigation' : 'Staff workspace navigation'}>
          {hostelHeadWorkspace ? sidebarSections.map((section, sectionIndex) => {
            const isOverview = section.title === 'OVERVIEW'
            const isOpen = isOverview || (expandedSections[section.title] ?? (activeSectionTitle === section.title || sectionIndex <= 2))
            return (
              <div className="hostel-nav-group" key={`hostel-${section.title}-${sectionIndex}`}>
                {!isOverview && (
                  <button
                    type="button"
                    className="hostel-nav-toggle"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedSections(prev => ({ ...prev, [section.title]: !isOpen }))}
                  >
                    <span>{section.title}</span>
                    <FiChevronDown size={13} aria-hidden="true" />
                  </button>
                )}
                <div className="hostel-nav-items" hidden={!isOpen}>
                  {section.items.map(item => {
                    const Icon = item.icon
                    const isMatch = currentScreen === item.key
                    return (
                      <NavLink
                        key={item.key}
                        to={item.path}
                        onClick={() => { setOpen(false); setQuery('') }}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) => `sidebar-link sidebar-link--${item.tone} ${isActive || isMatch ? 'active' : ''}`}
                      >
                        <span className={`hostel-nav-icon hostel-nav-icon--${item.tone || 'blue'}`} aria-hidden="true">
                          {Icon && <Icon size={14} />}
                        </span>
                        <span>{item.label}</span>
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            )
          }) : labAssistantWorkspace ? <>
            <p className="sidebar-section-label">MY WORKSPACE</p>
            {sidebarNavigation.map(item => {
              if (item.dropdownGroup) {
                const dropdownItems = sidebarNavigation.filter(entry => entry.dropdownGroup === item.dropdownGroup)
                if (item.key !== dropdownItems[0]?.key) return null
                const isCurrentGroup = dropdownItems.some(entry => entry.key === currentScreen)
                const expanded = sidebarDropdowns[item.dropdownGroup] ?? isCurrentGroup
                const groupId = `lab-sidebar-${item.dropdownGroup.toLowerCase()}`
                return <div className="lab-sidebar-dropdown" key={groupId}>
                  <button
                    type="button"
                    className={`lab-sidebar-dropdown__toggle${isCurrentGroup ? ' is-current' : ''}`}
                    aria-expanded={expanded}
                    aria-controls={`${groupId}-links`}
                    onClick={() => setSidebarDropdowns(previous => ({ ...previous, [item.dropdownGroup]: !expanded }))}
                  >
                    <img className="reference-nav-icon staff-sidebar-image-icon staff-sidebar-image-icon--inventory" src={labEquipmentInventoryIcon} alt="" />
                    <span>{item.dropdownGroup}</span>
                    <FiChevronDown className="lab-sidebar-dropdown__chevron" aria-hidden="true" />
                  </button>
                  <div className="lab-sidebar-dropdown__links" id={`${groupId}-links`} hidden={!expanded}>
                    {dropdownItems.map(entry => <NavLink
                      key={entry.key}
                      to={entry.path}
                      onClick={() => { setOpen(false); setQuery('') }}
                      title={collapsed ? entry.label : undefined}
                      className={({ isActive }) => `sidebar-link sidebar-link--${entry.tone} ${isActive || currentScreen === entry.key ? 'active' : ''}`}
                    >
                      {labSidebarImageIcons[entry.key]
                        ? <img className={`reference-nav-icon staff-sidebar-image-icon staff-sidebar-image-icon--${entry.key}`} src={labSidebarImageIcons[entry.key]} alt="" />
                        : <NavigationIcon moduleId={labNavigationIconModules[entry.key]} />}
                      <span>{entry.label}</span>
                    </NavLink>)}
                  </div>
                </div>
              }
              return <NavLink
                key={item.key}
                to={item.path}
                onClick={() => { setOpen(false); setQuery('') }}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) => `sidebar-link sidebar-link--${item.tone} ${isActive || currentScreen === item.key ? 'active' : ''}`}
              >
                {labSidebarImageIcons[item.key]
                  ? <img className={`reference-nav-icon staff-sidebar-image-icon staff-sidebar-image-icon--${item.key}`} src={labSidebarImageIcons[item.key]} alt="" />
                  : <NavigationIcon moduleId={labNavigationIconModules[item.key] || item.key} />}
                <span>{item.label}</span>
              </NavLink>
            })}
          </> : sidebarSections.map((section, sectionIndex) => {
            const isExpanded = expandedSections[section.title] ?? activeSectionTitle === section.title
            const isExamWorkspaceSection = section.title === 'Examination Management'
            const renderLink = item => {
              const Icon = item.icon
              const isMatch = currentScreen === item.key || (item.key === 'my-profile' && currentScreen === 'profile') || (item.key === 'my-attendance' && currentScreen === 'attendance')
              return <NavLink key={item.key} to={item.path} onClick={() => { setOpen(false); setQuery('') }} title={collapsed ? item.label : undefined} className={({ isActive }) => `sidebar-link sidebar-link--${item.tone} ${isActive || isMatch ? 'active' : ''}`}>
                {item.emoji ? <span className="sidebar-link__emoji" aria-hidden="true">{item.emoji}</span> : Icon && <Icon aria-hidden="true" />}
                <span>{item.label}</span>
              </NavLink>
            }
            if (flatNavigation || accountantWorkspace) return <div className="staff-flat-nav-list" key={`flat-${sectionIndex}`}>{section.items.map(item => {
              const Icon = accountantWorkspace ? accountantSidebarIcons[item.key] || item.icon : item.icon
              const label = accountantSidebarLabels[item.key] || item.label
              const navIcon = accountantWorkspace
                ? <img className="reference-nav-icon accountant-sidebar-illustration" src={accountantSidebarIllustrations[item.key]} alt="" aria-hidden="true" />
                : placementCoordinatorWorkspace
                ? placementSidebarIcons[item.key]
                  ? <img className="placement-sidebar-icon" src={placementSidebarIcons[item.key]} alt="" />
                  : <NavigationIcon moduleId={placementNavigationIconModules[item.key] || item.key} />
                : item.iconModule
                  ? <NavigationIcon moduleId={item.iconModule} icon={item.iconName} />
                  : <Icon aria-hidden="true" />
              return <NavLink key={item.key} to={item.path} onClick={() => { setOpen(false); setQuery('') }} title={collapsed ? label : undefined} className={({ isActive }) => `sidebar-link sidebar-link--${item.tone} ${accountantWorkspace ? `sidebar-link--accountant-${item.key}` : ''} ${isActive || currentScreen === item.key ? 'active' : ''}`}>{navIcon}<span>{label}</span></NavLink>
            })}</div>
            return (
            <section
              className={`sidebar-section ${activeSectionTitle === section.title ? 'is-active' : ''}`}
              key={`${section.title}-${sectionIndex}`}
            >
              {!isExamWorkspaceSection && <button
                type="button"
                className="sidebar-section-toggle"
                aria-expanded={isExpanded}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${section.title}`}
                title={collapsed ? section.title : undefined}
                onClick={() => setExpandedSections(previous => ({ ...previous, [section.title]: !isExpanded }))}
              >
                <FiBookOpen className="sidebar-section-toggle__icon" aria-hidden="true" />
                <span className="sidebar-section-toggle__label">{section.title}</span>
                <FiChevronDown className="sidebar-section-toggle__chevron" aria-hidden="true" />
              </button>}
              <div className={`sidebar-section-items ${isExpanded || isExamWorkspaceSection ? 'is-expanded' : ''} ${isExamWorkspaceSection ? 'sidebar-section-items--exam-workspaces' : ''}`} aria-hidden={!isExpanded && !isExamWorkspaceSection}>
                {section.items.map(renderLink)}
              </div>
            </section>
            )
          })}
        </nav>
        {!hideSidebarProfile && <div className={`staff-sidebar-user${labAssistantWorkspace ? ' staff-sidebar-user--lab' : ''}`}>
          {labAssistantWorkspace ? <div className="staff-sidebar-user__profile staff-sidebar-lab-card" title={collapsed ? `${sidebarName} · ${sidebarDesignation || 'Staff'}` : undefined}>
            <span className="staff-sidebar-user__avatar" aria-hidden="true">{sidebarInitial}</span>
            <span className="staff-sidebar-user__details"><strong>{sidebarName}</strong><small>{sidebarDesignation || 'Staff'}</small></span>
          </div> : hasProfileRoute ? <Link className="staff-sidebar-user__profile" to={profilePath} onClick={() => setOpen(false)} title={collapsed ? `${sidebarName} · ${sidebarDesignation}` : undefined}>
            <span className="staff-sidebar-user__avatar" aria-hidden="true">{sidebarInitial}</span>
            <span className="staff-sidebar-user__details"><strong>{sidebarName}</strong><small>{sidebarDesignation || 'Staff'}</small></span>
            <FiChevronRight className="staff-sidebar-user__arrow" aria-hidden="true" />
          </Link> : <div className="staff-sidebar-user__profile" title={collapsed ? `${sidebarName} · ${sidebarDesignation || 'Staff'}` : undefined}>
            <span className="staff-sidebar-user__avatar" aria-hidden="true">{sidebarInitial}</span>
            <span className="staff-sidebar-user__details"><strong>{sidebarName}</strong><small>{sidebarDesignation || 'Staff'}</small></span>
          </div>}
        </div>}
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
              placeholder="e.g. Search financial modules"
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
                      onClick={() => {
                        setQuery('')
                      }}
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
              <HeaderNotifications />

              {/* Dark-mode toggle */}
              <ThemeColorPicker />

              {/* Signed-in staff account */}
              <details className="account-menu faculty-account-menu" ref={menuRef}>
                <summary aria-label="Open staff account menu">
                  <span className="account-avatar faculty-account-avatar">
                    <FiUser aria-hidden="true" />
                  </span>
                  <span className="faculty-account-identity">
                    <strong title={sidebarName}>{sidebarName}</strong>
                    <small>{roleLabelOverride || roleDisplayName || 'Non-Teaching Staff'}</small>
                  </span>
                  <FiChevronDown className="faculty-account-chevron" aria-hidden="true" />
                </summary>
                <div className="account-menu__panel faculty-account-panel">
                  <Link to={profilePath} onClick={closeMenu}>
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

          <ModulePageTransition routeKey={location.pathname}>{children}</ModulePageTransition>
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
        <FacultySignOutDialog
          onClose={() => setLogoutOpen(false)}
          onConfirm={() => {
            setLogoutOpen(false)
            signOut()
            navigate('/login', { replace: true })
          }}
        />
      )}
    </div>
    </StaffFinanceModeContext.Provider>
    </StaffCollegeContext.Provider>
  )
}
