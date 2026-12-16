import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import StudentExaminationResults from './StudentExaminationResults'

const mocks = vi.hoisted(() => ({ report: vi.fn(), review: vi.fn() }))

vi.mock('../../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../../../context/AcademicContext', () => ({
  useAcademic: () => ({ selectedCollegeId: 1, selectedAcademicYearId: 4, academicYears: [{ id: 4, name: '2026-27' }] }),
}))
vi.mock('../../../api/apiEndpoints', () => ({ marksApi: { studentReport: mocks.report } }))
vi.mock('../../../services/scopedModulesService', () => ({
  list: async () => [{ studentId: 2, collegeId: 1, fullName: 'Asha Rao', studentCode: '26CSE002' }],
  loadResultExaminations: async () => [{ examId: 3, examName: 'Lab Exam' }],
  loadResultCandidates: vi.fn(),
  loadGradePolicy: vi.fn(),
  reviewExamResult: mocks.review,
}))

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

test('a link from Marks Entry displays approved marks without calculating a result', async () => {
  mocks.report.mockResolvedValue({
    examId: 3, studentId: 2,
    subjects: [{ subjectId: 5, subjectName: 'Programming Lab', subjectCode: 'PPS', marksObtained: 70, maxMarks: 100, percentage: 70 }],
  })

  render(<MemoryRouter initialEntries={['/results?examId=3&studentId=2']}><StudentExaminationResults /></MemoryRouter>)

  expect(await screen.findByRole('row', { name: /Programming Lab.*70 \/ 100/ })).toBeTruthy()
  expect(screen.getByRole('combobox', { name: 'Student Name or Roll Number' }).value).toBe('Asha Rao · 26CSE002')
  expect(screen.getByRole('combobox', { name: 'Examination' }).value).toBe('3')
  expect(mocks.report).toHaveBeenCalledExactlyOnceWith({ examId: '3', studentId: '2' })
  expect(mocks.review).not.toHaveBeenCalled()
})

test('a linked examination outside the selected scope cannot load a report', async () => {
  render(<MemoryRouter initialEntries={['/results?examId=9&studentId=2']}><StudentExaminationResults /></MemoryRouter>)

  expect((await screen.findByRole('alert')).textContent).toContain('The linked examination is unavailable')
  expect(mocks.report).not.toHaveBeenCalled()
})
