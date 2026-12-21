// Exercise the production authorization SELECTs against disposable data only.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const source = readFileSync(new URL('../../Middleware/StaffWorkspace.cs', import.meta.url), 'utf8')
const [designation, grants] = [...source.matchAll(/const string sql = """([\s\S]*?)"""/g)].map(match => match[1])
function scope(change = '', collegeId = 118) {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(`
      CREATE TABLE users AS SELECT 90 user_id,118 college_id,1 status,NULL deleted_at;
      CREATE TABLE employee_profiles AS SELECT 78 employee_profile_id,90 user_id,1 status,NULL deleted_at;
      CREATE TABLE faculty AS SELECT 78 employee_profile_id,90 user_id,118 college_id,'Accountant' designation,1 status,NULL deleted_at;
      CREATE TABLE staff_access_profiles(employee_profile_id,designation_id,status);
      CREATE TABLE designations(designation_id,college_id,title,status,deleted_at);
      CREATE TABLE user_roles AS SELECT 90 user_id,8 role_id,1 status,NULL removed_at;
      CREATE TABLE roles AS SELECT 8 role_id,NULL college_id,'NON_TEACHING' role_code,1 status,NULL deleted_at;
      CREATE TABLE role_permissions(role_id,college_id,module_key,can_view);
      INSERT INTO role_permissions VALUES(8,NULL,'fees',0),(8,118,'fees',1),(8,118,'faculty_payroll',1);
      CREATE TABLE permission_modules AS SELECT 'fees' module_key,1 status UNION ALL SELECT 'faculty_payroll',1;
      CREATE TABLE user_module_permissions(user_id,college_id,module_key,can_view,can_create,can_edit,can_export);
    `)
    db.exec(change)
    const params = { userId: 90, collegeId }
    const assigned = db.prepare(designation).all(params).map(Object.values).flat()
    const modules = db.prepare(grants).all(params)
    return { assigned, fees: modules.find(row => row.ModuleKey === 'fees'), payroll: modules.find(row => row.ModuleKey === 'faculty_payroll') }
  } finally { db.close() }
}

test('active college roster and college-scoped NON_TEACHING view work without role 13', () => {
  const { assigned, fees, payroll } = scope()
  assert.deepEqual(assigned, ['Accountant'])
  assert.equal(fees.CanCreate, 1)
  assert.equal(payroll.CanEdit, 1)
})
test('authoritative admin assignment wins over older roster', () => {
  assert.deepEqual(scope("INSERT INTO staff_access_profiles VALUES(78,1,1); INSERT INTO designations VALUES(1,118,'HR',1,NULL)").assigned, ['HR'])
})
test('foreign assignment cannot fall back to the roster', () => {
  assert.deepEqual(scope("INSERT INTO staff_access_profiles VALUES(78,1,1); INSERT INTO designations VALUES(1,119,'Accountant',1,NULL)").assigned,[null])
})
test('wrong college cannot resolve user', () => assert.deepEqual(scope('',119).assigned, []))
for (const change of ['UPDATE faculty SET college_id=119','UPDATE faculty SET status=0',
  'UPDATE faculty SET user_id=91','UPDATE employee_profiles SET deleted_at=1','UPDATE users SET status=0',
  'INSERT INTO staff_access_profiles VALUES(78,1,0)'])
  test(change, () => assert.ok(!scope(change).assigned.includes('Accountant')))
for (const change of ["UPDATE roles SET role_code='ACCOUNTANT_FEE_COLLECTOR'",'UPDATE roles SET status=0',
  'UPDATE roles SET college_id=119','UPDATE user_roles SET removed_at=1','UPDATE permission_modules SET status=0',
  'UPDATE role_permissions SET can_view=1 WHERE college_id IS NULL; UPDATE role_permissions SET can_view=0 WHERE college_id=118',
  "INSERT INTO user_module_permissions VALUES(90,118,'fees',0,1,1,1)"])
  test(change, () => assert.equal(scope(change).fees, undefined))
test('user restrictions narrow payment, payroll and other writes separately', () => {
  const { fees, payroll } = scope("INSERT INTO user_module_permissions VALUES(90,118,'fees',1,1,0,0),(90,118,'fee_payments',1,0,0,0),(90,118,'faculty_payroll',1,0,1,0)")
  assert.equal(fees.PaymentAllowed,0)
  assert.equal(fees.CanEdit,0)
  assert.equal(payroll.CanCreate,0)
  assert.equal(payroll.CanEdit,1)
  assert.equal(payroll.CanExport,0)
})
