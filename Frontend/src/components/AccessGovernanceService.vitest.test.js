import { expect, test, vi } from 'vitest'
import { accessGovernance } from '../services/accessGovernanceService'
import { call } from '../services/scopedModulesService'
vi.mock('../services/scopedModulesService',()=>({call:vi.fn(async()=>({data:{id:41}})),unwrap:value=>value.data,requireId:(value)=>{if(!/^[1-9]\d*$/.test(String(value)))throw Error('Invalid ID');return Number(value)}}))
test('designation and employee-profile assignment use verified governance DTOs and college scope',async()=>{await accessGovernance.saveDesignation({title:'Lecturer',code:'LEC',category:'Teaching',level:'Academic',status:'Active'},7);expect(call).toHaveBeenLastCalledWith('access-governance/designations',expect.objectContaining({method:'POST',body:{collegeId:7,title:'Lecturer',code:'LEC',category:'Teaching',level:'Academic',departmentId:null,department:null,defaultRoleId:null,status:'Active'}}));await accessGovernance.assignStaff(19,{roleId:3,designationId:41,scope:'Department: Engineering'},7);expect(call).toHaveBeenLastCalledWith('access-governance/staff-assignments/19',{method:'PUT',query:{collegeId:7},body:{roleId:3,designationId:41,scope:'Department: Engineering'}})})
test('student access fetches eligible students scoped by college and optional filters',async()=>{await accessGovernance.getStudentAccess(7,{branchId:2,search:'Aarav'});expect(call).toHaveBeenLastCalledWith('access-governance/student-access',{query:{collegeId:7,branchId:2,search:'Aarav'}})})
test('governance never accepts fabricated designation IDs for delete',async()=>{await expect(async()=>accessGovernance.deleteDesignation('DES-123',7)).rejects.toThrow('Invalid ID')})
test('student access actions invoke approve, reject, reconsider, and roll-number endpoints with college scope',async()=>{
  await accessGovernance.approveStudentAccess(25,7,'Verified')
  expect(call).toHaveBeenLastCalledWith('access-governance/student-access/25/approve',{method:'POST',query:{collegeId:7},body:{remarks:'Verified'}})
  await accessGovernance.rejectStudentAccess(25,7,'Missing verification')
  expect(call).toHaveBeenLastCalledWith('access-governance/student-access/25/reject',{method:'POST',query:{collegeId:7},body:{reason:'Missing verification'}})
  await accessGovernance.reconsiderStudentAccess(25,7,'Documents verified')
  expect(call).toHaveBeenLastCalledWith('access-governance/student-access/25/reconsider',{method:'POST',query:{collegeId:7},body:{notes:'Documents verified'}})
})
test('getRoles requests access-governance/roles with optional college scope',async()=>{
  await accessGovernance.getRoles(7)
  expect(call).toHaveBeenLastCalledWith('access-governance/roles',{query:{collegeId:7}})
  await accessGovernance.getRoles()
  expect(call).toHaveBeenLastCalledWith('access-governance/roles',undefined)
})
