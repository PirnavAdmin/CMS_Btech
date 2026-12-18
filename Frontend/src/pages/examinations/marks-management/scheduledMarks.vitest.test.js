import { expect, test } from 'vitest'
import { scheduledMarks } from './scheduledMarks'

const selection = { subjectId: '5', sectionId: '2' }
const shared = { subjectId: 5, sectionId: null, maximumMarks: '75.00', passingMarks: '30.00' }
const specific = { subjectId: 5, sectionId: 2, maximumMarks: 50, passingMarks: 0 }

test('uses the section schedule and preserves a zero passing mark', () => {
  expect(scheduledMarks([shared, specific], selection)).toEqual({ maximumMarks: 50, passingMarks: 0 })
})

test('falls back to a shared schedule and clears marks when the subject changes', () => {
  const rows = [shared, { ...specific, sectionId: 3 }]
  expect(scheduledMarks(rows, selection)).toEqual({ maximumMarks: 75, passingMarks: 30 })
  expect(scheduledMarks(rows, { ...selection, subjectId: 6 })).toBeNull()
})

test.each([
  [], [specific, specific], [{ ...specific, statusValue: 0 }], [{ ...specific, sectionId: 3 }],
  [{ ...specific, passingMarks: null }], [{ ...specific, passingMarks: 51 }],
].map(rows => [rows]))('rejects missing, ambiguous or invalid schedules %j', rows => {
  expect(scheduledMarks(rows, selection)).toBeNull()
})
