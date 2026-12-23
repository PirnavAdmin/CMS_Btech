import ThemeColorPicker from '../../components/ThemeColorPicker'
import { getAuthStorage, getUserCollegeId, getUserRoleDisplayName } from '../../auth/auth.js'
import { profileApi } from '../../api/apiEndpoints.js'
import { fetchCollegeLogo, getCollegeLogoUrl, isBackendCollegeLogo } from '../../auth/collegeApi.js'
import { createContext, Fragment, useContext, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { FiBell, FiBookOpen, FiBriefcase, FiCalendar, FiCheckCircle, FiCheckSquare, FiChevronDown, FiChevronLeft, FiChevronRight, FiClock, FiFileText, FiGrid, FiLock, FiLogOut, FiMenu, FiSearch, FiUser, FiUsers, FiX, FiTool, FiPackage, FiShield, FiPieChart, FiDollarSign, FiLayers, FiAward, FiCreditCard, FiRefreshCw } from 'react-icons/fi'
import { BookOpen, BriefcaseBusiness, CalendarCheck, CalendarDays, ChartNoAxesCombined, Clock3, FileSearch, FileText, GraduationCap, IndianRupee, Landmark, LayoutDashboard, ReceiptText, ShieldCheck, UserRound, Users, Wallet } from 'lucide-react'
import labEquipmentInventoryIcon from '../../assets/lab-equipment-inventory-icon.png'
import labSafetyInspectionIcon from '../../assets/lab-safety-inspection-icon.png'
import labMaintenanceRequestsIcon from '../../assets/lab-maintenance-requests-icon.png'
import ModulePageTransition from '../../components/ModulePageTransition.jsx'
import '../../layouts/DashboardLayout.css'
import '../../layouts/AccountMenu.css'
import '../../components/Sidebar.css'
import '../../styles/portals.css'
import '../../styles/portalAdmin.css'
import '../../components/portals/FacultyNavbarActions.css'
import './staff-portal.css'
import { useAcademic } from '../../context/AcademicContext.jsx'
import NavigationIcon from '../../config/NavigationIcon.jsx'

const pirnavLogo = `${import.meta.env.BASE_URL}pirnav.png`
const StaffCollegeContext = createContext({ collegeName: '', collegeLogo: '' })
export const useStaffCollegeInfo = () => useContext(StaffCollegeContext)
const StaffFinanceModeContext = createContext('student')
export const useStaffFinanceMode = () => useContext(StaffFinanceModeContext)

export const STAFF_NAVIGATION = [
  { key: 'dashboard', label: 'Dashboard', path: '/staff-portal/dashboard', icon: FiGrid, tone: 'blue', desc: 'Daily finance operations, collections and alerts.' },
  { key: 'my-profile', label: 'My Profile', path: '/staff-portal/my-profile', icon: FiUser, tone: 'purple', desc: 'Employment details, personal information and contact settings.' },
  { key: 'my-attendance', label: 'My Attendance', path: '/staff-portal/my-attendance', icon: FiCheckSquare, tone: 'green', desc: 'Punch-in records, monthly calendar and attendance trends.' },
  { key: 'leave', label: 'Leave Management', path: '/staff-portal/leave', icon: FiCalendar, tone: 'pink', desc: 'Apply for leave, check balances and track leave history.' },
  { key: 'duty-roster', label: 'Duty Roster', path: '/staff-portal/duty-roster', icon: FiClock, tone: 'orange', desc: 'Weekly shift schedule, lab assignments and hall duties.' },
  { key: 'tasks', label: 'My Tasks', path: '/staff-portal/tasks', icon: FiCheckCircle, tone: 'cyan', desc: 'Operational tasks, lab maintenance and equipment servicing.' },
  { key: 'notices', label: 'Announcements', path: '/staff-portal/notices', icon: FiBell, tone: 'gold', desc: 'Official administrative circulars, drills and department memos.' },
  { key: 'meetings-events', label: 'Campus Calendar', path: '/staff-portal/meetings-events', icon: FiUsers, tone: 'teal', desc: 'Staff meetings, safety workshops and campus activities.' },
  { key: 'documents', label: 'Documents', path: '/staff-portal/documents', icon: FiFileText, tone: 'blue', desc: 'Appointment letters, service registers, payslips and circulars.' },
  { key: 'my-payroll', label: 'My Payroll & Payslips', path: '/staff-portal/my-payroll', icon: ReceiptText, tone: 'teal', desc: 'View your own payroll summaries, payment history and payslips.', group: 'My Employment' },
  { key: 'student-accounts', label: 'Student Accounts', path: '/staff-portal/student-accounts', icon: FiUsers, tone: 'teal', desc: 'Review student fee balances, programs and account activity.' },
  { key: 'staff-accounts', label: 'Staff Accounts', path: '/staff-portal/staff-accounts', icon: FiUsers, tone: 'teal', desc: 'Review staff salary, deductions, advances and reimbursements.' },
  { key: 'fee-collection', label: 'Fee Collection', path: '/staff-portal/fee-collection', icon: IndianRupee, tone: 'teal', desc: 'Record a demonstration payment and issue a local sample receipt.' },
  { key: 'pending-fees', label: 'Pending Fees', path: '/staff-portal/pending-fees', icon: Clock3, tone: 'teal', desc: 'Review outstanding and overdue student fee balances.' },
  { key: 'payment-receipts', label: 'Payment Receipts', path: '/staff-portal/payment-receipts', icon: ReceiptText, tone: 'teal', desc: 'Search, view and print local demonstration receipts.' },
  { key: 'student-ledger', label: 'Student Ledger', path: '/staff-portal/student-ledger', icon: FiBookOpen, tone: 'teal', desc: 'Review a student’s fee activity and balance.' },
  { key: 'fee-structures', label: 'Fee Structures', path: '/staff-portal/fee-structures', icon: FiLayers, tone: 'teal', desc: 'Review sample program fee plans and installments.' },
  { key: 'scholarships', label: 'Scholarships & Concessions', path: '/staff-portal/scholarships', icon: FiAward, tone: 'teal', desc: 'Track sample scholarship and concession decisions.' },
  { key: 'expenses', label: 'Expenses & Payables', path: '/staff-portal/expenses', icon: FiCreditCard, tone: 'teal', desc: 'Track local sample expense vouchers and payable status.' },
  { key: 'payroll', label: 'Payroll Register', path: '/staff-portal/payroll', icon: FiDollarSign, tone: 'teal', desc: 'Review illustrative monthly salary, deductions and disbursement status.' },
  { key: 'budgets', label: 'Budgets & Funds', path: '/staff-portal/budgets', icon: FiDollarSign, tone: 'teal', desc: 'Review sample annual allocations and utilization.' },
  { key: 'funds-grants', label: 'Grants & Project Funds', path: '/staff-portal/funds-grants', icon: FiDollarSign, tone: 'teal', desc: 'Maintain grant-wise balances, advances, interest and utilization certificate deadlines.' },
  { key: 'cashbook', label: 'Cash Book & Deposits', path: '/staff-portal/cashbook', icon: FiBookOpen, tone: 'teal', desc: 'Review daily cash and bank book entries and fixed deposit maturities.' },
  { key: 'reconciliation', label: 'Bank Reconciliation', path: '/staff-portal/reconciliation', icon: FiRefreshCw, tone: 'teal', desc: 'Match sample bank entries against demonstration receipts.' },
  { key: 'tax-compliance', label: 'Tax & Compliance', path: '/staff-portal/tax-compliance', icon: FiShield, tone: 'teal', desc: 'Track illustrative GST, TDS and institutional statutory review dates.' },
  { key: 'financial-statements', label: 'Financial Statements', path: '/staff-portal/financial-statements', icon: FiPieChart, tone: 'teal', desc: 'Review illustrative income and expenditure, balance sheet and cash flow statements.' },
  { key: 'vendors', label: 'Vendor Register', path: '/staff-portal/vendors', icon: FiBriefcase, tone: 'teal', desc: 'Review supplier records and payment terms.' },
  { key: 'staff-claims', label: 'Staff Claims & Advances', path: '/staff-portal/staff-claims', icon: FiCreditCard, tone: 'teal', desc: 'Review sample staff reimbursements and advance settlements.' },
  { key: 'general-ledger', label: 'General Ledger', path: '/staff-portal/general-ledger', icon: FiBookOpen, tone: 'teal', desc: 'Review sample journal entries and account balances.' },
  { key: 'tax-compliance', label: 'Tax & Compliance', path: '/staff-portal/tax-compliance', icon: FiShield, tone: 'teal', desc: 'Track illustrative statutory and internal finance dates.' },
  { key: 'asset-register', label: 'Fixed Asset Register', path: '/staff-portal/asset-register', icon: FiPackage, tone: 'teal', desc: 'Review the sample institutional asset register.' },
  { key: 'fee-reports', label: 'Reports & Audit', path: '/staff-portal/fee-reports', icon: FiPieChart, tone: 'teal', desc: 'Explore fee summaries, reports and local activity history.' },
  { key: 'attendance-leave', label: 'Attendance & Leave', path: '/staff-portal/attendance-leave', icon: FiCalendar, tone: 'green', desc: 'Review attendance, balances and staff leave requests.' },
  { key: 'exam-management', label: 'Examination Operations', path: '/staff-portal/exam-management', icon: FiBookOpen, tone: 'blue', section: 'EXAMINATION OPERATIONS', desc: 'Manage examination cycles, schedules, halls and seating.' },
]

const accountantSidebarIcons = {
  dashboard: LayoutDashboard,
  'my-profile': UserRound,
  'student-accounts': GraduationCap,
  expenses: Wallet,
  'funds-grants': Landmark,
  cashbook: Landmark,
  'tax-compliance': ShieldCheck,
  'financial-statements': ChartNoAxesCombined,
  'fee-reports': FileSearch,
  'attendance-leave': CalendarCheck,
  'staff-accounts': Users,
  payroll: IndianRupee,
  'staff-claims': BriefcaseBusiness,
}
const accountantSidebarOrder = [
  'dashboard', 'student-accounts', 'staff-accounts', 'expenses', 'cashbook',
  'tax-compliance', 'financial-statements', 'fee-reports', 'attendance-leave',
]
const accountantStudentScreens = new Set([
  'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger',
  'fee-structures', 'payment-plans', 'scholarships', 'refunds',
])
const labNavigationIconModules = {
  dashboard: 'workspace_dashboard',
  'my-payroll': 'faculty_payroll',
  'attendance-leave': 'workspace_attendance',
  'duty-roster': 'timetable',
  'my-laboratories': 'workspace_academic_structure',
  'maintenance-requests': 'settings',
  'stock-management': 'administration',
  'practical-support': 'examinations',
  notices: 'workspace_administration',
}
const labSidebarImageIcons = {
  'equipment-inventory': labEquipmentInventoryIcon,
  'maintenance-requests': labMaintenanceRequestsIcon,
  'safety-inspection': labSafetyInspectionIcon,
  'laboratory-operations': labSafetyInspectionIcon,
}
const accountantStaffScreens = new Set(['staff-accounts', 'payroll', 'staff-claims'])

export const LAB_ASSISTANT_NAVIGATION = [
  { ...STAFF_NAVIGATION[0], group: 'Main menu', iconEmoji: '\u{1F4CA}' },
  { ...STAFF_NAVIGATION[2], key: 'attendance-leave', label: 'Attendance & Leave',
    path: '/staff-portal/attendance-leave', desc: 'Review your attendance, balances and leave requests.', iconEmoji: '\u2705', group: 'My workday' },
  { ...STAFF_NAVIGATION[4], group: 'My workday', iconEmoji: '\u{1F559}' },
  { key: 'my-laboratories', label: 'My Laboratories', path: '/staff-portal/my-laboratories', icon: FiGrid, iconEmoji: '\u{1F9EA}', tone: 'teal', desc: 'Assigned laboratory rooms and availability.', group: 'My Laboratories' },
  { key: 'lab-timetable', label: 'Lab Timetable', path: '/staff-portal/lab-timetable', icon: FiCalendar, iconEmoji: '\u{1F5D3}\uFE0F', tone: 'blue', desc: 'Practical schedule for assigned laboratories.', group: 'My Laboratories', sidebarHidden: true },
  { key: 'equipment-inventory', label: 'Equipment & Inventory', path: '/staff-portal/equipment-inventory', icon: FiTool, iconEmoji: '\u{1F6E0}\uFE0F', tone: 'orange', desc: 'Equipment register and availability.', group: 'Laboratory operations', dropdownGroup: 'Inventory' },
  { key: 'maintenance-requests', label: 'Maintenance Requests', path: '/staff-portal/maintenance-requests', icon: FiTool, iconEmoji: '\u{1F527}', tone: 'pink', desc: 'Report and track equipment maintenance.', group: 'Laboratory operations', dropdownGroup: 'Inventory' },
  { key: 'stock-management', label: 'Stock Management', path: '/staff-portal/stock-management', icon: FiPackage, iconEmoji: '\u{1F4E6}', tone: 'gold', desc: 'Consumables, stock levels and requests.', group: 'Laboratory operations', dropdownGroup: 'Inventory' },
  { key: 'laboratory-operations', label: 'Laboratory Operations', path: '/staff-portal/laboratory-operations', icon: FiTool, iconEmoji: '\u{1F9EA}', tone: 'green', desc: 'Prepare practical sessions and complete laboratory safety inspections.', group: 'Laboratory operations' },
  { ...STAFF_NAVIGATION.find(item => item.key === 'notices'), label: 'Notices & Alerts', iconEmoji: '\u{1F4E3}', group: 'Resources' },
]

export default function StaffPortalLayout({ children, currentScreen = 'dashboard', title = 'Dashboard', subtitle, navigation = STAFF_NAVIGATION }) {
  const labAssistantWorkspace = navigation.some(item => item.iconEmoji) && !navigation.some(item => item.key === 'my-profile')
  const authStorage = getAuthStorage()
  const sidebarDesignation = authStorage?.getItem('btech-user-designation')?.trim() || getUserRoleDisplayName()
  const [collegeInfo, setCollegeInfo] = useState({ collegeName: '', collegeLogo: '' })
  const roleDisplayName = getUserRoleDisplayName()
  const accountantWorkspace = /accountant|accounts/i.test(`${sidebarDesignation} ${roleDisplayName}`)
    || (navigation.some(item => item.key === 'student-accounts') && navigation.some(item => item.key === 'fee-reports'))
  const location = useLocation()
  const navigate = useNavigate()
  const routeScreen = location.pathname.split('/').filter(Boolean)[1] || 'dashboard'
  const routeAccountantSection = accountantStaffScreens.has(routeScreen)
    ? 'staff'
    : accountantStudentScreens.has(routeScreen) ? 'student' : null
  const [accountantSection, setAccountantSection] = useState(() => {
    if (routeAccountantSection) return routeAccountantSection
    try { return localStorage.getItem('pirnav-accountant-section') === 'staff' ? 'staff' : 'student' } catch { return 'student' }
  })
  const userName = authStorage?.getItem('btech-user-name')?.trim() || 'Staff'
  const sidebarName = userName
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pirnav-sidebar-collapsed') === 'true')
  const [query, setQuery] = useState('')
  const [sidebarQuery, setSidebarQuery] = useState('')
  const [sidebarDropdowns, setSidebarDropdowns] = useState({})
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const menuRef = useRef(null)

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

  const sidebarNavigation = labAssistantWorkspace
    ? navigation.filter(item => !item.sidebarHidden)
    : accountantWorkspace
      ? accountantSidebarOrder.map(key => navigation.find(item => item.key === key)).filter(Boolean)
      : navigation
  const filteredModules = query.trim()
    ? sidebarNavigation.filter(item =>
        item.label.toLowerCase().includes(query.trim().toLowerCase()) ||
        item.desc.toLowerCase().includes(query.trim().toLowerCase())
      )
    : []
  const matchesSidebarQuery = item => `${item.label} ${item.desc || ''}`.toLowerCase().includes(sidebarQuery.trim().toLowerCase())
  const filteredSidebarNavigation = sidebarQuery.trim()
    ? sidebarNavigation.filter(matchesSidebarQuery)
    : sidebarNavigation
  const hasProfileRoute = navigation.some(item => item.key === 'my-profile' && item.path === '/staff-portal/my-profile')
  const sidebarInitial = String(sidebarName || 'S').trim().charAt(0).toUpperCase()

  const closeMenu = () => {
    menuRef.current?.removeAttribute('open')
  }

  return (
    <StaffCollegeContext.Provider value={collegeInfo}>
    <StaffFinanceModeContext.Provider value={accountantSection}>
    <div className={`dashboard-layout portal-shell staff-portal-shell ${labAssistantWorkspace ? 'lab-assistant-shell' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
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
                : <FiBookOpen />}
          </span>
          <div className="sidebar-brand__copy">
            <strong title={collegeName || 'Pirnav Engineering College'}>{collegeName || (accountantWorkspace ? 'Pirnav Engineering College' : '')}</strong>
            <span className="sidebar-brand__subtitle">{labAssistantWorkspace ? 'Laboratory Operations' : 'Staff Portal'}</span>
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
          {!accountantWorkspace && !filteredSidebarNavigation.some(item => item.group) && <p className="sidebar-section-label">MY WORKSPACE</p>}
          {!accountantWorkspace && !labAssistantWorkspace && <label className="staff-sidebar-search">
            <FiSearch aria-hidden="true" />
            <input
              type="search"
              aria-label="Search workspace navigation"
              placeholder="Find a workspace..."
              value={sidebarQuery}
              onChange={event => setSidebarQuery(event.target.value)}
            />
            {sidebarQuery && <button type="button" onClick={() => setSidebarQuery('')} aria-label="Clear workspace search"><FiX /></button>}
          </label>}
          {filteredSidebarNavigation.map((item, index) => {
            const Icon = accountantWorkspace ? accountantSidebarIcons[item.key] || item.icon : item.icon
            const SidebarIcon = item.sidebarIcon
            if (labAssistantWorkspace && item.dropdownGroup) {
              const dropdownItems = filteredSidebarNavigation.filter(entry => entry.dropdownGroup === item.dropdownGroup)
              if (item.key !== dropdownItems[0]?.key) return null
              const currentGroupScreen = dropdownItems.some(entry => currentScreen === entry.key)
              const expanded = Boolean(sidebarQuery.trim()) || (sidebarDropdowns[item.dropdownGroup] ?? currentGroupScreen)
              const groupId = `lab-sidebar-${item.dropdownGroup.toLowerCase()}`
              return <div className="lab-sidebar-dropdown" key={groupId}>
                <button type="button" className={`lab-sidebar-dropdown__toggle${currentGroupScreen ? ' is-current' : ''}`} aria-expanded={expanded} aria-controls={`${groupId}-links`} onClick={() => setSidebarDropdowns(value => ({ ...value, [item.dropdownGroup]: !(value[item.dropdownGroup] ?? currentGroupScreen) }))}>
                  <img className="reference-nav-icon staff-sidebar-image-icon staff-sidebar-image-icon--inventory" src={labEquipmentInventoryIcon} alt="" /><span>{item.dropdownGroup}</span><FiChevronDown className="lab-sidebar-dropdown__chevron" aria-hidden="true" />
                </button>
                <div className="lab-sidebar-dropdown__links" id={`${groupId}-links`} hidden={!expanded}>
                  {dropdownItems.map(entry => {
                    return <NavLink key={entry.key} to={entry.path} onClick={() => { setOpen(false); setQuery(''); setSidebarQuery('') }} title={collapsed ? entry.label : undefined} className={({ isActive }) => `sidebar-link sidebar-link--${entry.tone} ${isActive || currentScreen === entry.key ? 'active' : ''}`}>
                      {labSidebarImageIcons[entry.key] ? <img className={`reference-nav-icon staff-sidebar-image-icon staff-sidebar-image-icon--${entry.key}`} src={labSidebarImageIcons[entry.key]} alt="" /> : <NavigationIcon moduleId={labNavigationIconModules[entry.key]} />}<span>{entry.label}</span>
                    </NavLink>
                  })}
                </div>
              </div>
            }
            return <Fragment key={item.key}>
              {!accountantWorkspace && !labAssistantWorkspace && item.group && (index === 0 || item.group !== filteredSidebarNavigation[index - 1]?.group) && <p className="sidebar-section-label staff-sidebar-group-label">{item.group}</p>}
              <NavLink
                to={item.path}
                onClick={() => {
                  setOpen(false)
                  setQuery('')
                  setSidebarQuery('')
                }}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) => {
                  const isMatch = isActive || currentScreen === (item.activeKey || item.key) || (item.key === 'my-profile' && currentScreen === 'profile') || (item.key === 'my-attendance' && currentScreen === 'attendance')
                  return `sidebar-link sidebar-link--${item.tone} ${item.key === 'laboratory-operations' ? 'lab-operations-link' : ''} ${accountantWorkspace ? `sidebar-link--accountant-${item.key}` : ''} ${isMatch ? 'active' : ''}`
                }}
              >
                {labAssistantWorkspace && SidebarIcon ? <span className={`reference-nav-icon staff-sidebar-icon staff-sidebar-icon--${item.tone} staff-sidebar-icon--${item.key}`}><SidebarIcon /></span> : labAssistantWorkspace && labSidebarImageIcons[item.key] ? <img className={`reference-nav-icon staff-sidebar-image-icon staff-sidebar-image-icon--${item.key}`} src={labSidebarImageIcons[item.key]} alt="" /> : labAssistantWorkspace ? <NavigationIcon moduleId={labNavigationIconModules[item.key]} /> : item.iconEmoji ? <span className="reference-nav-icon staff-sidebar-emoji" aria-hidden="true">{item.iconEmoji}</span> : <Icon aria-hidden="true" />}
                <span>{item.label}</span>
              </NavLink>
            </Fragment>
          })}
          {sidebarQuery.trim() && !filteredSidebarNavigation.length && <p className="staff-sidebar-search-empty">No matching workspace</p>}
        </nav>
        <div className={`staff-sidebar-user${labAssistantWorkspace ? ' staff-sidebar-user--lab' : ''}`}>
          {labAssistantWorkspace ? <div className="staff-sidebar-user__profile staff-sidebar-lab-card" title={collapsed ? `${sidebarName} · ${sidebarDesignation || 'Staff'}` : undefined}>
            <span className="staff-sidebar-user__avatar" aria-hidden="true">{sidebarInitial}</span>
            <span className="staff-sidebar-user__details"><strong>{sidebarName}</strong><small>{sidebarDesignation || 'Staff'}</small></span>
          </div> : hasProfileRoute ? <Link className="staff-sidebar-user__profile" to="/staff-portal/my-profile" onClick={() => setOpen(false)} title={collapsed ? `${sidebarName} · ${sidebarDesignation}` : undefined}>
            <span className="staff-sidebar-user__avatar" aria-hidden="true">{sidebarInitial}</span>
            <span className="staff-sidebar-user__details"><strong>{sidebarName}</strong><small>{sidebarDesignation || 'Staff'}</small></span>
            <FiChevronRight className="staff-sidebar-user__arrow" aria-hidden="true" />
          </Link> : <div className="staff-sidebar-user__profile" title={collapsed ? `${sidebarName} · ${sidebarDesignation || 'Staff'}` : undefined}>
            <span className="staff-sidebar-user__avatar" aria-hidden="true">{sidebarInitial}</span>
            <span className="staff-sidebar-user__details"><strong>{sidebarName}</strong><small>{sidebarDesignation || 'Staff'}</small></span>
          </div>}
        </div>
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
    </StaffFinanceModeContext.Provider>
    </StaffCollegeContext.Provider>
  )
}
