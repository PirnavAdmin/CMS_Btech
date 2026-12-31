import { Fragment, useContext } from 'react'
import AcademicContext from '../context/AcademicContext.jsx'
import { Navigate, useLocation } from 'react-router-dom'
import { permissionModuleForScreen, requiredActionForScreen } from './screenPermissions.js'
import { useScreenAccess } from './ScreenAccess.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import { MODULE_REGISTRY } from '../config/moduleRegistry.js'
import { getUserRole } from './auth.js'
import { authDiagnostic } from './authDiagnostics.js'
import './ScreenPermissionBoundary.css'

export default function ScreenPermissionBoundary({ children }) {
  const academic = useContext(AcademicContext)
  const shell = content => academic ? <DashboardLayout>{content}</DashboardLayout> : content
  const { pathname } = useLocation()
  const { access, canView, canAction, loading, error, retry, collegeId } = useScreenAccess()
  const page = MODULE_REGISTRY.filter(entry => pathname === entry.path || pathname.startsWith(entry.path + '/'))
    .sort((a, b) => b.path.length - a.path.length)[0]
  const action = requiredActionForScreen(pathname)
  const requiredModule = page?.permission?.module || permissionModuleForScreen(pathname)
  authDiagnostic('permission guard state', {
    userId: (() => { try { return sessionStorage.getItem('btech-user-id') || undefined } catch { return undefined } })(),
    route: pathname,
    role: getUserRole(),
    requiredModule,
    action,
    loading,
    accessStatus: error ? 'error' : loading ? 'loading' : 'ready',
    permissions: access?.permissions ? Object.keys(access.permissions) : [],
  })
  if (loading) return <main className="screen-access-loading" role="status" aria-busy="true">
    <span className="screen-access-loading__spinner" aria-hidden="true" />
    <span>Loading workspace...</span>
  </main>
  if (canAction(pathname, action)) return <Fragment key={collegeId || 'unselected'}>{typeof children === 'function' ? children({ access, canView }) : children}</Fragment>
  const settingsContextError = pathname.replace(/\/$/, '') === '/settings' ? academic?.error : null
  if (error || settingsContextError) return (
    shell(<main className="workspace-unavailable">
      <h1>{page?.label || 'Workspace'}</h1>
      <section className="workspace-unavailable__data" aria-label="Page data">
        <p role="status">{settingsContextError || 'Data is temporarily unavailable. Please try again.'}</p>
        <button type="button" aria-label={academic ? undefined : 'Retry account access'} onClick={settingsContextError ? academic.refreshHierarchy : retry}>Retry</button>
      </section>
    </main>)
  )
  const dashboard = pathname.match(/^\/(admin|superadmin)\/dashboard\/?$/)?.[1]
  authDiagnostic('screen permission denied', { dashboard, role: getUserRole(), isSuperAdmin: access?.isSuperAdmin, module: requiredModule, action })
  return <Navigate to="/unauthorized" replace state={{ from: { pathname }, denial: { type: 'permission', role: getUserRole(), module: requiredModule, action } }} />
}
