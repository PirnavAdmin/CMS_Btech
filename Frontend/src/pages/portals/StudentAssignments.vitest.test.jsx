import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { authenticatedRequest } from '../../api/apiEndpoints'
import StudentAssignments from './StudentAssignments'

vi.mock('../../api/apiEndpoints', () => ({
  API_BASE_URL: '', authenticatedRequest: vi.fn(), blobRequest: vi.fn(),
}))
vi.mock('../../components/portals/PortalUI', () => ({
  PortalDialog: ({ title, children }) => <section role="dialog" aria-label={title}>{children}</section>,
}))

afterEach(() => { cleanup(); vi.resetAllMocks() })

test('uses the signed-in student endpoint and opens published instructions', async () => {
  authenticatedRequest.mockResolvedValue({ data: [{
    id: 42, title: 'Circuit analysis', subjectName: 'Electronics', facultyName: 'Faculty member',
    dueDate: '2026-12-12', submissionDeadline: '2026-12-13', maxMarks: 20,
    instructions: 'Include the circuit diagram.', referenceFiles: [],
  }] })
  render(<StudentAssignments />)
  fireEvent.click(await screen.findByRole('button', { name: 'View Circuit analysis' }))
  expect(screen.getByText('Include the circuit diagram.')).toBeTruthy()
  expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/student-portal/assignments')
})

test('shows the API error and retries without substituting sample assignments', async () => {
  authenticatedRequest.mockRejectedValueOnce(new Error('Access denied')).mockResolvedValueOnce({ data: [] })
  render(<StudentAssignments />)
  await screen.findByText('Access denied')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByText('No assignments have been published for you.')
})
