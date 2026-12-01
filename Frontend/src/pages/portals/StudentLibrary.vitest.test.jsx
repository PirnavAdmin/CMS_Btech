import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('../../services/scopedModulesService', () => ({
  call: vi.fn(), list: vi.fn(), record: value => value, unwrap: value => value?.data ?? value,
}))
vi.mock('../../auth/auth', () => ({ getUserCollegeId: () => 4 }))
vi.mock('../../api/apiEndpoints', () => ({ profileApi: { getProfile: vi.fn() } }))

import { call, list } from '../../services/scopedModulesService'
import { profileApi } from '../../api/apiEndpoints'
import StudentLibrary from './StudentLibrary.jsx'

const books = [
  { bookId: 5, title: 'Algorithms', author: 'A. Author', isbn: '9780000000001', accessionNo: 'ACC-05', categoryId: 2, categoryName: 'Computing', totalCopies: 2, availableCopies: 0, status: 1 },
  { bookId: 6, title: 'Network Basics', author: 'B. Writer', isbn: '9780000000002', accessionNo: 'ACC-06', categoryId: 2, categoryName: 'Computing', totalCopies: 3, availableCopies: 2, status: 1 },
]
const issues = [
  { issueId: 12, bookId: 5, title: 'Algorithms', accessionNo: 'ACC-05', issueDate: '2026-11-20', dueDate: '2026-12-04', status: 'ISSUED', effectiveStatus: 'ISSUED', returnDate: null },
  { issueId: 11, bookId: 6, title: 'Network Basics', accessionNo: 'ACC-06', issueDate: '2026-10-01', dueDate: '2026-10-15', status: 'RETURNED', effectiveStatus: 'RETURNED', returnDate: '2026-10-14' },
]

beforeEach(() => {
  profileApi.getProfile.mockResolvedValue({ studentId: 22 })
  list.mockImplementation(async path => path.endsWith('/books') ? books : path.endsWith('/issues') ? issues : path.endsWith('/fines') ? [{ fineId: 3, issueId: 12, fineAmount: 40, paidAmount: 10, balance: 30, status: 'PARTIALLY_PAID' }] : path.endsWith('/categories') ? [{ categoryId: 2, categoryName: 'Computing' }] : [])
  call.mockResolvedValue({ data: { libraryName: 'Main Library', openingTime: '08:00', closingTime: '18:00', maxStudentBooks: 3, borrowingDays: 14 } })
  vi.stubGlobal('confirm', vi.fn(() => true))
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

test('shows dynamic issued books, due-soon count, fines and configured library hours', async () => {
  render(<StudentLibrary />)
  expect(await screen.findByText('Algorithms')).toBeTruthy()
  expect(screen.getAllByText('Due Soon').length).toBeGreaterThan(0)
  expect(screen.getByText('Main Library')).toBeTruthy()
  expect(screen.getAllByText(/₹30\.00/).length).toBeGreaterThan(0)
  expect(screen.getByText(/08:00.*18:00/)).toBeTruthy()
})

test('book search filters live catalog records and submits a real reservation request', async () => {
  render(<StudentLibrary />)
  await screen.findByText('Algorithms')
  fireEvent.click(screen.getByRole('tab', { name: /Book Search/i }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Search books' }), { target: { value: 'Algorithms' } })
  expect(screen.getByText('Algorithms')).toBeTruthy()
  expect(screen.queryByText('Network Basics')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Reserve' }))
  await waitFor(() => expect(call).toHaveBeenCalledWith('library/reservations', expect.objectContaining({ method: 'POST', body: { collegeId: 4, studentId: 22, bookId: 5, memberType: 'Student' } })))
})

test('fine records show balances without presenting unverified online payment', async () => {
  render(<StudentLibrary />)
  await screen.findByText('Algorithms')
  fireEvent.click(screen.getByRole('tab', { name: /Fines & Dues/i }))
  expect(screen.getByText(/Pay through library office/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Pay Fine/i })).toBeNull()
  expect(screen.getByText(/Online fine payment is not available/)).toBeTruthy()
})
