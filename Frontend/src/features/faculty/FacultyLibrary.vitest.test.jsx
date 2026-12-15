import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('../../auth/auth.js', () => ({ getUserCollegeId: () => 4 }))
vi.mock('../../services/scopedModulesService.js', () => ({ list: vi.fn(), record: value => value }))
vi.mock('../../services/portals/teachingService.js', () => ({ teachingService: { getSelfAttendanceIdentity: vi.fn() } }))
vi.mock('../../components/ViewDialog.jsx', () => ({ default: ({ title, children, onClose }) => <section role="dialog" aria-label={title}>{children}<button onClick={onClose}>Close details</button></section> }))

import { list } from '../../services/scopedModulesService.js'
import { teachingService } from '../../services/portals/teachingService.js'
import { FacultyLibraryDashboard } from '../../pages/portals/FacultyLibrary.jsx'

// Fictional fixture records are test-only; the live page reads the faculty-scoped API.
const sampleBooks = [
  { bookId: 51, title: 'Clean Code', author: 'Robert C. Martin', accessionNo: 'FAC-0051' },
  { bookId: 52, title: 'Design Patterns', author: 'Erich Gamma', accessionNo: 'FAC-0052' },
  { bookId: 53, title: 'The Pragmatic Programmer', author: 'David Thomas', accessionNo: 'FAC-0053' },
]
const futureDate = days => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const sampleIssues = [
  { issueId: 901, facultyId: 12, memberType: 'Faculty', bookId: 51, issueDate: '2026-11-26', dueDate: futureDate(30), returnDate: null, effectiveStatus: 'ISSUED', status: 'ISSUED', title: 'Clean Code' },
  { issueId: 902, facultyId: 12, memberType: 'Faculty', bookId: 52, issueDate: '2026-10-02', dueDate: '2026-10-16', returnDate: '2026-10-15', effectiveStatus: 'RETURNED', status: 'RETURNED', title: 'Design Patterns' },
  { issueId: 903, facultyId: 12, memberType: 'Faculty', bookId: 53, issueDate: '2026-11-02', dueDate: '2026-11-16', returnDate: null, effectiveStatus: 'OVERDUE', status: 'ISSUED', title: 'The Pragmatic Programmer' },
]

beforeEach(() => {
  teachingService.getSelfAttendanceIdentity.mockResolvedValue({ facultyId: 12, collegeId: 4 })
  list.mockImplementation(async path => path === 'library/books' ? sampleBooks : path === 'library/my-issues' ? sampleIssues : [])
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

test('loads the signed-in faculty records and calculates all four summary counts', async () => {
  render(<FacultyLibraryDashboard />)
  expect(await screen.findByText('Clean Code')).toBeTruthy()
  expect(list).toHaveBeenCalledWith('library/my-issues', { collegeId: 4, pageSize: 200 })
  expect(list).toHaveBeenCalledWith('library/books', { collegeId: 4, pageSize: 200 })
  const cards = document.querySelectorAll('.faculty-library__summary')
  expect(cards).toHaveLength(4)
  expect(cards[0].textContent).toContain('3')
  expect(cards[1].textContent).toContain('1')
  expect(cards[2].textContent).toContain('1')
  expect(cards[3].textContent).toContain('1')
  expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0)
})

test('searches by author, filters by status, and opens the selected book details', async () => {
  render(<FacultyLibraryDashboard />)
  await screen.findByText('Clean Code')
  fireEvent.change(screen.getByRole('textbox', { name: 'Search books' }), { target: { value: 'Erich Gamma' } })
  expect(screen.getByText('Design Patterns')).toBeTruthy()
  expect(screen.queryByText('Clean Code')).toBeNull()
  fireEvent.change(screen.getByRole('textbox', { name: 'Search books' }), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: 'Overdue' }))
  expect(screen.getByText('The Pragmatic Programmer')).toBeTruthy()
  expect(screen.queryByText('Clean Code')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /View details/i }))
  const dialog = screen.getByRole('dialog', { name: 'Book details' })
  expect(within(dialog).getByText('David Thomas')).toBeTruthy()
  expect(within(dialog).getByText('16 Nov 2026')).toBeTruthy()
})

test('keeps the clear no-borrowed-books message when the faculty has no records', async () => {
  list.mockImplementation(async path => path === 'library/books' ? sampleBooks : [])
  render(<FacultyLibraryDashboard />)
  expect(await screen.findByText('No books have been borrowed')).toBeTruthy()
  await waitFor(() => expect(screen.getByText('Your borrowed book records will appear here.')).toBeTruthy())
})
