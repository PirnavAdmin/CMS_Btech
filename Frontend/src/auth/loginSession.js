import { accessTokenRole, normalizeUserRole, resolveRoleList } from './auth.js'

function singleRole(value) {
  if (Array.isArray(value)) return value.length === 1 ? singleRole(value[0]) : ''
  if (value && typeof value === 'object') return singleRole(value.roleCode ?? value.code ?? value.roleName ?? value.name ?? value.role)
  return String(value ?? '').trim()
}

export function resolvePrimaryRole(session, roles = []) {
  const user = session?.user ?? {}
  const explicit = [session?.primaryRole, session?.activeRole, user.primaryRole, user.activeRole,
    session?.roleCode, user.roleCode, session?.role, user.role].map(singleRole).find(Boolean) || ''
  return accessTokenRole(session?.accessToken) ?? (normalizeUserRole(explicit) || resolveRoleList(roles))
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
      // The login endpoint returns employee identity fields at the session
      // level. Keep both aliases on the normalized user so portal headers do
      // not fall back to a role label after navigation or refresh.
      fullName: user.fullName ?? user.name ?? user.displayName ?? user.username ?? session.fullName ?? session.name ?? session.username,
      name: user.name ?? user.fullName ?? user.displayName ?? user.username ?? session.fullName ?? session.name ?? session.username,
      email: user.email ?? session.email,
      mobile: user.mobile ?? session.mobile,
      employeeUserId: user.employeeUserId ?? session.employeeUserId,
      collegeId: user.collegeId ?? session.collegeId,
      mustChangePassword: user.mustChangePassword ?? session.mustChangePassword,
      profileCompleted: user.profileCompleted ?? session.profileCompleted,
    },
  }
}
