import { Navigate, useParams } from 'react-router-dom'
import { isLibrarian } from '../../auth/auth.js'
import StaffPortalLayout from './StaffPortalLayout.jsx'
import StaffDashboard from './StaffDashboard.jsx'
import StaffProfile from './StaffProfile.jsx'
import StaffAttendance from './StaffAttendance.jsx'
import StaffLeave from './StaffLeave.jsx'
import StaffDutyRoster from './StaffDutyRoster.jsx'
import StaffTasks from './StaffTasks.jsx'
import StaffNotices from './StaffNotices.jsx'
import StaffMeetings from './StaffMeetings.jsx'
import StaffDocuments from './StaffDocuments.jsx'
import LibrarianPortal from '../librarian/LibrarianPortal.jsx'
import LabAssistantOperations from './LabAssistantOperations.jsx'
import SystemAdministration from './SystemAdministration.jsx'
import { getStaffEmployeeIdentity, getStaffPortalNavigation, isLabStaff } from './staffPortalConfig.js'

const MODULE_COPY = {
  'library-management': 'Library operations and circulation assigned to your account.',
  'book-inventory': 'Book inventory for your assigned library and department.',
  'book-issue-return': 'Book issue and return duties assigned to your account.',
  'system-management': 'System administration work assigned to your department.',
  'network-monitoring': 'Network monitoring information for your assigned scope.',
  'it-assets': 'IT assets assigned to your department.',
  'network-support': 'Network support work assigned to your team.',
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
  if (isLibrarian()) return <LibrarianPortal basePath="/staff-portal" />
  const identity = getStaffEmployeeIdentity()
  const navigation = getStaffPortalNavigation(identity)

  // Normalize aliases: 'profile' -> 'my-profile', 'attendance' -> 'my-attendance'
  const normalizedKey =
    screen === 'profile'
      ? 'my-profile'
      : screen === 'attendance'
      ? 'my-attendance'
      : screen

  // Match the navigation item
  const currentNav =
    navigation.find(item => item.key === normalizedKey)

  if (!currentNav) return <Navigate to={navigation[0]?.path || '/staff-portal/dashboard'} replace />

  const labScreens = ['my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'practical-support', 'safety-inspection']
  const isLabRole = isLabStaff(identity)

  return (
    <StaffPortalLayout
      currentScreen={currentNav.key}
      title={currentNav.label}
      subtitle={currentNav.desc}
      navigation={navigation}
    >
      {currentNav.key === 'dashboard' && !isLabRole && <StaffDashboard />}
      {currentNav.key === 'my-profile' && <StaffProfile />}
      {currentNav.key === 'my-attendance' && <StaffAttendance />}
      {currentNav.key === 'leave' && <StaffLeave />}
      {currentNav.key === 'duty-roster' && <StaffDutyRoster employee={identity} />}
      {currentNav.key === 'tasks' && <StaffTasks />}
      {currentNav.key === 'notices' && <StaffNotices />}
      {currentNav.key === 'meetings-events' && <StaffMeetings />}
      {currentNav.key === 'documents' && <StaffDocuments />}
      {currentNav.key === 'system-management' && <SystemAdministration identity={identity} />}
      {isLabRole && (currentNav.key === 'dashboard' || labScreens.includes(currentNav.key)) && <LabAssistantOperations key={currentNav.key} screen={currentNav.key} employee={identity} />}
      {currentNav.key !== 'dashboard' && !isLabRole && !['my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'documents', 'system-management'].includes(currentNav.key) && <DesignationWorkspace title={currentNav.label} identity={identity} screen={currentNav.key} />}
    </StaffPortalLayout>
  )
}
