import { Navigate, useParams } from 'react-router-dom'
import { isLibrarian } from '../../auth/auth.js'
import StaffPortalLayout, { STAFF_NAVIGATION } from './StaffPortalLayout.jsx'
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
import LabAssistantPortal, { isLabAssistant } from './LabAssistantPortal.jsx'

export default function StaffPortal() {
  const { screen = 'dashboard' } = useParams()
  if (isLibrarian()) return <LibrarianPortal basePath="/staff-portal" />
  if (isLabAssistant()) return <LabAssistantPortal />

  // Normalize aliases: 'profile' -> 'my-profile', 'attendance' -> 'my-attendance'
  const normalizedKey =
    screen === 'profile'
      ? 'my-profile'
      : screen === 'attendance'
      ? 'my-attendance'
      : screen

  // Match the navigation item
  const currentNav =
    STAFF_NAVIGATION.find(item => item.key === normalizedKey)

  if (!currentNav) return <Navigate to="/staff-portal/dashboard" replace />

  return (
    <StaffPortalLayout
      currentScreen={currentNav.key}
      title={currentNav.label}
      subtitle={currentNav.desc}
    >
      {currentNav.key === 'dashboard' && <StaffDashboard />}
      {currentNav.key === 'my-profile' && <StaffProfile />}
      {currentNav.key === 'my-attendance' && <StaffAttendance />}
      {currentNav.key === 'leave' && <StaffLeave />}
      {currentNav.key === 'duty-roster' && <StaffDutyRoster />}
      {currentNav.key === 'tasks' && <StaffTasks />}
      {currentNav.key === 'notices' && <StaffNotices />}
      {currentNav.key === 'meetings-events' && <StaffMeetings />}
      {currentNav.key === 'documents' && <StaffDocuments />}
    </StaffPortalLayout>
  )
}
