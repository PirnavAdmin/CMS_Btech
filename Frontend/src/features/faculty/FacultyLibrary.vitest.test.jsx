import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('../../auth/auth.js', () => ({ getUserCollegeId: () => 4 }))
vi.mock('../../services/scopedModulesService.js', () => ({ loadLibrary: vi.fn() }))
vi.mock('../../components/ViewDialog.jsx', () => ({ default: ({ title, children, onClose }) => <section role="dialog" aria-label={title}>{children}<button onClick={onClose}>Close details</button></section> }))

import { loadLibrary } from '../../services/scopedModulesService.js'
import { FacultyLibraryDashboard } from '../../pages/portals/FacultyLibrary.jsx'

const libraryRecords = {
  books: [
    { bookId: 51, title: 'Clean Code', author: 'Robert C. Martin', accessionNo: 'FAC-0051' },
    { bookId: 52, title: 'Design Patterns', author: 'Erich Gamma', accessionNo: 'FAC-0052' },
    { bookId: 53, title: 'The Pragmatic Programmer', author: 'David Thomas', accessionNo: 'FAC-0053' },
  ],
  circulation: [
    { id: '901', issueId: 901, bookId: 51, issueDate: '2026-11-26', dueDate: '2026-12-10', status: 'Issued', overdueDays: 0, bookTitle: 'Clean Code', borrowerName: 'Dr. Kavitha Rao' },
    { id: '902', issueId: 902, bookId: 52, issueDate: '2026-10-02', dueDate: '2026-10-16', returnDate: '2026-10-15', status: 'Returned', overdueDays: 0, bookTitle: 'Design Patterns', borrowerName: 'Prof. Suresh Bhandari' },
    { id: '903', issueId: 903, bookId: 53, issueDate: '2026-11-02', dueDate: '2026-11-16', status: 'Overdue', overdueDays: 21, bookTitle: 'The Pragmatic Programmer', borrowerName: 'Dr. Kavitha Rao' },
  ],
  fines: [
    { fineId: 11, issueId: 903, fineAmount: 25, amount: 25, paidAmount: 5, balance: 20, status: 'PARTIALLY_PAID' },
  ],
  resourceErrors: {},
}

beforeEach(() => {
  loadLibrary.mockResolvedValue(libraryRecords)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

test('loads the college library records and shows shared issue and fine information', async () => {
  render(<FacultyLibraryDashboard />)
  expect(await screen.findByText('Clean Code')).toBeTruthy()
  expect(loadLibrary).toHaveBeenCalledWith({ collegeId: 4, includeDirectories: false })
  expect(screen.getAllByText('Dr. Kavitha Rao').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0)
  expect(screen.getByText('21')).toBeTruthy()
  expect(screen.getByText(/Partially paid/)).toBeTruthy()
  const cards = document.querySelectorAll('.faculty-library__summary')
  expect(cards).toHaveLength(6)
  expect(cards[0].textContent).toContain('3')
  expect(cards[3].textContent).toContain('1')
})

test('Teaching Faculty can inspect records but cannot see any library mutation actions', async () => {
  render(<FacultyLibraryDashboard />)
  await screen.findByText('Clean Code')
  const mutations = /^(?:Edit .+|Delete .+|Return|Mark paid|Issue book|Pay|Waive)$/i
  expect(screen.queryByRole('button', { name: mutations })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'View details for The Pragmatic Programmer' }))
  const dialog = screen.getByRole('dialog', { name: 'Book details' })
  expect(within(dialog).getByText('David Thomas')).toBeTruthy()
  expect(within(dialog).getByText('16 Nov 2026')).toBeTruthy()
  expect(within(dialog).getByText('21')).toBeTruthy()
  expect(within(dialog).getByText('Partially paid')).toBeTruthy()
  expect(within(dialog).queryByRole('button', { name: mutations })).toBeNull()
})

test('refreshes records from the same library data source after a Librarian update', async () => {
  loadLibrary.mockResolvedValueOnce(libraryRecords).mockResolvedValueOnce({
    ...libraryRecords,
    circulation: libraryRecords.circulation.map(row => row.issueId === 903
      ? { ...row, returnDate: '2026-12-01', status: 'Returned', overdueDays: 15 }
      : row),
  })
  render(<FacultyLibraryDashboard />)
  await screen.findByText('Clean Code')
  act(() => window.dispatchEvent(new Event('focus')))
  await waitFor(() => expect(screen.getByText('Returned Late')).toBeTruthy())
  expect(loadLibrary).toHaveBeenCalledTimes(2)
})
