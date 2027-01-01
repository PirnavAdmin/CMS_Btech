// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const { getSchedules, getBySchedule, saveBySchedule } = vi.hoisted(() => ({
  getSchedules: vi.fn(),
  getBySchedule: vi.fn(),
  saveBySchedule: vi.fn(),
}))

vi.mock('../../api/apiEndpoints', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    examAttendanceApi: { getSchedules, getBySchedule, saveBySchedule },
  }
})

import { ExamAttendanceScreen } from './ExaminationDedicatedScreens.jsx'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('attendance register summarizes, filters, edits, and saves the selected session', async () => {
  getSchedules.mockResolvedValue([
    { scheduleId: 9, examName: 'Midterm Examination', subjectName: 'Networks' },
  ])
  getBySchedule.mockResolvedValue([
    { studentId: 12, studentCode: 'CSE-012', fullName: 'Kiran Das' },
    { studentId: 13, studentCode: 'CSE-013', fullName: 'Mina Rao' },
  ])
  saveBySchedule.mockResolvedValue({ savedCount: 1 })

  render(<ExamAttendanceScreen />)

  expect(await screen.findByText('Kiran Das')).toBeTruthy()
  expect(screen.getByRole('option', { name: /Midterm Examination/ })).toBeTruthy()
  const summary = screen.getByLabelText('Attendance summary')
  expect(within(summary).getByText('Total students').nextElementSibling.textContent).toBe('2')

  fireEvent.change(screen.getByLabelText('Attendance status for Kiran Das'), {
    target: { value: 'ABSENT' },
  })
  expect(screen.getByRole('button', { name: 'Save attendance' }).disabled).toBe(false)

  fireEvent.change(screen.getByLabelText('Search students'), {
    target: { value: 'CSE-013' },
  })
  expect(screen.getByText('Mina Rao')).toBeTruthy()
  expect(screen.queryByText('Kiran Das')).toBeNull()
  fireEvent.change(screen.getByLabelText('Search students'), { target: { value: '' } })

  fireEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
  expect(saveBySchedule).toHaveBeenCalledWith('9', {
    attendance: [{ studentId: 12, attendanceStatus: 'ABSENT', remarks: '' }],
  })
  expect(await screen.findByText('Attendance saved successfully for 1 student(s).')).toBeTruthy()
})
