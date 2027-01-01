import test from 'node:test'
import assert from 'node:assert/strict'
import { assignedPermissions, canViewScreen, requireAssignedPermissions, requiredActionForScreen } from './screenPermissions.js'

test('settings container accepts existing configuration access without granting other configuration routes', () => {
  for (const path of ['/settings', '/settings/', '/global-settings', '/settings/academic-context', '/settings/configuration', '/settings/number-series', '/settings/number-series/student-admission/edit']) {
    assert.equal(canViewScreen(path, 'admin', { colleges: { view: true } }), true)
    assert.equal(canViewScreen(path, 'admin', { academic_years: { view: true } }), true)
    assert.equal(canViewScreen(path, 'admin', { academic_settings: { view: true } }), true)
    assert.equal(canViewScreen(path, 'admin', {}), false)
  }
  assert.equal(canViewScreen('/academic-year-management', 'admin', { colleges: { view: true } }), false)
  assert.equal(canViewScreen('/college-institution-management', 'admin', { academic_years: { view: true } }), false)
  assert.equal(requiredActionForScreen('/settings/number-series/student-admission/edit'), 'view')
  assert.equal(requiredActionForScreen('/student-management/admissions/7/edit'), 'edit')
})

test('employees can open only their own known workspace screens without admin permissions', () => {
  for (const screen of ['dashboard', 'students', 'subjects', 'attendance', 'my-attendance', 'marks', 'timetable', 'materials', 'leave', 'events', 'profile', 'notifications']) {
    assert.equal(canViewScreen(`/faculty-portal/${screen}`, 'faculty', {}), true)
    assert.equal(canViewScreen(`/faculty-portal/${screen}`, 'staff', {}), false)
  }
  assert.equal(canViewScreen('/faculty-portal/placements', 'faculty', {}), false)
  for (const screen of ['dashboard', 'my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'documents', 'payroll', 'my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'practical-support', 'safety-inspection', 'laboratory-operations', 'hod-inventory', 'examination-inventory', 'placement-inventory', 'hostel-blocks', 'hostel-rooms', 'hostel-residents', 'hostel-allocations', 'hostel-attendance', 'hostel-outpasses', 'hostel-visitors', 'hostel-mess', 'hostel-complaints', 'hostel-fees', 'hostel-notices', 'hostel-reports', 'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-structures', 'payment-plans', 'scholarships', 'refunds', 'expenses', 'procurement', 'vendors', 'staff-claims', 'budgets', 'general-ledger', 'trial-balance', 'funds-grants', 'utilization-certificates', 'cashbook', 'investments', 'reconciliation', 'tax-compliance', 'financial-statements', 'income-expenditure', 'balance-sheet', 'cash-flow', 'audit-findings', 'asset-register', 'fee-reports', 'attendance-leave']) {
    assert.equal(canViewScreen(`/staff-portal/${screen}`, 'staff', {}), true)
    assert.equal(canViewScreen(`/staff-portal/${screen}`, 'faculty', {}), false)
  }
  assert.equal(canViewScreen('/staff-portal/unknown', 'staff', {}), false)
  assert.equal(canViewScreen('/staff-portal/exam-management', 'staff', {}), false)
  assert.equal(canViewScreen('/staff-portal/exam-management', 'staff', { examinations: { view: true } }), true)
  for (const screen of [
    'exam-management', 'exam-scheduling', 'exam-student-administration',
    'exam-staff-invigilation', 'exam-day-operations', 'exam-evaluation-results',
    'exam-examinations', 'exam-calendar', 'exam-timetable',
    'exam-subject-mapping', 'exam-registration', 'exam-student-records',
    'exam-halls', 'exam-seating', 'exam-staff-directory', 'exam-invigilation',
    'exam-duty-schedule', 'exam-attendance', 'exam-monitoring', 'exam-incidents',
    'exam-evaluation', 'exam-results', 'exam-reports',
  ]) {
    assert.equal(canViewScreen(`/staff-portal/${screen}`, 'staff', { examinations: { view: true } }), true)
  }
  assert.equal(canViewScreen('/staff-portal/exam-management', 'faculty', { examinations: { view: true } }), false)
  assert.equal(canViewScreen('/roles-designations', 'staff', {}), false)
  assert.equal(canViewScreen('/student-management/profiles', 'faculty', {}), false)
})

test('only assigned active roles grant explicit view access, including serialized matrices', () => {
  const rows = [
    { roleCode: 'FACULTY', permissions: '{"marks":{"view":true},"fees":{"view":false,"edit":true}}' },
    { roleCode: 'HOD', permissions: { student_profiles: { view: true } } },
    { roleCode: 'OTHER', permissions: { fees: { view: true } } },
    { roleCode: 'OLD', status: 0, permissions: { fees: { view: true } } },
  ]
  const permissions = assignedPermissions(rows, ['Faculty', 'HOD', 'OLD'])
  assert.equal(canViewScreen('/faculty-portal/marks', 'faculty', permissions), true)
  assert.equal(canViewScreen('/faculty-portal/students', 'faculty', permissions), true)
  assert.equal(canViewScreen('/fees', 'faculty', permissions), false)
  assert.equal(permissions.fees.edit, false)
  assert.equal(canViewScreen('/faculty-portal/materials', 'faculty', permissions), true)
})

test('students are restricted to their portal even when granted administrative module permissions', () => {
  const permissions = { student_profiles: { view: true }, subjects: { view: true }, fees: { view: true } }
  assert.equal(canViewScreen('/student-portal/subjects', 'student', permissions), true)
  assert.equal(canViewScreen('/student-portal/fees', 'student', permissions), true)
  assert.equal(canViewScreen('/student-management/profiles', 'student', permissions), false)
  assert.equal(canViewScreen('/faculty-portal/subjects', 'student', permissions), false)
  assert.equal(canViewScreen('/student-portal/results', 'student', permissions), false)
  assert.equal(canViewScreen('/student-portal/dashboard', 'student', {}), false)
  assert.equal(canViewScreen('/student-portal/dashboard', 'student', { dashboard: { view: true } }), true)
})

test('nested module URLs obey the same permissions and unknown routes are denied', () => {
  assert.equal(canViewScreen('/marks-management/edit-marks', 'faculty', { marks: { view: true } }), true)
  assert.equal(canViewScreen('/marks-management/edit-marks', 'faculty', {}), false)
  assert.equal(canViewScreen('/unknown', 'faculty', {}), false)
  assert.equal(canViewScreen('/roles-designations', 'admin', {}), false)
})

test('the current backend role DTO without permissions is identified as a configuration error', () => {
  const backendRoles = [{ role_id: 4, roleName: 'Teaching Faculty', roleCode: 'TEACHING_FACULTY', status: 1 }]
  assert.throws(() => requireAssignedPermissions(backendRoles, ['TEACHING_FACULTY']), /did not return screen permissions/)
})

test('empty administrative policies do not grant shared module access', () => {
  assert.throws(() => requireAssignedPermissions([{ roleCode: 'FACULTY', status: true, permissions: { dashboard: { view: false }, subjects: { view: false } } }], ['FACULTY']), /FACULTY.*no enabled screen permissions/)
  assert.throws(() => requireAssignedPermissions([{ roleCode: 'FACULTY', status: 1, permissions: {} }], ['FACULTY']), /no enabled screen permissions/)
  const permissions = assignedPermissions([{ roleCode: 'FACULTY', status: 1, permissions: {} }], ['FACULTY'])
  assert.equal(canViewScreen('/faculty-portal/dashboard', 'faculty', permissions), true)
  assert.equal(canViewScreen('/faculty-portal/marks', 'faculty', permissions), true)
  assert.equal(canViewScreen('/fees', 'faculty', permissions), false)
})

test('a valid policy and personal workspace access coexist', () => {
  const permissions = requireAssignedPermissions([{ roleCode: 'TEACHING_FACULTY', permissions: '{"dashboard":{"view":true},"my_profile":{"view":true}}' }], ['TEACHING_FACULTY'])
  assert.equal(canViewScreen('/faculty-portal/dashboard', 'faculty', permissions), true)
  assert.equal(canViewScreen('/faculty-portal/profile', 'faculty', permissions), true)
  assert.equal(canViewScreen('/faculty-portal/marks', 'faculty', permissions), true)
})

test('student placement dashboard and training resources are self-service portal screens', () => {
  assert.equal(canViewScreen('/student-portal/placements', 'student', {}), true)
  assert.equal(canViewScreen('/student-portal/placement-training-resources', 'student', {}), true)
  assert.equal(canViewScreen('/student-portal/placement-training-resources', 'faculty', {}), false)
})

test('personal attendance belongs to the faculty workspace', () => {
  assert.equal(canViewScreen('/faculty-portal/my-attendance', 'faculty', { faculty_attendance: { view: true } }), true)
  assert.equal(canViewScreen('/faculty-portal/my-attendance', 'faculty', { student_attendance: { view: true } }), true)
})

test('unmapped and malformed assigned policies produce recoverable configuration errors', () => {
  assert.throws(() => requireAssignedPermissions([], ['FACULTY']), /No active role configuration/)
  assert.throws(() => requireAssignedPermissions([{ roleCode: 'FACULTY', permissions: 'invalid json' }], ['FACULTY']), /invalid permissions/)
})

