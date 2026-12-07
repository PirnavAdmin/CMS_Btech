// Accept the API envelope as well as the existing direct session contract.
export function normalizeLoginSession(response) {
  if (response?.success === false) throw new Error('Authentication failed')
  const session = response?.data ?? response
  const user = session?.user ?? {}
  const roles = [session?.roles, user.roles, user.role].flat().filter(Boolean)
  if (!session?.accessToken || !roles.length) throw new Error('Malformed authentication response')
  return {
    ...session,
    roles,
    user: {
      ...user,
      role: user.role || roles[0],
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
      collegeId: user.collegeId ?? user.CollegeId ?? user.college_id ?? user.collegeID ??
        user.college?.collegeId ?? user.college?.CollegeId ?? user.college?.id ??
        session.collegeId ?? session.CollegeId ?? session.college_id ?? session.collegeID ??
        session.college?.collegeId ?? session.college?.CollegeId ?? session.college?.id,
      mustChangePassword: user.mustChangePassword ?? session.mustChangePassword,
      profileCompleted: user.profileCompleted ?? session.profileCompleted,
    },
  }
}
