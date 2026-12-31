import ScreenPermissionBoundary from '../../auth/ScreenPermissionBoundary.jsx'
import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getAuthStorage, getUserRole, getUserRoleDisplayName, isAuthenticated, isLibrarian, rememberUserDesignation } from '../../auth/auth.js'
import { profileApi } from '../../api/apiEndpoints.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { portalHome } from './portalNavigation.js'
import { authDiagnostic } from '../../auth/authDiagnostics.js'

export default function PortalRoute({ roles, permissionCheckedByChild = false }) {
  const location = useLocation()
  const role = getUserRole()
  const staffStorage = getAuthStorage()
  const accountantIdentity = role === 'staff' && /accountant|accounts/i.test(`${getUserRoleDisplayName()} ${staffStorage?.getItem('btech-user-designation') || ''} ${staffStorage?.getItem('btech-user-assigned-role') || ''}`)
  const accountantWorkspace = accountantIdentity && location.pathname.startsWith('/staff-portal/')
  const needsDesignationLookup = ['faculty', 'staff'].includes(role) && !isLibrarian() && !accountantIdentity && staffStorage?.getItem('btech-designation-checked') !== 'true'
  const [designationLookup, setDesignationLookup] = useState(() => needsDesignationLookup ? 'loading' : 'done')
  useEffect(() => {
    if (!needsDesignationLookup) return undefined
    let active = true
    profileApi.getProfile()
      .then(profile => { if (active) { rememberUserDesignation(profile.designation); setDesignationLookup('done') } })
      .catch(() => { if (active) setDesignationLookup('done') })
    return () => { active = false }
  }, [needsDesignationLookup])
  if (!isAuthenticated()) return <Navigate to="/login" state={{ from: location }} replace />
  if (needsDesignationLookup && designationLookup === 'loading') return <main className="screen-access-loading" role="status" aria-busy="true"><span className="screen-access-loading__spinner" aria-hidden="true" />Loading your workspace...</main>
  if (isLibrarian()) {
    if (roles.includes('staff')) return <Outlet />
    if (roles.includes('faculty')) return <Navigate to="/staff-portal/dashboard" replace />
  }
  if (!roles.includes(role)) {
    authDiagnostic('portal role denied', { role, allowedRoles: roles })
    return <Navigate to="/unauthorized" replace state={{ from: location, denial: { type: 'role', role, allowedRoles: roles } }} />
  }
  return permissionCheckedByChild || accountantWorkspace ? <Outlet /> : <ScreenPermissionBoundary><Outlet /></ScreenPermissionBoundary>
}
export function RoleDashboard() {
  const role = getUserRole()
  const account = getAuthStorage()
  const needsDesignationLookup = isAuthenticated() && ['faculty', 'staff'].includes(role)
    && account?.getItem('btech-designation-checked') !== 'true'
  const [designationLookup, setDesignationLookup] = useState(() => needsDesignationLookup ? 'loading' : 'done')
  useEffect(() => {
    if (!needsDesignationLookup) return undefined
    let active = true
    profileApi.getProfile()
      .then(profile => { if (active) rememberUserDesignation(profile.designation) })
      .catch(() => {})
      .finally(() => { if (active) setDesignationLookup('done') })
    return () => { active = false }
  }, [needsDesignationLookup])
  if (!isAuthenticated()) return <Navigate to="/login" replace />
  if (needsDesignationLookup && designationLookup === 'loading') return <main className="screen-access-loading" role="status" aria-busy="true"><span className="screen-access-loading__spinner" aria-hidden="true" />Loading your workspace...</main>
  if (isLibrarian()) return <Navigate to="/staff-portal/dashboard" replace />
  const placementDesignation = `${account?.getItem('btech-user-designation') || ''} ${account?.getItem('btech-user-assigned-role') || ''} ${getUserRoleDisplayName() || ''}`
  // Canteen roles can arrive with NON_TEACHING as the primary JWT role.
  // Resolve the explicit Canteen assignment before generic landing rules.
  if (/canteen[_\s-]*cashier/i.test(placementDesignation)) return <Navigate to="/cashier-dashboard" replace />
  if (/canteen[_\s-]*chef/i.test(placementDesignation)) return <Navigate to="/canteen-chef-dashboard" replace />
  if (/canteen[_\s-]*manager/i.test(placementDesignation)) return <Navigate to="/canteen-manager" replace />
  if (/canteen[_\s-]*staff/i.test(placementDesignation)) return <Navigate to="/canteen-staff-dashboard" replace />
  // Legacy accounts may still normalize to `staff`; use the explicit Canteen
  // designation rather than sending every Canteen employee to Manager.
  if (role === 'staff' && /canteen\s*cashier|cashier/i.test(placementDesignation)) {
    return <Navigate to="/cashier-dashboard" replace />
  }
  if (role === 'staff' && /canteen\s*(chef|staff)/i.test(placementDesignation)) {
    return <Navigate to={/canteen\s*chef/i.test(placementDesignation) ? '/canteen-chef-dashboard' : '/canteen-staff-dashboard'} replace />
  }
  if (role === 'staff' && /canteen\s*manager/i.test(placementDesignation)) {
    return <Navigate to="/canteen-manager" replace />
  }
  if (['faculty', 'staff'].includes(role) && /placement\s*(coordinator|officer)|training\s*(and|&)\s*placement|(?:^|[_\s-])t\s*&\s*p(?:[_\s-]|$)|(?:^|[_\s-])tpo(?:[_\s-]|$)/i.test(placementDesignation)) {
    return <Navigate to="/placement-coordinator/dashboard" replace />
  }
  if (role === 'admin') return isPortalPreview() ? <Navigate to="/user-access" replace /> : <Navigate to="/admin/dashboard" replace />
  if (role === 'super_admin') return <Navigate to="/superadmin/dashboard" replace />
  if (['canteen_cashier', 'cashier'].includes(role)) return <Navigate to="/cashier-dashboard" replace />
  if (role === 'canteen_manager') return <Navigate to="/canteen-manager" replace />
  if (role === 'canteen_chef') return <Navigate to="/canteen-chef-dashboard" replace />
  if (role === 'canteen_staff') return <Navigate to="/canteen-staff-dashboard" replace />
  if (!['faculty', 'student', 'staff'].includes(role)) {
    authDiagnostic('dashboard role unresolved', { role })
    return <Navigate to="/unauthorized" replace />
  }
  return <Navigate to={portalHome(role)} replace />
}
export function RoleAlias({ screen }) {
  const role = getUserRole()
  return <Navigate to={`${role === 'faculty' ? '/faculty-portal' : '/student-portal'}/${screen}`} replace />
}
