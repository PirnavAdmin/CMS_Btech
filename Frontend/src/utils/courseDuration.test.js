import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateCourseBatch, normalizedCourseDurationYears } from './courseDuration.js'

test('calculates batches from configured course duration', () => {
  assert.equal(calculateCourseBatch('2026-27', { durationYears: 4 }), '2026-2030')
  assert.equal(calculateCourseBatch('2026-27', { durationYears: 3 }), '2026-2029')
  assert.equal(calculateCourseBatch('2026-27', { durationYears: 2 }), '2026-2028')
  assert.equal(calculateCourseBatch('2027-06-01T00:00:00', { durationYears: 3 }), '2027-2030')
  assert.equal(calculateCourseBatch('2026', { durationYears: 11 }), '2026-2037')
})

test('uses configured years before normalized duration fields', () => {
  assert.equal(normalizedCourseDurationYears({ durationYears: 3, durationUnit: 'months' }), 3)
  assert.equal(normalizedCourseDurationYears({ durationValue: 3 }), 3)
  assert.equal(normalizedCourseDurationYears({ duration: '24 months' }), 2)
  assert.equal(normalizedCourseDurationYears({ durationValue: 6, durationUnit: 'semesters' }), 3)
  assert.equal(normalizedCourseDurationYears({}), 0)
  assert.equal(calculateCourseBatch('2026', { totalSemesters: 8 }), '')
  assert.equal(calculateCourseBatch('2026', { durationYears: 0, durationValue: 4 }), '')
  assert.equal(calculateCourseBatch('', { durationYears: 3 }), '')
})
