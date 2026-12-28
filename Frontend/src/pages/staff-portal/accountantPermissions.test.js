import test from 'node:test'
import assert from 'node:assert/strict'
import { accountantRights } from './accountantPermissions.js'

const access = {
  collegeId: 118, roleCodes: ['NON_TEACHING'], staffDesignation: 'Accountant',
  permissions: { fees: { view: true, create: false }, faculty_payroll: { view: true } },
  accountantAccess: { fees: true, recordPayment: true, create: true, edit: true, payroll: true, salaryCreate: true, salaryEdit: true },
}
const check = (changes = {}, college = '118', status = 'ready', preview = false) =>
  accountantRights({ ...access, ...changes }, status, college, preview)

test('verified Accountant needs neither a collector role nor generic fee creation', () => {
  for (const flag of ['fees','recordPayment','create','edit','payroll','salaryCreate','salaryEdit'])
    assert.equal(check()[flag], true)
  assert.equal(check().payrollExport, false)
})
test('legacy roles and local designations cannot manufacture permissions', () => {
  for (const staffDesignation of ['HR','Receptionist','Lab Assistant','Accounts intern',null])
    assert.deepEqual(check({ staffDesignation, roleCodes: ['NON_TEACHING','ACCOUNTANT_FEE_COLLECTOR'] }), {})
  for (const roleCodes of [['SUPER_ADMIN'],['COLLEGE_ADMIN'],['NON_TEACHING','STUDENT'],['ACCOUNTANT_FEE_COLLECTOR']])
    assert.deepEqual(check({ roleCodes }), {})
})
test('stale, wrong college, preview and missing access fail closed', () => {
  assert.deepEqual(check({},119), {})
  assert.deepEqual(check({},118,'loading'), {})
  assert.deepEqual(check({},118,'ready',true), {})
  assert.equal(check({ accountantAccess: undefined }).recordPayment, false)
  assert.equal(check({ permissions: {} }).salaryEdit, false)
  assert.equal(check({ accountantAccess: { fees:true, recordPayment:false, create:true } }).recordPayment, false)
})
