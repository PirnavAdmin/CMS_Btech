import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

test('uploads the PDF to the student assignment endpoint and confirms the assigned faculty', async () => {
  authenticatedRequest.mockResolvedValueOnce({ data: [{
    id: 42, title: 'Circuit analysis', subjectName: 'Electronics', facultyName: 'Tharun',
    startDate: '2020-01-01', dueDate: '2099-01-01', submissionDeadline: '2099-01-02',
    submissionStatus: 'Pending',
  }] }).mockResolvedValueOnce({ data: { id: 42, submissionStatus: 'Submitted' } })

  render(<StudentAssignments />)
  fireEvent.click(await screen.findByRole('button', { name: 'Submit PDF' }))
  const dialog = within(screen.getByRole('dialog'))
  const file = new File(['%PDF-'], 'work.pdf', { type: 'application/pdf' })
  const user = userEvent.setup()
  await user.upload(dialog.getByLabelText('PDF file (up to 5 MB)'), file)
  await user.click(dialog.getByRole('button', { name: 'Submit PDF' }))

  await screen.findByText('Submitted to Tharun.')
  const [url, request] = authenticatedRequest.mock.calls[1]
  expect(url).toBe('/api/v1/student-portal/assignments/42/submission')
  expect(request.method).toBe('POST')
  expect([...request.body.keys()]).toEqual(['file'])
  expect(request.body.get('file').name).toBe('work.pdf')
  fireEvent.click(screen.getByRole('tab', { name: 'Submitted Assignments' }))
  expect(screen.getByText('Circuit analysis')).toBeTruthy()
})
