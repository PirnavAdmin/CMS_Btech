import test from 'node:test'
import assert from 'node:assert/strict'
import { isCheckInDateAllowed, paginateAttendanceRecords, summarizeAttendance } from './staffAttendanceUtils.js'

test('attendance summary credits present, late and half-day statuses and counts elapsed working days', () => {
  assert.deepEqual(summarizeAttendance({
    present: 8,
    late: 2,
    halfDay: 1,
    absent: 1,
    lop: 1,
    leave: 2,
    notMarked: 3,
    weeklyOff: 4,
    holiday: 1,
  }), { presentDays: 10.5, absentDays: 2, leaveDays: 2, totalWorkingDays: 18 })
})

test('attendance pagination returns the requested slice and clamps both page boundaries', () => {
  const records = Array.from({ length: 12 }, (_, index) => `record-${index + 1}`)
  assert.deepEqual(paginateAttendanceRecords(records, 2, 5), {
    page: 2,
    totalPages: 3,
    rows: ['record-6', 'record-7', 'record-8', 'record-9', 'record-10'],
    firstRecord: 6,
    lastRecord: 10,
  })
  assert.equal(paginateAttendanceRecords(records, 0, 5).page, 1)
  assert.deepEqual(paginateAttendanceRecords(records, 99, 5).rows, ['record-11', 'record-12'])
  assert.equal(paginateAttendanceRecords([], 1, 5).firstRecord, 0)
})

test('check-in accepts only the exact current local date', () => {
  const today = '2026-11-30'
  assert.equal(isCheckInDateAllowed(today, today), true)
  assert.equal(isCheckInDateAllowed('2026-12-01', today), false)
  assert.equal(isCheckInDateAllowed('2026-11-29', today), false)
  assert.equal(isCheckInDateAllowed('not-a-date', today), false)
})
