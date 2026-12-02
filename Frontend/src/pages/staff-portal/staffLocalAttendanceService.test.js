import test from 'node:test'
import assert from 'node:assert/strict'

const values = new Map()
globalThis.window = {
  localStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  },
  sessionStorage: null,
}

const {
  STAFF_ATTENDANCE_STORAGE_KEY,
  buildLocalMonthlyAttendance,
  getLocalAttendanceSnapshot,
  formatEmployeeShift,
  recordLocalCheckIn,
  recordLocalCheckOut,
  resolveLocalStaffEmployee,
} = await import('./staffLocalAttendanceService.js')

const employee = resolveLocalStaffEmployee({
  userId: 'staff-42', employeeId: 'NTS-TEST-42', email: 'staff42@pirnav.edu', name: 'Test Staff',
  designation: 'Administrative Assistant',
})

test('shift formatting renders object fields as text and handles missing fields safely', () => {
  assert.equal(formatEmployeeShift({ name: 'General Shift', start: '09:00', end: '17:00' }), 'General Shift (09:00 AM – 05:00 PM)')
  assert.equal(formatEmployeeShift({ name: 'Partial Shift' }), 'Partial Shift (Time unavailable – Time unavailable)')
  assert.equal(formatEmployeeShift(null), 'No active shift assigned')
})

test('attendance punches persist through snapshot reload and prevent duplicate punches', () => {
  values.clear()
  const checkInAt = new Date(2026, 11, 1, 8, 55, 0)
  const before = getLocalAttendanceSnapshot({ monthKey: '2026-12', now: checkInAt, identity: { userId: 'staff-42', employeeId: employee.employeeId, email: employee.email, name: employee.name, designation: employee.designation } })
  assert.equal(before.todayAttendance.checkedIn, false)

  recordLocalCheckIn(employee, checkInAt)
  const afterCheckIn = getLocalAttendanceSnapshot({ monthKey: '2026-12', now: checkInAt, identity: { userId: 'staff-42', employeeId: employee.employeeId, email: employee.email, name: employee.name, designation: employee.designation } })
  assert.equal(afterCheckIn.todayAttendance.checkedIn, true)
  assert.equal(afterCheckIn.todayAttendance.rawCheckIn, checkInAt.toISOString())
  assert.throws(() => recordLocalCheckIn(employee, checkInAt), /already checked in/)

  const checkOutAt = new Date(2026, 11, 1, 17, 0, 0)
  recordLocalCheckOut(employee, checkOutAt)
  const afterCheckOut = getLocalAttendanceSnapshot({ monthKey: '2026-12', now: checkOutAt, identity: { userId: 'staff-42', employeeId: employee.employeeId, email: employee.email, name: employee.name, designation: employee.designation } })
  assert.equal(afterCheckOut.todayAttendance.checkedOut, true)
  assert.equal(afterCheckOut.todayAttendance.workedHours, '8h 05m')
  assert.throws(() => recordLocalCheckOut(employee, checkOutAt), /already checked out/)
  assert.ok(JSON.parse(values.get(STAFF_ATTENDANCE_STORAGE_KEY)).employees)
})

test('employee attendance storage is isolated and seeded records respect DOJ and nonworking dates', () => {
  const otherEmployee = resolveLocalStaffEmployee({ userId: 'staff-43', employeeId: 'NTS-TEST-43', email: 'staff43@pirnav.edu', name: 'Other Staff' })
  const snapshot = getLocalAttendanceSnapshot({ monthKey: '2026-12', now: new Date(2026, 11, 1, 12), identity: { userId: 'staff-43', employeeId: otherEmployee.employeeId, email: otherEmployee.email, name: otherEmployee.name } })
  const store = JSON.parse(values.get(STAFF_ATTENDANCE_STORAGE_KEY))
  const accounts = Object.values(store.employees)
  assert.equal(accounts.length, 2)
  assert.ok(snapshot.rawAttendance.every(record => record.date >= otherEmployee.joiningDate))
  assert.equal(snapshot.attendanceMonth.records.find(record => record.date === '2026-12-06').status, 'Weekly off')
  assert.equal(snapshot.attendanceMonth.records.find(record => record.date === '2026-12-25').status, 'Holiday')
})

test('approved leave is counted separately and invalid local data is recovered safely', () => {
  const leaveSnapshot = getLocalAttendanceSnapshot({ monthKey: '2026-12', now: new Date(2026, 11, 1, 12), identity: { userId: 'leave-user', employeeId: 'NTS-LEAVE-1', email: 'leave@pirnav.edu', name: 'Leave Staff' } })
  const day = '2026-12-02'
  const monthly = buildLocalMonthlyAttendance(leaveSnapshot.identity, [
    { employeeId: leaveSnapshot.identity.employeeId, date: day, status: 'Leave', approved: true, leaveType: 'Casual Leave' },
  ], '2026-12', new Date(2026, 11, 10, 12))
  assert.equal(monthly.records.find(record => record.date === day).status, 'Leave')
  assert.equal(monthly.counts.leave, 1)

  values.set(STAFF_ATTENDANCE_STORAGE_KEY, '{invalid json')
  const recovered = getLocalAttendanceSnapshot({ monthKey: '2026-12', now: new Date(2026, 11, 1, 12), identity: { userId: 'recovery-user', employeeId: 'NTS-RECOVERY-1', email: 'recovery@pirnav.edu', name: 'Recovery Staff' } })
  assert.ok(recovered.rawAttendance.length > 0)
  assert.doesNotThrow(() => JSON.parse(values.get(STAFF_ATTENDANCE_STORAGE_KEY)))
})
