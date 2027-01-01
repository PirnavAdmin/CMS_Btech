const AUTH_STORAGE_KEY = 'btech-authenticated'
const ROLE_STORAGE_KEY = 'btech-user-role'
const DISPLAY_ROLE_STORAGE_KEY = 'btech-user-display-role'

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
    ? roleValue.roleCode ?? roleValue.code ?? roleValue.role ?? roleValue.roleName ?? roleValue.name
    : roleValue
  const normalizedRole = String(rawRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_')

  if (['super_admin', 'superadmin', 'super_administrator'].includes(normalizedRole)) return 'super_admin'
  if (['admin', 'administrator', 'college_admin', 'collegeadmin', 'college_administrator'].includes(normalizedRole)) return 'admin'
  if (['canteen_manager', 'canteen_admin', 'canteen_cashier', 'cashier', 'canteen_chef', 'canteen_staff'].includes(normalizedRole)) return normalizedRole
  if (librarianLabel(rawRole)) return 'staff'

  if (/^college_[1-9]\d*_/.test(normalizedRole)) return 'staff'
  if (['staff', 'non_teaching', 'non_teaching_staff', 'nonteaching', 'nonteaching_staff', 'nonteachingstaff', 'principal', 'hod', 'accountant', 'librarian', 'examination_head'].includes(normalizedRole)) return 'staff'
  return normalizedRole
}
const normalizeStoredRole = normalizeUserRole

export function decodeAccessClaims(token) {
  try {
    const payload = String(token || '').split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    return payload ? JSON.parse(atob(payload)) : null
  } catch { return null }
}

export function resolveRoleList(values) {
  const roles = new Set([values].flat(2).map(normalizeStoredRole).filter(Boolean))
  if (roles.has('staff')) roles.delete('accountant_fee_collector')
  // Non-teaching is a broad employment classification. A specific Canteen
  // role must win when both are returned by login (for example
  // NON_TEACHING + CANTEEN_MANAGER).
  for (const role of ['canteen_manager', 'canteen_cashier', 'cashier', 'canteen_chef', 'canteen_staff']) {
    if (roles.has(role)) return role
  }
  // Match live server authorization: platform access wins and a student
  // assignment caps ordinary module permissions.
  for (const role of ['super_admin', 'student', 'admin']) {
    if (roles.has(role)) return role
  }
  return roles.size === 1 ? roles.values().next().value : ''
}

export function accessTokenRole(token) {
  const claims = decodeAccessClaims(token)
  if (!claims) return null
  const roles = [claims.role, claims.roles, claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']].flat().filter(Boolean)
  const primaryRole = resolveRoleList([claims.primaryRole ?? claims.activeRole ?? claims.roleCode])
  if (roles.length) return resolveRoleList(roles) || (roles.map(normalizeStoredRole).includes(primaryRole) ? primaryRole : '')
  return primaryRole || null
}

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
  return [DISPLAY_ROLE_STORAGE_KEY, 'btech-user-designation', 'btech-user-assigned-role']
    .some(key => librarianLabel(readSessionValue([key]))) || tokenHasLibrarianIdentity()
}

export function getAuthStorage() {
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')

  if (sessionStore && readStorageValue(sessionStore, AUTH_STORAGE_KEY) === 'true') return sessionStore
  if (localStore && readStorageValue(localStore, AUTH_STORAGE_KEY) === 'true') return localStore

  if (localStore && readStorageValue(localStore, 'btech-remember-me') === 'true') return localStore
  return sessionStore || localStore || null
}

export function getAccessToken() {
  return readSessionValue(['btech-access-token', 'accessToken', 'token'])
}

export function getRefreshToken() {
  return readSessionValue(['btech-refresh-token', 'refreshToken'])
}

function readSessionValue(keys) {
  const active = getAuthStorage()
  const read = storage => keys.map(key => readStorageValue(storage, key)).find(Boolean) || ''
  if (readStorageValue(active, AUTH_STORAGE_KEY) === 'true') return read(active)
  return read(active) || read(safeStorage('localStorage')) || read(safeStorage('sessionStorage'))
}

// The signed-in college owns the context; a previous browser selection must not override it.
export function getUserCollegeId() {
  if (getUserRole() === 'super_admin') return ''
  const claims = decodeAccessClaims(getAccessToken())
  const value = claims?.collegeId ?? claims?.college_id ?? readSessionValue(['btech-user-college-id'])
  return value && String(value) !== '0' ? String(value) : ''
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

let sessionRevision = 0
const sessionListeners = new Set()
export const getSessionRevision = () => sessionRevision
export function subscribeToSession(listener) {
  sessionListeners.add(listener)
  return () => { sessionListeners.delete(listener) }
}
function sessionChanged() {
  sessionRevision++
  sessionListeners.forEach(listener => listener())
}

export function saveRefreshedSession(accessToken, refreshToken) {
  const storage = getAuthStorage()
  const previousRole = getUserRole()
  const previousCollege = getUserCollegeId()
  const role = accessTokenRole(accessToken) ?? previousRole
  const claims = decodeAccessClaims(accessToken)
  const college = role === 'super_admin' ? '' : String(claims?.collegeId ?? claims?.college_id ?? previousCollege)
  storage.setItem('btech-access-token', accessToken)
  if (refreshToken) storage.setItem('btech-refresh-token', refreshToken)
  storage.setItem(ROLE_STORAGE_KEY, role || '')
  storage.setItem('btech-user-college-id', college)
  if (role !== previousRole || college !== previousCollege) {
    clearAcademicContext()
    for (const key of [DISPLAY_ROLE_STORAGE_KEY, 'btech-user-assigned-role', 'btech-user-designation', 'btech-designation-checked']) storage.removeItem(key)
    sessionChanged()
  }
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
  clearSession()

  const storage = rememberMe ? safeStorage('localStorage') : safeStorage('sessionStorage')
  if (!storage) return

  storage.setItem('btech-access-token', accessToken || '')
  storage.setItem('btech-refresh-token', refreshToken || '')
  const primaryRole = user.primaryRole ?? user.role ?? user.roleCode ?? role
  const assignedRole = user.assignedRole ?? user.assignedRoleName ?? user.roleName ?? user.roleCode ?? primaryRole ?? user.designation
  const isAssignedLibrarian = [primaryRole, user.roles, user.assignedRole, user.assignedRoleName, user.roleName, user.designation, user.jobTitle, user.position].some(librarianLabel)
  const displayRole = isAssignedLibrarian ? 'Librarian' : roleDisplayValue(assignedRole) || roleDisplayValue(primaryRole)

  storage.setItem(AUTH_STORAGE_KEY, 'true')
  const portalRole = accessTokenRole(accessToken) ?? resolveRoleList(primaryRole)
  storage.setItem(ROLE_STORAGE_KEY, portalRole)
  storage.setItem(DISPLAY_ROLE_STORAGE_KEY, displayRole)
  storage.setItem('btech-user-designation', String(user.designation ?? user.jobTitle ?? user.position ?? '').trim())
  storage.setItem('btech-designation-checked', String(user.designation != null || user.jobTitle != null || user.position != null))
  storage.setItem('btech-user-assigned-role', roleDisplayValue(assignedRole))
  storage.setItem('btech-user-name', String(user.fullName || user.name || user.displayName || user.username || '').trim())
  storage.setItem('btech-user-id', String(user.id || '').trim())
  storage.setItem('btech-user-college-id', String(user.collegeId ?? user.college?.collegeId ?? user.college?.id ?? '').trim())
  // Keep the complete non-sensitive identity in the same store as the token.
  // Portal providers read this object to resolve the employee, tenant and role
  // after a navigation/reload; individual legacy keys are not sufficient.
  storage.setItem('user', JSON.stringify({
    ...user,
    id: user.id ?? user.userId ?? '',
    userId: user.userId ?? user.id ?? '',
    fullName: user.fullName ?? user.name ?? user.username ?? '',
    name: user.name ?? user.fullName ?? user.username ?? '',
    role: primaryRole,
    roleCode: user.roleCode ?? role,
    collegeId: user.collegeId ?? user.college?.collegeId ?? user.college?.id ?? null,
  }))
  storage.setItem('btech-must-change-password', String(Boolean(user.mustChangePassword)))
  storage.setItem('btech-profile-completed', String(user.profileCompleted !== false))
  sessionChanged()
}

function clearAcademicContext() {
  for (const storage of [safeStorage('localStorage'), safeStorage('sessionStorage')]) {
    for (const key of ['pirnav_academic_context', 'pirnav-selected-college-id', 'selected_college_id', 'pirnav-selected-academic-year-id']) storage?.removeItem(key)
  }
}

function clearSession() {
  clearAcademicContext()
  const localStore = safeStorage('localStorage')
  const sessionStore = safeStorage('sessionStorage')
  ;['btech-user-college-id', 'btech-user-designation', 'btech-designation-checked', 'btech-user-assigned-role', 'btech-must-change-password', 'btech-profile-completed', 'cms-portal-preview'].forEach(key => {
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
  ;['btech-access-token', 'btech-refresh-token', 'btech-user-name', 'btech-user-id', 'user', 'auth_user', 'btech-jwt', 'btech-session', 'accessToken', 'refreshToken', 'jwt', 'token'].forEach((key) => {
    localStore?.removeItem(key)
    sessionStore?.removeItem(key)
  })
}

export function signOut() {
  clearSession()
  sessionChanged()
}

export function getUserRole() {
  const resolved = (accessTokenRole(getAccessToken()) ?? normalizeStoredRole(readSessionValue([ROLE_STORAGE_KEY]))) || null
  // Older tenant role catalogs stored the Canteen Chef designation under the
  // generic CANTEEN_STAFF code. Keep genuine Canteen Staff unchanged, but let
  // the explicit Chef designation select Chef-specific access.
  if (resolved === 'canteen_staff' && /canteen\s+chef/i.test(readSessionValue(['btech-user-designation', DISPLAY_ROLE_STORAGE_KEY, 'btech-user-assigned-role']))) {
    return 'canteen_chef'
  }
  return resolved
}

// Keep the assigned role label separate from the normalized value used by RBAC checks.
export function getUserRoleDisplayName() {
  if (isLibrarian()) return 'Librarian'
  const storage = getAuthStorage()
  const storedName = readStorageValue(storage, DISPLAY_ROLE_STORAGE_KEY)
  const assignedRole = storedName || roleFromAccessToken()
  if (assignedRole) return assignedRole

  const role = getUserRole() || ''
  if (role === 'admin') return 'Administrator'
  if (role === 'super_admin') return 'Super Administrator'
  return role ? role.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : 'User'
}

export function isLibrarian() {
  if (['admin', 'super_admin', 'student'].includes(getUserRole())) return false
  return storedLibrarianIdentity()
}

export function hasRole(allowedRoles = []) {
  const userRole = getUserRole()

  if (!userRole) {
    return false
  }

  return allowedRoles.includes(userRole)
}
