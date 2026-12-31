import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { refreshAccessToken } from '../api/apiEndpoints.js'
import { AcademicProvider } from '../context/AcademicContext.jsx'
import { getAccessToken, getRefreshToken, getSessionRevision, getUserRole, getAuthStorage, isAuthenticated, subscribeToSession } from './auth.js'

const publicPaths = new Set(['/', '/login', '/register', '/activate-account', '/forgot-password', '/portal-preview'])

export default function SessionWorkspace({ children }) {
  const { pathname } = useLocation()
  const revision = useSyncExternalStore(subscribeToSession, getSessionRevision)
  const [attempt, setAttempt] = useState(0)
  const [completion, setCompletion] = useState(null)
  const expired = Boolean(getAccessToken() && getRefreshToken() && !isAuthenticated())
  const recovering = expired && !publicPaths.has(pathname.replace(/\/$/, '') || '/')
  const failed = completion?.revision === revision && completion.attempt === attempt && completion.failed
  const role = getUserRole()
  const storage = getAuthStorage()
  const identity = `${role} ${storage?.getItem('btech-user-designation') || ''} ${storage?.getItem('btech-user-assigned-role') || ''}`.toLowerCase()
  const canteenOnly = ['canteen_manager', 'canteen_cashier', 'canteen_chef', 'canteen_staff', 'cashier'].includes(role) || /canteen\s*(manager|cashier|chef|staff)|cashier/.test(identity)

  useEffect(() => {
    if (!recovering) return undefined
    let active = true
    refreshAccessToken().then(
      () => { if (active) setCompletion({ revision, attempt, failed: false }) },
      () => { if (active) setCompletion({ revision, attempt, failed: true }) },
    )
    return () => { active = false }
  }, [recovering, revision, attempt])

  if (recovering) {
    if (failed) return <main className="workspace-unavailable">
      <p role="status">Your session could not be renewed.</p>
      <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button>
      <Link to="/login">Sign in</Link>
    </main>
    return <main className="screen-access-loading" role="status" aria-busy="true">Loading your workspace...</main>
  }
  return canteenOnly ? children : <AcademicProvider key={revision}>{children}</AcademicProvider>
}
