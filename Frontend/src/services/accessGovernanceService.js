import { call, requireId, unwrap } from './scopedModulesService'
// These routes and DTOs are implemented by AccessGovernanceController.
export const accessGovernance = {
  bootstrap: async collegeId => unwrap(await call('access-governance/bootstrap', {query:{collegeId:requireId(collegeId,'college')}})),
  getRoles: async collegeId => unwrap(await call('access-governance/roles', collegeId ? { query: { collegeId: requireId(collegeId, 'college') } } : undefined)),
  saveDesignation: async (value,collegeId) => {
    const id=Number(value.id), body={collegeId:requireId(collegeId,'college'),title:value.title,code:value.code,category:value.category,level:value.level,departmentId:value.departmentId ? requireId(value.departmentId,'department') : null,department:value.department || null,defaultRoleId:value.defaultRole ? requireId(value.defaultRole,'default role') : null,status:value.status}
    return unwrap(await call(`access-governance/designations${Number.isSafeInteger(id)&&id>0?'/'+id:''}`,{method:Number.isSafeInteger(id)&&id>0?'PUT':'POST',body}))
  },
  deleteDesignation: (id,collegeId) => call(`access-governance/designations/${requireId(id,'designation')}`,{method:'DELETE',query:{collegeId:requireId(collegeId,'college')}}),
  assignStaff: async (employeeProfileId,value,collegeId) => unwrap(await call(`access-governance/staff-assignments/${requireId(employeeProfileId,'employee profile')}`,{method:'PUT',query:{collegeId:requireId(collegeId,'college')},body:{roleId:requireId(value.roleId,'role'),designationId:requireId(value.designationId,'designation'),scope:value.scope}})),
  resendStaffRegistrationEmail: async (employeeProfileId,collegeId) => unwrap(await call(`access-governance/staff-assignments/${requireId(employeeProfileId,'employee profile')}/resend-registration-email`,{method:'POST',query:{collegeId:requireId(collegeId,'college')}})),
  getStudentAccess: async (collegeId, filters = {}) => {
    const query = { collegeId: requireId(collegeId, 'college') }
    if (filters.search) query.search = filters.search
    if (filters.branchId) query.branchId = requireId(filters.branchId, 'branch')
    if (filters.academicYearId) query.academicYearId = requireId(filters.academicYearId, 'academic year')
    if (filters.sectionId) query.sectionId = requireId(filters.sectionId, 'section')
    return unwrap(await call('access-governance/student-access', { query }))
  },
  approveStudentAccess: async (studentId, collegeId, remarks = '') => unwrap(await call(`access-governance/student-access/${requireId(studentId, 'student')}/approve`, {
    method: 'POST',
    query: { collegeId: requireId(collegeId, 'college') },
    body: { remarks: remarks ? String(remarks).trim() : null },
  })),
  rejectStudentAccess: async (studentId, collegeId, reason) => unwrap(await call(`access-governance/student-access/${requireId(studentId, 'student')}/reject`, {
    method: 'POST',
    query: { collegeId: requireId(collegeId, 'college') },
    body: { reason: String(reason || '').trim() },
  })),
  reconsiderStudentAccess: async (studentId, collegeId, notes = '') => unwrap(await call(`access-governance/student-access/${requireId(studentId, 'student')}/reconsider`, {
    method: 'POST',
    query: { collegeId: requireId(collegeId, 'college') },
    body: { notes: notes ? String(notes).trim() : null },
  })),
}
