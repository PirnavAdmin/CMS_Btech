const AUTH_STORAGE_KEY = 'btech-authenticated'
const ROLE_STORAGE_KEY = 'btech-user-role'
const DISPLAY_ROLE_STORAGE_KEY = 'btech-user-display-role'
const sessionListeners = new Set()
let sessionVersion = 0

export const getAuthSessionVersion = () => sessionVersion
export function subscribeAuthSession(listener) {
  sessionListeners.add(listener)
  return () => sessionListeners.delete(listener)
}
function notifyAuthSessionChanged() {
  sessionVersion++
  for (const listener of sessionListeners) listener()
}

const safeStorage = (storageName) => {
  try {
    return window?.[storageName]
  } catch {
    return null
  }
}

const readStorageValue = (storage, key) => {
  try {
    return storage?.getItem(key) ?? ''
  } catch {
    return ''
  }
}

export function normalizeUserRole(role) {
  const roleValue = Array.isArray(role) ? role[0] : role
  const rawRole = roleValue && typeof roleValue === 'object'
    ? roleValue.roleName ?? roleValue.name ?? roleValue.roleCode ?? roleValue.code ?? roleValue.role
    : roleValue
  const normalizedRole = String(rawRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_')

  if (['super_admin', 'superadmin', 'super_administrator'].includes(normalizedRole)) return 'super_admin'
  if (['admin', 'college_admin', 'collegeadmin'].includes(normalizedRole)) return 'admin'
  if (librarianLabel(rawRole)) return 'staff'
  if (/^college_[1-9]\d*_/.test(normalizedRole)) return 'staff'
  if (['staff', 'non_teaching', 'non_teaching_staff', 'nonteaching', 'nonteaching_staff', 'nonteachingstaff', 'principal', 'hod', 'accountant', 'librarian'].includes(normalizedRole)) return 'staff'
  return normalizedRole
}

export function includesSuperAdmin(roles) {
  return (Array.isArray(roles) ? roles : [roles]).some(role => normalizeUserRole(role) === 'super_admin')
}
const normalizeStoredRole = normalizeUserRole

function roleDisplayValue(value) {
  if (Array.isArray(value)) {
    return value.map(roleDisplayValue).filter(Boolean).filter((role, index, roles) => roles.indexOf(role) === index).join(', ')
  }
  if (value && typeof value === 'object') {
    return roleDisplayValue(value.roleName ?? value.displayName ?? value.name ?? value.roleCode ?? value.code ?? value.role)
  }
  return String(value || '').trim()
}

function roleFromAccessToken() {
  try {
    const payload = getAccessToken().split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    const claims = payload ? JSON.parse(atob(payload)) : {}
    return roleDisplayValue([
      claims.role,
      claims.roles,
      claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'],
    ].filter(Boolean))
  } catch {
    return ''
  }
}

function tokenRole() {
  try {
    const payload = getAccessToken().split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    const claims = payload ? JSON.parse(atob(payload)) : {}
    const candidates = [claims.primaryRole, claims.activeRole, claims.role, claims.roleCode, claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'], claims.roles]
    for (const candidate of candidates) {
      if (includesSuperAdmin(candidate)) return 'super_admin'
      if (Array.isArray(candidate) && candidate.length !== 1) continue
      const normalized = normalizeStoredRole(candidate)
      if (normalized) return normalized
    }
    return ''
  } catch { return '' }
}

function tokenIsUnexpired(token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) return true // Preserve opaque tokens used by existing deployments.
  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(payload))
    return !Number.isFinite(Number(claims.exp)) || Date.now() < Number(claims.exp) * 1000
  } catch { return false }
}

function librarianLabel(value) {
  return roleDisplayValue(value).split(/[,/|]/).some(role =>
    /^(?:college_[1-9]\d*_)?(?:(?:non[_\s-]*teaching|staff)[_\s-]+)?librarian$/i.test(role.trim()))
}

function tokenHasLibrarianIdentity() {
  try {
    const payload = getAccessToken().split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    const claims = payload ? JSON.parse(atob(payload)) : {}
    return [claims.role, claims.roles, claims.roleName, claims.roleCode, claims.designation, claims.jobTitle, claims.position,
      claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']].some(librarianLabel)
  } catch { return false }
}

function storedLibrarianIdentity() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')
  return [
    readStorageValue(localStore, DISPLAY_ROLE_STORAGE_KEY), readStorageValue(sessionStore, DISPLAY_ROLE_STORAGE_KEY),
    readStorageValue(localStore, 'btech-user-designation'), readStorageValue(sessionStore, 'btech-user-designation'),
    readStorageValue(localStore, 'btech-user-assigned-role'), readStorageValue(sessionStore, 'btech-user-assigned-role'),
  ].some(librarianLabel) || tokenHasLibrarianIdentity()
}

export function getAuthStorage() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')

  if (localStore && readStorageValue(localStore, AUTH_STORAGE_KEY) === 'true') return localStore
  if (sessionStore && readStorageValue(sessionStore, AUTH_STORAGE_KEY) === 'true') return sessionStore

  if (localStore && readStorageValue(localStore, 'btech-remember-me') === 'true') return localStore
  return sessionStore || localStore || null
}

export function getAccessToken() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')

  return readStorageValue(localStore, 'btech-access-token')
    || readStorageValue(sessionStore, 'btech-access-token')
    || readStorageValue(localStore, 'accessToken')
    || readStorageValue(sessionStore, 'accessToken')
    || readStorageValue(localStore, 'token')
    || readStorageValue(sessionStore, 'token')
    || ''
}

export function getRefreshToken() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')

  return readStorageValue(localStore, 'btech-refresh-token')
    || readStorageValue(sessionStore, 'btech-refresh-token')
    || readStorageValue(localStore, 'refreshToken')
    || readStorageValue(sessionStore, 'refreshToken')
    || ''
}

// The signed-in college owns the context; a previous browser selection must not override it.
export function getUserCollegeId() {
  try {
    const token = getAccessToken()
    const payload = token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    const claims = payload ? JSON.parse(atob(payload)) : {}
    const roles = [claims.role, claims.roles, claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']].flat().filter(Boolean)
    if (roles.some(role => String(role).replace(/[\s_-]/g, '').toLowerCase() === 'superadmin')) return ''
    const value = claims.collegeId ?? claims.college_id ?? getAuthStorage()?.getItem('btech-user-college-id')
    return value && String(value) !== '0' ? String(value) : ''
  } catch { return getAuthStorage()?.getItem('btech-user-college-id') || '' }
}

export function setAccessToken(token, rememberMe = false) {
  const storage = rememberMe ? localStorage : sessionStorage
  if (token) storage.setItem('btech-access-token', token)
}

export function setRefreshToken(token, rememberMe = false) {
  const storage = rememberMe ? localStorage : sessionStorage
  if (token) storage.setItem('btech-refresh-token', token)
}

export function isAuthenticated() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')

  const markedAuthenticated = readStorageValue(localStore, AUTH_STORAGE_KEY) === 'true' || readStorageValue(sessionStore, AUTH_STORAGE_KEY) === 'true'
  if (!markedAuthenticated) return false
  const token = getAccessToken()
  const preview = import.meta.env?.DEV === true && [localStore, sessionStore].some(storage => readStorageValue(storage, 'cms-portal-preview') === 'true')
  return preview || (Boolean(token) && tokenIsUnexpired(token))
}

export function rememberUserDesignation(designation) {
  const storage = getAuthStorage()
  const value = String(designation || '').trim()
  if (!storage) return
  storage.setItem('btech-user-designation', value)
  storage.setItem('btech-designation-checked', 'true')
  if (librarianLabel(value)) {
    storage.setItem(DISPLAY_ROLE_STORAGE_KEY, 'Librarian')
    storage.setItem('btech-user-assigned-role', 'Librarian')
  }
}

export function signIn(role, accessToken, refreshToken, rememberMe = false, user = {}) {
  signOut()

  const storage = rememberMe ? safeStorage('localStorage') : safeStorage('sessionStorage')
  if (!storage) return

  storage.setItem('btech-access-token', accessToken || '')
  storage.setItem('btech-refresh-token', refreshToken || '')
  const primaryRole = user.primaryRole ?? user.role ?? user.roleCode ?? role
  const assignedRole = user.assignedRole ?? user.assignedRoleName ?? user.roleName ?? user.roleCode ?? primaryRole ?? user.designation
  const isAssignedLibrarian = [primaryRole, user.roles, user.assignedRole, user.assignedRoleName, user.roleName, user.designation, user.jobTitle, user.position].some(librarianLabel)
  const displayRole = isAssignedLibrarian ? 'Librarian' : roleDisplayValue(assignedRole) || roleDisplayValue(primaryRole)

  storage.setItem(AUTH_STORAGE_KEY, 'true')
  const portalRole = normalizeStoredRole(primaryRole) || tokenRole()
  storage.setItem(ROLE_STORAGE_KEY, portalRole)
  storage.setItem(DISPLAY_ROLE_STORAGE_KEY, displayRole)
  storage.setItem('btech-user-designation', String(user.designation ?? user.jobTitle ?? user.position ?? '').trim())
  storage.setItem('btech-designation-checked', String(user.designation != null || user.jobTitle != null || user.position != null))
  storage.setItem('btech-user-assigned-role', roleDisplayValue(assignedRole))
  storage.setItem('btech-user-name', String(user.name || '').trim())
  storage.setItem('btech-user-id', String(user.id || '').trim())
  storage.setItem('btech-user-college-id', String(user.collegeId ?? user.college?.collegeId ?? user.college?.id ?? '').trim())
  storage.setItem('btech-must-change-password', String(Boolean(user.mustChangePassword)))
  storage.setItem('btech-profile-completed', String(user.profileCompleted !== false))
  notifyAuthSessionChanged()
}

export function signOut() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')
  ;['pirnav_academic_context', 'pirnav-selected-college-id', 'selected_college_id', 'pirnav-selected-academic-year-id', 'btech-user-college-id', 'btech-user-designation', 'btech-designation-checked', 'btech-user-assigned-role', 'btech-must-change-password', 'btech-profile-completed', 'cms-portal-preview'].forEach(key => {
    localStore?.removeItem(key)
    sessionStore?.removeItem(key)
  })

  if (localStore) {
    localStore.removeItem(AUTH_STORAGE_KEY)
    localStore.removeItem(ROLE_STORAGE_KEY)
    localStore.removeItem(DISPLAY_ROLE_STORAGE_KEY)
  }
  if (sessionStore) {
    sessionStore.removeItem(AUTH_STORAGE_KEY)
    sessionStore.removeItem(ROLE_STORAGE_KEY)
    sessionStore.removeItem(DISPLAY_ROLE_STORAGE_KEY)
  }
  ;['btech-access-token', 'btech-refresh-token', 'btech-user-name', 'btech-user-id', 'btech-jwt', 'btech-session', 'accessToken', 'refreshToken', 'jwt', 'token'].forEach((key) => {
    localStore?.removeItem(key)
    sessionStore?.removeItem(key)
  })
  notifyAuthSessionChanged()
}

export function getUserRole() {
  const storage = getAuthStorage()
  const storedRole = readStorageValue(storage, ROLE_STORAGE_KEY)
  const storedPortalRole = normalizeStoredRole(storedRole)
  const claimedRole = !storedPortalRole || storedPortalRole === 'admin' ? tokenRole() : ''
  // Earlier sign-ins stored some Super Admin sessions as College Admin.
  const normalizedRole = claimedRole === 'super_admin' ? claimedRole : storedPortalRole || claimedRole

  if (storedRole && storedRole !== normalizedRole) {
    storage?.setItem(ROLE_STORAGE_KEY, normalizedRole)
  }

  return normalizedRole || null
}

// Keep the assigned role label separate from the normalized value used by RBAC checks.
export function getUserRoleDisplayName() {
  if (isLibrarian()) return 'Librarian'
  const storage = getAuthStorage()
  const storedName = readStorageValue(storage, DISPLAY_ROLE_STORAGE_KEY)
    || readStorageValue(safeStorage('localStorage'), DISPLAY_ROLE_STORAGE_KEY)
    || readStorageValue(safeStorage('sessionStorage'), DISPLAY_ROLE_STORAGE_KEY)
  const assignedRole = storedName || roleFromAccessToken()
  if (assignedRole) return assignedRole

  const role = getUserRole() || ''
  if (role === 'admin') return 'Administrator'
  if (role === 'super_admin') return 'Super Administrator'
  return role ? role.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : 'User'
}

export function isLibrarian() {
  const localRole = normalizeStoredRole(readStorageValue(safeStorage('localStorage'), ROLE_STORAGE_KEY))
  const sessionRole = normalizeStoredRole(readStorageValue(safeStorage('sessionStorage'), ROLE_STORAGE_KEY))
  if ([localRole, sessionRole].some(role => role === 'admin' || role === 'super_admin' || role === 'student')) return false
  return storedLibrarianIdentity()
}

export function hasRole(allowedRoles = []) {
  const userRole = getUserRole()

  if (!userRole) {
    return false
  }

  return allowedRoles.includes(userRole)
}
