import React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import FacultyAssignmentsScreen from './FacultyAssignmentsScreen.jsx'
import { facultyNavigation } from '../../components/portals/portalNavigation.js'
import { facultyRoutes } from './routeConfig.js'
import { isPersonalWorkspace } from '../../auth/screenPermissions.js'
import { students } from './mock-data/students.js'

const STORAGE_KEY = 'pirnav-faculty-assignments-sample-v2'
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', '') } })
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open') } })
beforeEach(() => {
  localStorage.clear()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
function mount() { return render(<FacultyAssignmentsScreen />) }
function openCreate() { fireEvent.click(screen.getByRole('button', { name: /new assignment/i })) }
function fillRequiredAssignment(title = 'Graph Traversal Lab') {
  fireEvent.change(screen.getByLabelText('Assignment title'), { target: { value: title } })
  fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-12-20' } })
  fireEvent.change(screen.getByLabelText('Submission deadline'), { target: { value: '2026-12-22' } })
  const rosterFilter = screen.getByLabelText('Find students to assign')
  fireEvent.change(rosterFilter, { target: { value: '23CSE001' } })
  const studentLabel = screen.getByText('23CSE001').closest('label')
  fireEvent.click(within(studentLabel).getByRole('checkbox'))
}

test('faculty route and sidebar restore Assignments at the center of the existing navigation', () => {
  expect(facultyNavigation.findIndex(([key]) => key === 'assignments')).toBe(8)
  expect(facultyRoutes.some(route => route.path === '/faculty-portal/assignments' && route.screen === 'assignments')).toBe(true)
  expect(isPersonalWorkspace('/faculty-portal/assignments', 'faculty')).toBe(true)
  expect(isPersonalWorkspace('/student-portal/assignments', 'student')).toBe(false)
})

test('sample assignment CRUD, publishing, search, filters, and storage stay dynamic', async () => {
  mount()
  expect(screen.getByText('Data Structures Problem Set')).toBeTruthy()
  expect(screen.getByText('4', { selector: '.fw-assignment-stat strong' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Search assignments'), { target: { value: 'Relational Database' } })
  expect(screen.getByText('Relational Database Design')).toBeTruthy()
  expect(screen.queryByText('Data Structures Problem Set')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

  openCreate()
  fillRequiredAssignment()
  fireEvent.change(screen.getByLabelText(/Reference files/), { target: { files: [new File(['brief'], 'lab-brief.pdf', { type: 'application/pdf' })] } })
  await waitFor(() => expect(screen.getByText('lab-brief.pdf')).toBeTruthy())
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Status'), { target: { value: 'Published' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create & publish' }))
  await waitFor(() => expect(screen.getByText('Graph Traversal Lab')).toBeTruthy())
  expect(screen.getByRole('status').textContent).toMatch(/published/i)
  const savedNew = JSON.parse(localStorage.getItem(STORAGE_KEY))
  expect(savedNew).toHaveLength(5)
  expect(savedNew[0].referenceFiles[0].name).toBe('lab-brief.pdf')

  fireEvent.click(screen.getByRole('button', { name: 'Edit Graph Traversal Lab' }))
  fireEvent.change(screen.getByLabelText('Assignment title'), { target: { value: 'Graph Traversal Lab Updated' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(screen.getByText('Graph Traversal Lab Updated')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Delete Graph Traversal Lab Updated' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete assignment' }))
  await waitFor(() => expect(screen.queryByText('Graph Traversal Lab Updated')).toBeNull())
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toHaveLength(4)
})

test('subject, semester, section, year, type, status, submission, and due-date filters work', () => {
  mount()
  const expectVisible = title => expect(screen.getByText(title)).toBeTruthy()
  const expectHidden = title => expect(screen.queryByText(title)).toBeNull()
  const clear = () => { const button = screen.queryByRole('button', { name: 'Clear filters' }); if (button) fireEvent.click(button) }
  fireEvent.change(screen.getByLabelText('Filter subject'), { target: { value: 'sub-cs302' } }); expectVisible('ER Modelling Case Study'); expectHidden('Cloud Architecture Mini Project'); clear()
  fireEvent.change(screen.getByLabelText('Filter semester'), { target: { value: '5' } }); expectVisible('Cloud Architecture Mini Project'); expectHidden('Relational Database Design'); clear()
  fireEvent.change(screen.getByLabelText('Filter section'), { target: { value: 'cse-3b' } }); expectVisible('Relational Database Design'); expectHidden('Data Structures Problem Set'); clear()
  fireEvent.change(screen.getByLabelText('Filter academic year'), { target: { value: screen.getByLabelText('Filter academic year').querySelector('option:nth-child(2)').value } }); expectVisible('Cloud Architecture Mini Project'); expectVisible('Relational Database Design'); clear()
  fireEvent.change(screen.getByLabelText('Filter assignment type'), { target: { value: 'Case Study' } }); expectVisible('ER Modelling Case Study'); expectHidden('Data Structures Problem Set'); clear()
  fireEvent.change(screen.getByLabelText('Filter assignment status'), { target: { value: 'Draft' } }); expectVisible('Cloud Architecture Mini Project'); expectHidden('Relational Database Design'); clear()
  fireEvent.change(screen.getByLabelText('Filter submission status'), { target: { value: 'Late' } }); expectVisible('Data Structures Problem Set'); expectHidden('Cloud Architecture Mini Project'); clear()
  fireEvent.change(screen.getByLabelText('Due date from'), { target: { value: '2026-12-01' } }); fireEvent.change(screen.getByLabelText('Due date to'), { target: { value: '2026-12-12' } }); expectVisible('Data Structures Problem Set'); expectHidden('ER Modelling Case Study')
})

test('submission dates, files, status, evaluation, grades, and student history update together', async () => {
  mount()
  fireEvent.click(screen.getByRole('tab', { name: 'Student submissions' }))
  const reviewButton = screen.getByRole('button', { name: `Review ${students[0].name} Data Structures Problem Set` })
  fireEvent.click(reviewButton)
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Submission date'), { target: { value: '2026-12-02T10:30' } })
  fireEvent.change(within(dialog).getByLabelText('Marks / 20'), { target: { value: '18' } })
  fireEvent.change(within(dialog).getByLabelText('Faculty feedback'), { target: { value: 'Clear analysis and correct implementation.' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save evaluation' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByRole('status').textContent).toMatch(/evaluation saved/i)
  const updated = JSON.parse(localStorage.getItem(STORAGE_KEY))
  const first = updated.find(row => row.id === 'assignment-btech-1')
  const evaluated = first.submissions['std-1']
  expect(evaluated.marks).toBe(18)
  expect(evaluated.grade).toBe('A+')
  expect(evaluated.feedback).toContain('Clear analysis')
  expect(evaluated.evaluatedAt).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: `Review ${students[0].name} Data Structures Problem Set` }))
  const reevaluation = screen.getByRole('dialog')
  fireEvent.change(within(reevaluation).getByLabelText('Marks / 20'), { target: { value: '16' } })
  fireEvent.click(within(reevaluation).getByRole('button', { name: 'Save evaluation' }))
  const reevaluated = JSON.parse(localStorage.getItem(STORAGE_KEY)).find(row => row.id === 'assignment-btech-1').submissions['std-1']
  expect(reevaluated.marks).toBe(16)
  expect(reevaluated.reEvaluatedAt).toBeTruthy()

  fireEvent.click(screen.getByRole('tab', { name: 'Student performance' }))
  fireEvent.click(screen.getByText(/Grade thresholds/))
  fireEvent.change(screen.getByLabelText('A+ minimum %'), { target: { value: '95' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save grade thresholds' }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).find(row => row.id === 'assignment-btech-1').submissions['std-1'].grade).toBe('A')
  fireEvent.change(screen.getByLabelText('Search students'), { target: { value: '23CSE001' } })
  fireEvent.click(screen.getByRole('button', { name: /23CSE001/ }))
  expect(screen.getAllByText('16 / 20')).toHaveLength(2)
  expect(screen.getByText('Clear analysis and correct implementation.')).toBeTruthy()
})

test('reference and submission files upload and download, and CSV/Excel exports produce files', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:assignment-report')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  mount()
  fireEvent.click(screen.getByRole('button', { name: /csv report/i }))
  fireEvent.click(screen.getByRole('button', { name: /excel report/i }))
  expect(click).toHaveBeenCalledTimes(2)

  fireEvent.click(screen.getByRole('button', { name: 'View Data Structures Problem Set' }))
  const dialog = screen.getByRole('dialog')
  const fileDownload = within(dialog).getByRole('button', { name: /Stack_Queue_Reference.txt/ })
  fireEvent.click(fileDownload)
  expect(click).toHaveBeenCalledTimes(3)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }))

  fireEvent.click(screen.getByRole('tab', { name: 'Student submissions' }))
  fireEvent.click(screen.getByRole('button', { name: `Review ${students[2].name} Data Structures Problem Set` }))
  const submissionDialog = screen.getByRole('dialog')
  const input = within(submissionDialog).getByLabelText('Submission file(s)')
  const file = new File(['solution'], 'solution.pdf', { type: 'application/pdf' })
  fireEvent.change(input, { target: { files: [file] } })
  await waitFor(() => expect(within(submissionDialog).getByText(/solution.pdf/)).toBeTruthy())
  expect(within(submissionDialog).getByLabelText('Submission status').value).toBe('Submitted')
  fireEvent.click(within(submissionDialog).getByRole('button', { name: 'Save submission' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const updated = JSON.parse(localStorage.getItem(STORAGE_KEY)).find(row => row.id === 'assignment-btech-1')
  expect(updated.submissions['std-3'].files.at(-1).name).toBe('solution.pdf')
  expect(updated.submissions['std-3'].status).toBe('Submitted')
})
