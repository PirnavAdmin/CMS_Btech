import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import TimetableScheduleAnalysis from '../pages/timetable/TimetableScheduleAnalysis'

afterEach(cleanup)

test('counts teaching periods in a multi-period block and excludes invalid entries from capacity', () => {
  const scope = { courseId: 1, branchId: 2, semesterId: 3, sectionId: 4 }
  const table = {
    ...scope,
    id: 5,
    planning: {
      calendar: { workingDays: ['MONDAY', 'TUESDAY'] },
      periods: [
        { type: 'class', startTime: '09:00', endTime: '10:00' },
        { type: 'class', startTime: '10:00', endTime: '11:00' },
        { type: 'break', startTime: '11:00', endTime: '11:30' },
      ],
      rooms: ['text:room 1'],
      requirements: { 6: { blockSize: 2 } },
    },
  }
  const sources = {
    sections: [{ ...scope, id: 4, room: 'Room 1' }],
    rooms: [],
    subjects: [
      { ...scope, id: 6, name: 'Programming' },
      { ...scope, id: 7, name: 'Mathematics' },
    ],
    allocations: [
      { ...scope, subjectId: 6, facultyId: 8, periodsPerWeek: 2 },
      { ...scope, subjectId: 7, facultyId: 8, periodsPerWeek: 1 },
    ],
    faculty: [{ id: 8, name: 'Faculty One' }],
  }
  const rows = [
    { ...scope, id: 9, timetableId: 5, subjectId: 6, facultyId: 8, classroom: 'Room 1', dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '11:00' },
    { ...scope, id: 10, timetableId: 5, subjectId: 7, facultyId: 8, classroom: 'Room 1', dayOfWeek: 'TUESDAY', startTime: '11:00', endTime: '11:30' },
  ]

  const inspect = vi.fn()
  render(<TimetableScheduleAnalysis table={table} sources={sources} rows={rows} entries={rows} conflicts={[]} onInspectEntry={inspect} />)

  const load = screen.getByRole('region', { name: 'Weekly section load' })
  expect(within(load).getByRole('meter', { name: 'MONDAY teaching periods used' }).value).toBe(2)
  expect(within(load).getByRole('meter', { name: 'TUESDAY teaching periods used' }).value).toBe(0)
  expect(within(load).getByText('50% used')).toBeTruthy()
  expect(screen.getByText('67%')).toBeTruthy()
  fireEvent.click(screen.getByText('1 scheduled entry was excluded'))
  expect(screen.getByText('Classes cannot overlap Break or Lunch.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Open entry' }))
  expect(inspect).toHaveBeenCalledWith(rows[1])

  const coverage = screen.getByRole('region', { name: 'Weekly subject coverage' })
  fireEvent.click(within(coverage).getByRole('button', { name: 'Needs attention (1)' }))
  expect(within(coverage).getByText('Programming').closest('li').dataset.filtered).toBe('true')
  expect(within(coverage).getByText('Mathematics').closest('li').dataset.filtered).toBe('false')
})
