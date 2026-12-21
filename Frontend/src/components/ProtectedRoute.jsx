import ScreenPermissionBoundary from '../auth/ScreenPermissionBoundary.jsx'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getUserRole, isAuthenticated, isLibrarian } from '../auth/auth'
import { authDiagnostic } from '../auth/authDiagnostics.js'

export default function ProtectedRoute({ allowedRoles = [] }) {
  const location = useLocation()

  if (!isAuthenticated()) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    )
  }

  const userRole = getUserRole()

  const librarianStaffAccess = allowedRoles.includes('staff') && isLibrarian()
  if (allowedRoles.length > 0 && !allowedRoles.includes(userRole) && !librarianStaffAccess) {
    authDiagnostic('protected route role denied', { role: userRole, allowedRoles })
    return <Navigate to="/unauthorized" replace state={{ from: location, denial: { type: 'role', role: userRole, allowedRoles } }} />
  }

  return <ScreenPermissionBoundary><Outlet /></ScreenPermissionBoundary>
}
