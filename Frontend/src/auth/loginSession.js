import { includesSuperAdmin } from './auth.js'

function singleRole(value) {
  if (Array.isArray(value)) return value.length === 1 ? singleRole(value[0]) : ''
  if (value && typeof value === 'object') return singleRole(value.roleCode ?? value.code ?? value.roleName ?? value.name ?? value.role)
  return String(value ?? '').trim()
}

function roleFromToken(token) {
  try {
    const encoded = String(token || '').split('.')[1]
    if (!encoded) return ''
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')))
    return [claims.primaryRole, claims.activeRole, claims.roleCode, claims.role, claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'], claims.roles]
      .map(value => includesSuperAdmin(value) ? 'SUPER_ADMIN' : singleRole(value)).find(Boolean) || ''
  } catch { return '' }
}

export function resolvePrimaryRole(session, roles = []) {
  const user = session?.user ?? {}
  const explicit = [session?.primaryRole, session?.activeRole, user.primaryRole, user.activeRole,
    session?.roleCode, user.roleCode, session?.role, user.role].map(singleRole).find(Boolean) || ''
  return explicit || roleFromToken(session?.accessToken) || (includesSuperAdmin(roles) ? 'SUPER_ADMIN' : roles.length === 1 ? singleRole(roles[0]) : '')
}

// Accept the API envelope as well as the existing direct session contract.
export function normalizeLoginSession(response) {
  if (response?.success === false) throw new Error('Authentication failed')
  const session = response?.data ?? response
  const user = session?.user ?? {}
  const roles = [session?.roles, user.roles, session?.role, user.role, session?.roleCode, user.roleCode].flat().filter(Boolean)
  if (!session?.accessToken) throw new Error('Malformed authentication response')
  const primaryRole = resolvePrimaryRole(session, roles)
  return {
    ...session,
    roles,
    primaryRole,
    user: {
      ...user,
      role: primaryRole,
      primaryRole,
      assignedRole: user.assignedRole ?? user.assignedRoleName ?? session.assignedRole ?? session.assignedRoleName,
      roleName: user.roleName ?? session.roleName,
      roleCode: user.roleCode ?? session.roleCode,
      designation: user.designation ?? session.designation,
      jobTitle: user.jobTitle ?? session.jobTitle,
      id: user.id ?? user.userId ?? session.userId,
      name: user.name ?? user.fullName ?? session.fullName,
      email: user.email ?? session.email,
      mobile: user.mobile ?? session.mobile,
      employeeUserId: user.employeeUserId ?? session.employeeUserId,
      collegeId: user.collegeId ?? session.collegeId,
      mustChangePassword: user.mustChangePassword ?? session.mustChangePassword,
      profileCompleted: user.profileCompleted ?? session.profileCompleted,
    },
  }
}
