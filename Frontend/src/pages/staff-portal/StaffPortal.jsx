import { Navigate, useLocation, useParams } from 'react-router-dom'
import { FiInfo } from 'react-icons/fi'
import { isLibrarian } from '../../auth/auth.js'
import StaffPortalLayout, { STAFF_NAVIGATION } from './StaffPortalLayout.jsx'
import AccountantWorkspace from './AccountantWorkspace.jsx'
import AccountantAttendanceHub from './AccountantAttendanceHub.jsx'
import { accountantRights } from './accountantPermissions.js'
import StaffDashboard from './StaffDashboard.jsx'
import StaffProfile from './StaffProfile.jsx'
import StaffAttendance from './StaffAttendance.jsx'
import StaffLeave from './StaffLeave.jsx'
import StaffAttendanceLeave from './StaffAttendanceLeave.jsx'
import StaffDutyRoster from './StaffDutyRoster.jsx'
import StaffTasks from './StaffTasks.jsx'
import StaffNotices from './StaffNotices.jsx'
import StaffMeetings from './StaffMeetings.jsx'
import StaffDocuments from './StaffDocuments.jsx'
import StaffPayroll from './StaffPayroll.jsx'
import LibrarianPortal from '../librarian/LibrarianPortal.jsx'
import LabAssistantOperations from './LabAssistantOperations.jsx'
import { getStaffEmployeeIdentity, getStaffPortalNavigation, isAccountantStaff, isHodStaff, isLabStaff, isPlacementStaff } from './staffPortalConfig.js'
import HodWorkspace from './HodWorkspace.jsx'
import HodTeachingScreen, { HOD_TEACHING_KEYS } from './HodTeachingScreen.jsx'
import PlacementCoordinatorPortal from './PlacementCoordinatorPortal.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { isPortalPreview } from '../../auth/portalPreview.js'
import UnifiedExamManagement from '../examinations/UnifiedExamManagement.jsx'
import {
  ExamAttendanceScreen,
  ExamEvaluationScreen,
  ExamIncidentsScreen,
  ExamMonitoringScreen,
  ExamRegistrationScreen,
  ExamReportsScreen,
  ExamResultsScreen,
  ExamStaffDirectoryScreen,
  ExaminationDutyScheduleScreen,
  InvigilationAssignmentScreen,
  StudentExamRecordsScreen,
  SubjectCourseMappingScreen,
} from './ExaminationDedicatedScreens.jsx'
import ExaminationDashboard from './ExaminationDashboard.jsx'
import { resolveExaminationWorkspace } from './ExaminationWorkspace.jsx'
import { ExaminationCalendar, TimetableManagement } from './ExaminationScheduleScreens.jsx'
import './examination-operations.css'
import './hod-workspace.css'

const MODULE_COPY = {
  'library-management': 'Library operations and circulation assigned to your account.',
  'book-inventory': 'Book inventory for your assigned library and department.',
  'book-issue-return': 'Book issue and return duties assigned to your account.',
  'system-management': 'System administration work assigned to your department.',
  'network-monitoring': 'Network monitoring information for your assigned scope.',
  'it-assets': 'IT assets assigned to your department.',
  'network-support': 'Network support work assigned to your team.',
}

const SUPPORT_PLACEHOLDERS = {
  notifications: {
    title: 'Notifications',
    description: 'This frontend workspace is ready for staff notifications when an authorized notifications page is available.',
  },
  announcements: {
    title: 'Announcements',
    description: 'This frontend workspace is ready for institutional announcements when the existing announcements page is available to your role.',
  },
  'events-holidays': {
    title: 'Events & Holidays',
    description: 'This frontend workspace is ready for staff events and holiday information when an authorized calendar page is available.',
  },
  'my-certificates': {
    title: 'My Certificates',
    description: 'A certificate-specific workspace is not available for this account. Certificate information may be included in My Documents when that page is assigned.',
  },
  'help-support': {
    title: 'Help & Support',
    description: 'A dedicated staff support workspace is not configured here. Please use your institution’s existing support channels.',
  },
  'account-settings': {
    title: 'Account Settings',
    description: 'A dedicated account settings page is not available here. Existing account actions remain in the profile menu.',
  },
}

function StaffSupportPlaceholder({ title, description }) {
  return <main className="sp-page sp-support-placeholder">
    <section className="sp-card" aria-labelledby="sp-support-placeholder-title">
      <span className="sp-support-placeholder__icon"><FiInfo aria-hidden="true" /></span>
      <p className="sp-eyebrow">STAFF PORTAL / PERSONAL &amp; SUPPORT</p>
      <h1 id="sp-support-placeholder-title">{title}</h1>
      <p>{description}</p>
      <div className="sp-support-placeholder__note" role="status">This is a frontend navigation placeholder. No account or institutional data was changed.</div>
    </section>
  </main>
}

function DesignationWorkspace({ title, identity, screen }) {
  return <section className="sp-card" aria-label={title}>
    <p className="sp-eyebrow">{identity.department || 'Staff Department'} / {identity.designation || 'Staff Workspace'}</p>
    <h1>{title}</h1>
    <p>{MODULE_COPY[screen] || 'Department tasks and activities assigned to your account.'}</p>
    <dl><div><dt>Employee</dt><dd>{identity.name || 'Staff member'} · {identity.employeeId || 'ID pending'}</dd></div><div><dt>Department</dt><dd>{identity.department || 'Not assigned'}</dd></div><div><dt>Designation</dt><dd>{identity.designation || 'Not assigned'}</dd></div></dl>
    <p role="status">No department-scoped live records are connected yet. This workspace is ready to display assigned records when the relevant service is available.</p>
  </section>
}

export default function StaffPortal() {
  const { screen = 'dashboard' } = useParams()
  const { search } = useLocation()
  if (isLibrarian()) return <LibrarianPortal basePath="/staff-portal" />
  return <StaffPortalWorkspace screen={screen} search={search} />
}

function StaffPortalWorkspace({ screen, search = '' }) {
  const { canView, loading, access, status, collegeId } = useScreenAccess()
  const identity = getStaffEmployeeIdentity()
  // Resolve the live assignment before an unknown deep link redirects to the default screen.
  if (loading && !isPortalPreview() && (isAccountantStaff(identity) || !['dashboard', 'profile', 'my-profile'].includes(screen))) return <main role="status">Loading your workspace...</main>
  // Legacy snapshots lack designation. Require both live roles and the login designation.
  const legacyCollector = access && !Object.hasOwn(access, 'staffDesignation') &&
    access.roleCodes?.includes('NON_TEACHING') && access.roleCodes.includes('ACCOUNTANT_FEE_COLLECTOR') &&
    /^accountant$/i.test(identity.designation)
  const designation = isPortalPreview() ? identity.designation : legacyCollector ? identity.designation : access?.staffDesignation
  if (designation && (isAccountantStaff(identity) || /^accountant$/i.test(designation))) {
    Object.assign(identity, { designation, assignedRole: designation, roleDisplayName: designation })
  }
  if (isAccountantStaff(identity) && !/^accountant$/i.test(designation || '')) {
    return <main role="alert">Accountant assignment could not be verified.</main>
  }
  const isLabRole = isLabStaff(identity)
  const isAccountant = isAccountantStaff(identity)
  const isHod = isHodStaff(identity)
  const isPlacement = isPlacementStaff(identity)
  const canViewExamManagement = !loading && canView('/staff-portal/exam-management')
  const canViewPlacement = !loading && canView('/placement')
  const navigation = getStaffPortalNavigation(identity, canViewExamManagement, canViewPlacement)

  if (isAccountant && ['profile', 'my-profile'].includes(screen)) return <Navigate to="/my-profile" replace />
  if (isAccountant && screen === 'my-payroll') return <StaffPortalLayout accountantAssigned currentScreen="staff-accounts" title="My payroll" navigation={navigation}>
    <StaffPayroll employee={identity} personalOnly />
  </StaffPortalLayout>
  if (isHod) {
    const hodScreen = screen === 'profile' ? 'my-profile' : screen === 'attendance' ? 'my-attendance' : screen
    const currentNav = navigation.find(item => item.key === hodScreen) || navigation[0]
    return <StaffPortalLayout currentScreen={currentNav.key} title={currentNav.label} subtitle={currentNav.desc} navigation={navigation} roleLabelOverride="Head of Department" hideSidebarProfile flatNavigation>
      {HOD_TEACHING_KEYS.has(currentNav.key)
        ? <HodTeachingScreen key={currentNav.key} screen={currentNav.key} />
        : currentNav.key.startsWith('hod-') || currentNav.key === 'dashboard'
          ? <HodWorkspace key={currentNav.key} screen={currentNav.key} identity={identity} />
          : currentNav.key === 'my-profile' ? <StaffProfile /> : <HodWorkspace identity={identity} />}
    </StaffPortalLayout>
  }

  if (isPlacement) {
    const placementScreen = screen === 'profile' ? 'my-profile' : screen === 'attendance' ? 'my-attendance' : screen
    const currentNav = navigation.find(item => item.key === placementScreen) || navigation[0]
    return <StaffPortalLayout currentScreen={currentNav.key} title={currentNav.label} subtitle={currentNav.desc} navigation={navigation} roleLabelOverride="Training & Placement Coordinator" flatNavigation>
      {currentNav.key === 'dashboard' || currentNav.key.startsWith('placement-')
        ? <PlacementCoordinatorPortal screen={currentNav.key} identity={identity} />
        : currentNav.key === 'my-profile' ? <StaffProfile />
          : currentNav.key === 'my-attendance' ? <StaffAttendance />
            : currentNav.key === 'leave' ? <StaffLeave />
              : currentNav.key === 'notices' ? <StaffNotices />
                : currentNav.key === 'meetings-events' ? <StaffMeetings /> : <PlacementCoordinatorPortal screen="dashboard" identity={identity} />}
    </StaffPortalLayout>
  }

  // Keep old staff URLs working while routing Lab Staff attendance and leave together.
  const accountantScreenAliases = {
    'fee-collection': 'student-accounts', 'pending-fees': 'student-accounts', 'payment-receipts': 'student-accounts',
    'student-ledger': 'student-accounts', 'fee-structures': 'student-accounts', 'payment-plans': 'student-accounts',
    scholarships: 'student-accounts', refunds: 'student-accounts', budgets: 'expenses',
    payslips: 'staff-accounts', 'salary-structure': 'staff-accounts', 'payroll-register': 'staff-accounts', 'tax-salary-deductions': 'staff-accounts',
    'general-ledger': 'expenses', 'trial-balance': 'expenses', 'asset-register': 'expenses', payroll: 'staff-accounts',
    vendors: 'expenses', investments: 'cashbook',
    'income-expenditure': 'financial-statements', 'balance-sheet': 'financial-statements', 'cash-flow': 'financial-statements',
    'audit-findings': 'fee-reports', documents: 'fee-reports',
  }
  const normalizedKey = isLabRole && ['practical-support', 'safety-inspection'].includes(screen)
      ? 'laboratory-operations'
      : isLabRole && ['attendance', 'my-attendance', 'leave'].includes(screen)
      ? 'attendance-leave'
      : isAccountant && ['attendance', 'my-attendance', 'leave'].includes(screen)
      ? 'attendance-leave'
      : isAccountant && accountantScreenAliases[screen]
      ? accountantScreenAliases[screen]
      : screen === 'profile'
      ? 'my-profile'
      : screen === 'attendance'
      ? 'my-attendance'
      : screen
  const examinationRoute = resolveExaminationWorkspace(normalizedKey)
  const resolvedKey = examinationRoute?.workspaceKey || normalizedKey

  // Match the navigation item
  const currentNav = navigation.find(item => item.key === resolvedKey)
    || (isLabRole && resolvedKey === 'my-profile' ? STAFF_NAVIGATION.find(item => item.key === 'my-profile') : null)

  const supportPlaceholder = SUPPORT_PLACEHOLDERS[resolvedKey]
  if (!currentNav && supportPlaceholder) return <StaffPortalLayout currentScreen={resolvedKey} title={supportPlaceholder.title} navigation={navigation}>
    <StaffSupportPlaceholder {...supportPlaceholder} />
  </StaffPortalLayout>

  if (!currentNav) return <Navigate to={navigation[0]?.path || '/staff-portal/dashboard'} replace />

  const labScreens = ['my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'laboratory-operations']

  return (
    <StaffPortalLayout
      accountantAssigned={isAccountant}
      currentScreen={currentNav.key}
      title={currentNav.label}
      subtitle={currentNav.desc}
      navigation={navigation}
      flatNavigation={isAccountant}
      hideAccountantModeSwitch={isAccountant && currentNav.key === 'staff-accounts'}
    >
      {currentNav.key === 'dashboard' && !isLabRole && !isAccountant && <StaffDashboard />}
      {isAccountant && ['dashboard', 'my-profile', 'student-accounts', 'staff-accounts', 'expenses', 'vendors', 'staff-claims', 'cashbook', 'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports'].includes(currentNav.key) && <AccountantWorkspace screen={[
        'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-structures', 'payment-plans', 'scholarships', 'refunds',
        'payroll', 'payslips', 'salary-structure', 'staff-claims', 'payroll-register', 'tax-salary-deductions',
        'vendors', 'budgets', 'general-ledger', 'trial-balance', 'asset-register', 'investments',
        'income-expenditure', 'balance-sheet', 'cash-flow', 'audit-findings', 'documents',
      ].includes(screen) ? screen : normalizedKey} employee={identity} initialStaffCreate={new URLSearchParams(search).get('action') === 'create'} />}
      {isAccountant && currentNav.key === 'attendance-leave' && <AccountantAttendanceHub employee={identity} rights={accountantRights(access, status, collegeId, isPortalPreview())} />}
      {currentNav.key === 'my-profile' && !isAccountant && <StaffProfile />}
      {currentNav.key === 'my-attendance' && <StaffAttendance />}
      {currentNav.key === 'leave' && <StaffLeave />}
      {currentNav.key === 'attendance-leave' && isLabRole && <StaffAttendanceLeave />}
      {currentNav.key === 'duty-roster' && <StaffDutyRoster employee={identity} />}
      {currentNav.key === 'tasks' && <StaffTasks />}
      {currentNav.key === 'notices' && <StaffNotices />}
      {currentNav.key === 'meetings-events' && <StaffMeetings />}
      {currentNav.key === 'documents' && <StaffDocuments />}
      {isLabRole && currentNav.key === 'my-payroll' && <StaffPayroll employee={identity} />}
      {currentNav.key === 'exam-management' && <ExaminationDashboard key={currentNav.key} />}
      {currentNav.key === 'exam-examinations' && <UnifiedExamManagement key={currentNav.key} embedded initialTab="examinations" pageTitle={currentNav.label} pageSubtitle={currentNav.desc} />}
      {currentNav.key === 'exam-calendar' && <ExaminationCalendar key={currentNav.key} />}
      {currentNav.key === 'exam-timetable' && <TimetableManagement key={currentNav.key} />}
      {currentNav.key === 'exam-halls' && <UnifiedExamManagement key={currentNav.key} embedded initialTab="halls" pageTitle={currentNav.label} pageSubtitle={currentNav.desc} />}
      {currentNav.key === 'exam-seating' && <UnifiedExamManagement key={currentNav.key} embedded initialTab="seating" pageTitle={currentNav.label} pageSubtitle={currentNav.desc} />}
      {currentNav.key === 'exam-subject-mapping' && <SubjectCourseMappingScreen key={currentNav.key} />}
      {currentNav.key === 'exam-registration' && <ExamRegistrationScreen key={currentNav.key} />}
      {currentNav.key === 'exam-student-records' && <StudentExamRecordsScreen key={currentNav.key} />}
      {currentNav.key === 'exam-staff-directory' && <ExamStaffDirectoryScreen key={currentNav.key} />}
      {currentNav.key === 'exam-invigilation' && <InvigilationAssignmentScreen key={currentNav.key} />}
      {currentNav.key === 'exam-duty-schedule' && <ExaminationDutyScheduleScreen key={currentNav.key} />}
      {currentNav.key === 'exam-attendance' && <ExamAttendanceScreen key={currentNav.key} />}
      {currentNav.key === 'exam-monitoring' && <ExamMonitoringScreen key={currentNav.key} />}
      {currentNav.key === 'exam-incidents' && <ExamIncidentsScreen key={currentNav.key} />}
      {currentNav.key === 'exam-evaluation' && <ExamEvaluationScreen key={currentNav.key} />}
      {currentNav.key === 'exam-results' && <ExamResultsScreen key={currentNav.key} />}
      {currentNav.key === 'exam-reports' && <ExamReportsScreen key={currentNav.key} />}
      {isLabRole && (currentNav.key === 'dashboard' || labScreens.includes(currentNav.key)) && <LabAssistantOperations key={currentNav.key} screen={currentNav.key} employee={identity} />}
      {currentNav.key !== 'dashboard' && !isLabRole && !isAccountant && !['my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'documents', 'exam-management', 'exam-examinations', 'exam-calendar', 'exam-timetable', 'exam-halls', 'exam-seating', 'exam-subject-mapping', 'exam-registration', 'exam-student-records', 'exam-staff-directory', 'exam-invigilation', 'exam-duty-schedule', 'exam-attendance', 'exam-monitoring', 'exam-incidents', 'exam-evaluation', 'exam-results', 'exam-reports'].includes(currentNav.key) && <DesignationWorkspace title={currentNav.label} identity={identity} screen={currentNav.key} />}
    </StaffPortalLayout>
  )
}
