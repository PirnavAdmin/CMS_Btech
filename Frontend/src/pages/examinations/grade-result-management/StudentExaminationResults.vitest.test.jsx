import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import StudentExaminationResults from './StudentExaminationResults'
import { reportHtml, toCsv } from '../../../utils/exportUtils'

const mocks = vi.hoisted(() => ({ report: vi.fn(), review: vi.fn(), call: vi.fn(), list: vi.fn(), exportCsv: vi.fn(), printResults: vi.fn() }))

vi.mock('../../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../../../context/AcademicContext', () => ({
  useAcademic: () => ({ selectedCollegeId: 1, selectedAcademicYearId: 4, academicYears: [{ id: 4, name: '2026-27' }] }),
}))
vi.mock('../../../api/apiEndpoints', () => ({ marksApi: { studentReport: mocks.report } }))
vi.mock('../../../auth/auth', () => ({ getUserRole: () => 'admin' }))
vi.mock('../../../utils/exportUtils', async original => ({ ...await original(), exportToCsv: mocks.exportCsv, printResults: mocks.printResults }))
vi.mock('../../../services/scopedModulesService', () => ({
  call: mocks.call,
  rows: response => response.data,
  unwrap: response => response.data,
  list: mocks.list,
  scoped: (row, scope) => String(row.collegeId) === String(scope.collegeId),
  loadResultExaminations: async () => [{ examId: 3, examName: 'Lab Exam' }],
  loadResultCandidates: vi.fn(),
  loadGradePolicy: vi.fn(),
  reviewExamResult: mocks.review,
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.list.mockResolvedValue([{ studentId: 2, collegeId: 1, fullName: 'Asha Rao', studentCode: '26CSE002' }])
})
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

test('the results register opens by default and pages, filters, and exports calculated results', async () => {
  mocks.call.mockResolvedValue({ data: Array.from({ length: 7 }, (_, index) => ({
    studentId: index + 1, studentName: `Student ${index + 1}`, rollNumber: `REG-${index + 1}`,
    examId: index < 5 ? 3 : 4, examName: index < 5 ? 'Lab Exam' : 'Mid Exam',
    academicYearId: index < 5 ? 4 : 5, academicYearName: index < 5 ? '2026-27' : '2025-26',
    marksObtained: 70, maximumMarks: 100, percentage: 70, overallGrade: 'B', resultStatus: index === 6 ? 'Failed' : 'Passed',
  })) })

  render(<MemoryRouter initialEntries={['/results']}><StudentExaminationResults /></MemoryRouter>)

  expect(await screen.findByText('Showing 1–5 of 7')).toBeTruthy()
  expect(screen.getByRole('searchbox', { name: 'Student name or roll number' })).toBeTruthy()
  const summary = screen.getByLabelText('Results summary')
  expect(summary.textContent).toBe('7Results6Passed1Failed')
  expect(screen.getAllByRole('cell', { name: 'B' })).toHaveLength(5)
  expect(screen.queryByRole('row', { name: /Student 6/ })).toBeNull()
  expect(mocks.call.mock.calls[0][0]).toBe('results/register')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByText('Showing 6–7 of 7')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'View result for Student 6, Mid Exam' }).getAttribute('href')).toContain('academicYearId=5&view=official')

  const exportButton = screen.getByRole('button', { name: 'Export Examination results' })
  fireEvent.click(exportButton)
  expect(screen.getByText('All matching results (7)')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
  const { rows: allRows, columns } = mocks.exportCsv.mock.lastCall[0]
  const csv = toCsv(allRows, columns)
  expect(csv.split('\r\n')).toHaveLength(8)
  expect(csv).toContain('"Student 1","REG-1","Lab Exam","2026-27","70 / 100","70%","B","Passed"')
  expect(csv).toContain('"Student 7","REG-7","Mid Exam","2025-26","70 / 100","70%","B","Failed"')
  await waitFor(() => expect(exportButton.disabled).toBe(false))

  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Academic year' }), { target: { value: '4' } })
  expect(screen.getByText('Showing 1–5 of 5')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: 'Examination' }), { target: { value: '3' } })
  fireEvent.change(screen.getByRole('searchbox', { name: 'Student name or roll number' }), { target: { value: 'REG-2' } })
  expect(screen.getByText('Showing 1–1 of 1')).toBeTruthy()
  fireEvent.click(exportButton)
  fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
  expect(mocks.exportCsv).toHaveBeenLastCalledWith(expect.objectContaining({
    rows: [expect.objectContaining({ studentName: 'Student 2', examName: 'Lab Exam' })],
  }))
  await waitFor(() => expect(exportButton.disabled).toBe(false))
  fireEvent.click(exportButton)
  fireEvent.click(screen.getByRole('button', { name: 'Print / Save as PDF' }))
  const print = reportHtml(mocks.printResults.mock.lastCall[0])
  expect(print).toContain('<td>Student 2</td><td>REG-2</td><td>Lab Exam</td>')
  expect(print).not.toContain('<td>Student 1</td>')
  fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Result status' }), { target: { value: 'Failed' } })
  expect(screen.getByRole('row', { name: /Student 7.*Failed/ })).toBeTruthy()
  expect(summary.textContent).toBe('1Matching results0Passed1Failed')
})

test('completed results show compact grades in the register and preserve preview labels in print', async () => {
  const exam = { examId: 3, examName: 'Lab Exam', academicYearId: 4 }
  mocks.call.mockResolvedValue({ data: [
    { ...exam, studentId: 1, studentName: 'Asha', percentage: 97, overallGrade: null, resultStatus: 'Passed' },
    { ...exam, studentId: 2, studentName: 'Ravi', percentage: 50, overallGrade: '', resultStatus: 'Passed' },
    { ...exam, studentId: 3, studentName: 'Meera', percentage: 90, resultStatus: 'Withheld' },
  ] })
  mocks.list.mockResolvedValue([
    { collegeId: 1, academicYearId: 4, bands: [{ grade: 'DIST', min: 90, max: 100 }] },
    { collegeId: 2, academicYearId: 4, bands: [{ grade: 'Other', min: 0, max: 100 }] },
  ])

  render(<MemoryRouter initialEntries={['/results']}><StudentExaminationResults /></MemoryRouter>)

  const resultRows = await screen.findAllByRole('row', { name: /Asha|Ravi|Meera/ })
  expect(resultRows.map(row => row.querySelector('[data-label="Grade"]').textContent)).toEqual([
    'DIST', 'B', '—',
  ])
  expect(resultRows[1].querySelector('[data-label="Grade"]').getAttribute('aria-description'))
    .toBe('Estimated using the default 10-point grading scale')
  fireEvent.click(screen.getByRole('button', { name: 'Export Examination results' }))
  fireEvent.click(screen.getByRole('button', { name: 'Print / Save as PDF' }))
  const print = reportHtml(mocks.printResults.mock.lastCall[0])
  expect(print).toContain('<td>DIST (preview)</td><td>Passed</td>')
  expect(print).toContain('<td>B (default scale preview)</td><td>Passed</td>')
})

test('the older API still shows published grades and available approved marks', async () => {
  const exam = { collegeId: 1, examId: 3, examName: 'Lab Exam', academicYearId: 4, academicYearName: '2026-27' }
  mocks.call.mockRejectedValue(Object.assign(new Error('Record not found.'), { status: 404 }))
  mocks.list.mockImplementation(async path => ({
    results: [{ ...exam, studentId: 2, status: 'Published', overallGrade: 'B', records: [{ studentName: 'Asha', rollNumber: 'A2', totalMarks: 70, maximumMarks: 100 }] }],
    exams: [exam],
    marks: [
      { ...exam, studentId: 2, studentName: 'Asha', workflowStatus: 'APPROVED', marksObtained: 95, maxMarks: 100 },
      { ...exam, studentId: 3, studentName: 'Ravi', studentCode: 'R3', workflowStatus: 'APPROVED', marksObtained: 95, maxMarks: 100 },
      { ...exam, studentId: 4, studentName: 'Draft Record', workflowStatus: 'DRAFT', marksObtained: 95, maxMarks: 100 },
    ],
    'grade-policies': [{ ...exam, bands: [{ grade: 'A', min: 90, max: 100 }] }],
  }[path] || []))
  render(<MemoryRouter initialEntries={['/results']}><StudentExaminationResults /></MemoryRouter>)

  const published = await screen.findByRole('row', { name: /Asha.*Published/ })
  expect(published.querySelector('[data-label="Marks"]').textContent).toBe('70 / 100')
  expect(published.querySelector('[data-label="Grade"]').textContent).toBe('B')
  const approved = screen.getByRole('row', { name: /Ravi.*Approved marks/ })
  expect(approved.querySelector('[data-label="Marks"]').textContent).toBe('95 / 100')
  expect(approved.querySelector('[data-label="Grade"]').textContent).toBe('A')
  expect(screen.queryByText('Draft Record')).toBeNull()
  expect(screen.getByRole('link', { name: 'View result for Ravi, Lab Exam' }).getAttribute('href')).toContain('view=approved')
})

test.each([
  { rules: [], expected: ['B', 'O', 'O'] },
  { rules: [{ collegeId: 1, gradeId: 1, gradeCode: 'DIST', minPercentage: 90, maxPercentage: 100, status: 1 }], expected: ['B', 'DIST', 'DIST'] },
])('fills approved grades using configured college rules or the default scale', async ({ rules, expected }) => {
  const exam = { collegeId: 1, examId: 3, examName: 'Lab Exam', academicYearId: 4, academicYearName: '2026-27' }
  mocks.call.mockRejectedValue(Object.assign(new Error('Record not found.'), { status: 404 }))
  mocks.list.mockImplementation(async path => ({
    exams: [exam],
    marks: [
      { ...exam, studentId: 1, studentName: 'Student One', workflowStatus: 'APPROVED', marksObtained: 50, maxMarks: 100 },
      { ...exam, studentId: 2, studentName: 'Student Two', workflowStatus: 'APPROVED', marksObtained: 38, maxMarks: 40 },
      { ...exam, studentId: 3, studentName: 'Student Three', workflowStatus: 'APPROVED', marksObtained: 196, maxMarks: 200 },
    ],
    grades: rules,
  }[path] || []))

  render(<MemoryRouter initialEntries={['/results']}><StudentExaminationResults /></MemoryRouter>)

  const resultRows = await screen.findAllByRole('row', { name: /Student (One|Two|Three)/ })
  expect(resultRows.map(row => row.querySelector('[data-label="Grade"]').textContent.trim())).toEqual(expected)
  fireEvent.click(screen.getByRole('button', { name: 'Export Examination results' }))
  fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
  const { rows, columns } = mocks.exportCsv.mock.lastCall[0]
  expect(toCsv(rows, columns)).toContain('"B (default scale preview)","Approved marks"')
})

test('register detail links read the stored official result without recalculating', async () => {
  mocks.call.mockResolvedValue({ data: { examId: 3, studentId: 2, subjects: [{ subjectName: 'Programming Lab', grade: 'A', marksObtained: 70, maximumMarks: 100 }] } })
  render(<MemoryRouter initialEntries={['/results?examId=3&studentId=2&academicYearId=4&view=official']}><StudentExaminationResults /></MemoryRouter>)

  expect(await screen.findByRole('row', { name: /Programming Lab.*70 \/ 100.*A/ })).toBeTruthy()
  expect(mocks.call).toHaveBeenCalledExactlyOnceWith('results/student/2/exam/3')
  expect(mocks.report).not.toHaveBeenCalled()
  expect(mocks.review).not.toHaveBeenCalled()
})
