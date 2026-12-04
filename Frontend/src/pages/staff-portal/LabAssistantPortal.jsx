import { Navigate, useParams } from 'react-router-dom'
import { getAuthStorage, getUserRoleDisplayName, isLibrarian } from '../../auth/auth.js'
import { isLabAssistantIdentity } from '../../auth/labAssistantRole.js'
import StaffPortalLayout, { LAB_ASSISTANT_NAVIGATION } from './StaffPortalLayout.jsx'
import LabAssistantProfile from './LabAssistantProfile.jsx'
import StaffAttendance from './StaffAttendance.jsx'
import StaffLeave from './StaffLeave.jsx'
import StaffDutyRoster from './StaffDutyRoster.jsx'
import StaffDocuments from './StaffDocuments.jsx'
import StaffNotices from './StaffNotices.jsx'
import LabAssistantOperations from './LabAssistantOperations.jsx'
import { getStaffEmployeeIdentity } from './staffPortalConfig.js'

export const isLabAssistant = () => {
  const storage = getAuthStorage()
  return isLabAssistantIdentity(getUserRoleDisplayName(), storage?.getItem('btech-user-designation'), storage?.getItem('btech-user-assigned-role'))
}

export default function LabAssistantPortal() {
  const { screen = 'dashboard' } = useParams()
  if (isLibrarian()) return <Navigate to="/staff-portal/dashboard" replace />
  if (!isLabAssistant()) return <Navigate to="/staff-portal/dashboard" replace />

  const normalized = screen === 'profile' ? 'my-profile' : screen === 'attendance' ? 'my-attendance' : screen
  const nav = LAB_ASSISTANT_NAVIGATION.find(item => item.key === normalized)
  if (!nav) return <Navigate to="/staff-portal/dashboard" replace />

  const operationsScreens = ['dashboard', 'my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'practical-support', 'safety-inspection']
  let content = null
  if (operationsScreens.includes(normalized)) content = <LabAssistantOperations screen={normalized} />
  else if (normalized === 'my-profile') content = <LabAssistantProfile />
  else if (normalized === 'my-attendance') content = <StaffAttendance />
  else if (normalized === 'leave') content = <StaffLeave />
  else if (normalized === 'duty-roster') content = <StaffDutyRoster employee={getStaffEmployeeIdentity()} />
  else if (normalized === 'documents') content = <StaffDocuments />
  else if (normalized === 'notices') content = <StaffNotices />

  return <StaffPortalLayout currentScreen={nav.key} title={nav.label} subtitle={nav.desc} navigation={LAB_ASSISTANT_NAVIGATION}>{content}</StaffPortalLayout>
}
